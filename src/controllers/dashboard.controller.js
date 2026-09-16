import userModel from '../models/user.model.js';
import followModel from '../models/follow.model.js';
import postModel from '../models/post.model.js';
import mongoose from 'mongoose';

const roundToTwo = (value) => Math.round((Number(value) + Number.EPSILON) * 100) / 100;
const clamp = (value, min, max) => Math.min(Math.max(Number(value) || 0, min), max);
const DAY_FORMAT = '%Y-%m-%d';

const getDateKey = (date) => {
	const d = new Date(date);
	d.setHours(0, 0, 0, 0);
	return d.toISOString().slice(0, 10);
};

const buildDateRange = (days) => {
	const safeDays = clamp(days, 7, 90);
	const today = new Date();
	today.setHours(0, 0, 0, 0);

	const dates = [];
	for (let i = safeDays - 1; i >= 0; i -= 1) {
		const date = new Date(today);
		date.setDate(today.getDate() - i);
		dates.push(date);
	}

	return dates;
};

const createMetricTrendFromWeights = (totalValue, weights) => {
	const total = Math.max(0, Math.round(Number(totalValue) || 0));
	if (total <= 0 || !Array.isArray(weights) || weights.length === 0) {
		return Array.isArray(weights) ? weights.map(() => 0) : [];
	}

	const safeWeights = weights.map((weight) => Math.max(0, Number(weight) || 0));
	const totalWeight = safeWeights.reduce((sum, weight) => sum + weight, 0);
	if (totalWeight <= 0) {
		const even = Math.floor(total / safeWeights.length);
		const values = safeWeights.map(() => even);
		let remainder = total - even * safeWeights.length;
		for (let i = 0; i < values.length && remainder > 0; i += 1) {
			values[i] += 1;
			remainder -= 1;
		}
		return values;
	}

	const rawParts = safeWeights.map((weight) => (weight / totalWeight) * total);
	const baseParts = rawParts.map((part) => Math.floor(part));
	let assigned = baseParts.reduce((sum, value) => sum + value, 0);
	let remainder = total - assigned;

	const order = rawParts
		.map((part, index) => ({ index, decimal: part - Math.floor(part) }))
		.sort((a, b) => b.decimal - a.decimal);

	for (let i = 0; i < order.length && remainder > 0; i += 1) {
		baseParts[order[i].index] += 1;
		remainder -= 1;
		assigned += 1;
	}

	return baseParts;
};

const getScoreBand = (score) => {
	if (score >= 80) return 'Elite';
	if (score >= 60) return 'Strong';
	if (score >= 40) return 'Growing';
	return 'Early Stage';
};

export const getOverallAccountDashboard = async (req, res) => {
	try {
		const userId = req.user?.id;
		const trendDays = clamp(req.query?.days || 60, 7, 90);

		if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
			return res.status(401).json({
				message: 'Unauthorized',
			});
		}

		const objectUserId = new mongoose.Types.ObjectId(userId);
		const dateRange = buildDateRange(trendDays);
		const rangeStartDate = new Date(dateRange[0]);
		rangeStartDate.setHours(0, 0, 0, 0);
		const rangeEndDate = new Date(dateRange[dateRange.length - 1]);
		rangeEndDate.setHours(23, 59, 59, 999);

		const [
			user,
			followersCount,
			followingCount,
			postStatsResult,
			followersGrowthAgg,
			topPostsRaw,
			bestConnectionsAgg,
		] = await Promise.all([
			userModel.findById(userId).select('-password -__v').lean(),
			followModel.countDocuments({ following: userId }),
			followModel.countDocuments({ follower: userId }),
			postModel.aggregate([
				{ $match: { author: objectUserId } },
				{
					$facet: {
						summary: [
							{
								$project: {
									likesCount: {
										$cond: [
											{ $isArray: '$likes' },
											{ $size: { $ifNull: ['$likes', []] } },
											0,
										],
									},
									commentsCount: {
										$cond: [
											{ $isArray: '$comments' },
											{ $size: { $ifNull: ['$comments', []] } },
											0,
										],
									},
									viewsCount: {
										$cond: [
											{ $isArray: '$views' },
											{ $size: { $ifNull: ['$views', []] } },
											0,
										],
									},
									savesCount: {
										$cond: [
											{ $isArray: '$savedBy' },
											{ $size: { $ifNull: ['$savedBy', []] } },
											0,
										],
									},
									sharesCount: {
										$cond: [
											{ $isArray: '$shares' },
											{ $size: { $ifNull: ['$shares', []] } },
											0,
										],
									},
								},
							},
							{
								$group: {
									_id: null,
									postsCount: { $sum: 1 },
									totalLikes: { $sum: '$likesCount' },
									totalComments: { $sum: '$commentsCount' },
									totalViews: { $sum: '$viewsCount' },
									totalBookmarks: { $sum: '$savesCount' },
									totalShares: { $sum: '$sharesCount' },
								},
							},
						],
						likes: [
							{ $unwind: '$likes' },
							{
								$match: {
									'likes.createdAt': { $gte: rangeStartDate, $lte: rangeEndDate },
								},
							},
							{
								$group: {
									_id: { $dateToString: { format: DAY_FORMAT, date: '$likes.createdAt' } },
									count: { $sum: 1 },
								},
							},
						],
						comments: [
							{ $unwind: '$comments' },
							{
								$match: {
									'comments.createdAt': { $gte: rangeStartDate, $lte: rangeEndDate },
								},
							},
							{
								$group: {
									_id: { $dateToString: { format: DAY_FORMAT, date: '$comments.createdAt' } },
									count: { $sum: 1 },
								},
							},
						],
						views: [
							{ $unwind: '$views' },
							{
								$match: {
									'views.createdAt': { $gte: rangeStartDate, $lte: rangeEndDate },
								},
							},
							{
								$group: {
									_id: { $dateToString: { format: DAY_FORMAT, date: '$views.createdAt' } },
									count: { $sum: 1 },
								},
							},
						],
						saves: [
							{ $unwind: '$savedBy' },
							{
								$match: {
									'savedBy.createdAt': { $gte: rangeStartDate, $lte: rangeEndDate },
								},
							},
							{
								$group: {
									_id: { $dateToString: { format: DAY_FORMAT, date: '$savedBy.createdAt' } },
									count: { $sum: 1 },
								},
							},
						],
						shares: [
							{ $unwind: '$shares' },
							{
								$match: {
									'shares.createdAt': { $gte: rangeStartDate, $lte: rangeEndDate },
								},
							},
							{
								$group: {
									_id: { $dateToString: { format: DAY_FORMAT, date: '$shares.createdAt' } },
									count: { $sum: 1 },
								},
							},
						],
					},
				},
			]),
			followModel.aggregate([
				{
					$match: {
						following: objectUserId,
						createdAt: { $gte: rangeStartDate, $lte: rangeEndDate },
					},
				},
				{
					$group: {
						_id: { $dateToString: { format: DAY_FORMAT, date: '$createdAt' } },
						newFollowers: { $sum: 1 },
					},
				},
				{ $sort: { _id: 1 } },
			]),
			postModel.aggregate([
				{ $match: { author: objectUserId } },
				{
					$addFields: {
						likesCount: { $size: { $ifNull: ['$likes', []] } },
						commentsCount: { $size: { $ifNull: ['$comments', []] } },
						savesCount: { $size: { $ifNull: ['$savedBy', []] } },
						viewsCount: {
							$cond: [
								{ $isArray: '$views' },
								{ $size: { $ifNull: ['$views', []] } },
								{ $ifNull: ['$views', 0] },
							],
						},
						sharesCount: {
							$cond: [
								{ $isArray: '$shares' },
								{ $size: { $ifNull: ['$shares', []] } },
								{ $ifNull: ['$shares', 0] },
							],
						},
					},
				},
				{
					$addFields: {
						engagementRate: {
							$cond: [
								{ $gt: ['$viewsCount', 0] },
								{
									$multiply: [
										{
											$divide: [
												{
													$add: ['$likesCount', '$commentsCount', '$savesCount', '$sharesCount'],
												},
												'$viewsCount',
											],
										},
										100,
									],
								},
								0,
							],
						},
						performanceScore: {
							$add: [
								'$likesCount',
								{ $multiply: ['$commentsCount', 2] },
								{ $multiply: ['$savesCount', 1.5] },
								{ $multiply: ['$sharesCount', 2] },
								{ $multiply: ['$viewsCount', 0.05] },
							],
						},
					},
				},
				{ $sort: { performanceScore: -1, createdAt: -1 } },
				{ $limit: 8 },
				{
					$project: {
						_id: 1,
						image: 1,
						caption: 1,
						category: 1,
						createdAt: 1,
						likesCount: 1,
						commentsCount: 1,
						viewsCount: 1,
						savesCount: 1,
						sharesCount: 1,
						engagementRate: 1,
						performanceScore: 1,
						comments: 1,
					},
				},
			]),
				postModel.aggregate([
					{ $match: { author: objectUserId } },
					{
						$project: {
							likes: { $ifNull: ['$likes', []] },
							comments: { $ifNull: ['$comments', []] },
							shares: { $ifNull: ['$shares', []] },
							views: { $ifNull: ['$views', []] },
						},
					},
					{
						$project: {
							events: {
								$concatArrays: [
									{
										$map: {
											input: '$likes',
											as: 'item',
											in: {
												userId: '$$item.userId',
												type: 'like',
												weight: 1,
												createdAt: '$$item.createdAt',
											},
										},
									},
									{
										$map: {
											input: '$comments',
											as: 'item',
											in: {
												userId: '$$item.commenterId',
												type: 'comment',
												weight: 3,
												createdAt: '$$item.createdAt',
											},
										},
									},
									{
										$map: {
											input: '$shares',
											as: 'item',
											in: {
												userId: '$$item.userId',
												type: 'share',
												weight: 2,
												createdAt: '$$item.createdAt',
											},
										},
									},
									{
										$map: {
											input: '$views',
											as: 'item',
											in: {
												userId: '$$item.userId',
												type: 'view',
												weight: 0.2,
												createdAt: '$$item.createdAt',
											},
										},
									},
								],
							},
						},
					},
					{ $unwind: '$events' },
					{
						$match: {
							'events.createdAt': { $gte: rangeStartDate, $lte: rangeEndDate },
						},
					},
					{
						$group: {
							_id: '$events.userId',
							score: { $sum: '$events.weight' },
							likes: {
								$sum: {
									$cond: [{ $eq: ['$events.type', 'like'] }, 1, 0],
								},
							},
							comments: {
								$sum: {
									$cond: [{ $eq: ['$events.type', 'comment'] }, 1, 0],
								},
							},
							shares: {
								$sum: {
									$cond: [{ $eq: ['$events.type', 'share'] }, 1, 0],
								},
							},
							views: {
								$sum: {
									$cond: [{ $eq: ['$events.type', 'view'] }, 1, 0],
								},
							},
						},
					},
					{ $match: { _id: { $ne: objectUserId } } },
					{ $sort: { score: -1, comments: -1, likes: -1 } },
					{ $limit: 5 },
					{
						$lookup: {
							from: 'users',
							localField: '_id',
							foreignField: '_id',
							as: 'user',
						},
					},
					{ $unwind: { path: '$user', preserveNullAndEmptyArrays: false } },
					{
						$project: {
							user: {
								_id: { $toString: '$user._id' },
								firstName: '$user.firstName',
								lastName: '$user.lastName',
								username: '$user.username',
								profilePic: '$user.profilePic',
							},
							interactionScore: { $round: ['$score', 2] },
							likes: 1,
							comments: 1,
							shares: 1,
							views: 1,
						},
					},
				]),
		]);

		const stats = postStatsResult?.[0] || {};
		const summary = Array.isArray(stats.summary) && stats.summary.length > 0 ? stats.summary[0] : {};

		const postsCount = Number(summary.postsCount || 0);
		const totalLikes = Number(summary.totalLikes || 0);
		const totalComments = Number(summary.totalComments || 0);
		const totalShares = Number(summary.totalShares || 0);
		const totalViews = Number(summary.totalViews || 0);
		const totalBookmarks = Number(summary.totalBookmarks || 0);

		const interactions = totalLikes + totalComments + totalShares + totalBookmarks;
		const avgLikesPerPost = postsCount > 0 ? roundToTwo(totalLikes / postsCount) : 0;
		const avgCommentsPerPost = postsCount > 0 ? roundToTwo(totalComments / postsCount) : 0;
		const avgViewsPerPost = postsCount > 0 ? roundToTwo(totalViews / postsCount) : 0;
		const baselineEngagementRate = roundToTwo(
			Math.min(100, (interactions / Math.max(postsCount, 1)) * 10),
		);
		const engagementRate = totalViews > 0
			? roundToTwo((interactions / totalViews) * 100)
			: baselineEngagementRate;

		const engagementPoints = roundToTwo(clamp(engagementRate * 2, 0, 40));
		const viewsPoints = roundToTwo(clamp(Math.log10(totalViews + 1) * 12, 0, 30));
		const followersPoints = roundToTwo(clamp(Math.log10(followersCount + 1) * 12, 0, 20));
		const postsPoints = roundToTwo(clamp(Math.log10(postsCount + 1) * 14, 0, 15));
		const performanceScore = Math.round(
			clamp(engagementPoints + viewsPoints + followersPoints + postsPoints, 0, 100),
		);

		const opportunityDenominator = Math.max(totalViews, interactions, 1);
		const saveRatio = roundToTwo((totalBookmarks / opportunityDenominator) * 100);
		const shareRatio = roundToTwo((totalShares / opportunityDenominator) * 100);
		const contentPotential = Math.round(
			clamp(
				engagementRate * 1.2 + Math.log10(totalShares + 1) * 10 + Math.log10(totalBookmarks + 1) * 8 + Math.log10(totalLikes + 1) * 3 + Math.log10(totalComments + 1) * 2,
				0,
				100,
			),
		);
		const attentionGap = roundToTwo(Math.max(0, 12 - saveRatio - shareRatio));
		let topRecommendation = 'Keep refining your strongest formats for broader reach.';
		if (postsCount === 0) {
			topRecommendation = 'Publish your first post to start collecting opportunity insights.';
		} else if (interactions === 0) {
			topRecommendation = 'Start with a shareable post and encourage engagement to activate the radar.';
		} else if (totalViews === 0) {
			topRecommendation = 'Collect view activity and clear CTA responses to unlock deeper radar signals.';
		} else if (saveRatio < 2) {
			topRecommendation = 'Shape more save-worthy posts like tutorials and behind-the-scenes content.';
		} else if (shareRatio < 1) {
			topRecommendation = 'Use shorter CTAs and easy-share formats to raise your share rate.';
		} else if (engagementRate < 5) {
			topRecommendation = 'Boost engagement with interactive captions and community prompts.';
		}
		const opportunitySignals = {
			contentPotential,
			saveRatio,
			shareRatio,
			attentionGap,
			topRecommendation,
		};

		const mapify = (arr) => {
			if (!Array.isArray(arr)) return {};
			return arr.reduce((acc, item) => {
				if (item && item._id != null) acc[item._id] = Number(item.count || 0);
				return acc;
			}, {});
		};

		const raw = {
			likes: Array.isArray(stats.likes) ? stats.likes : [],
			comments: Array.isArray(stats.comments) ? stats.comments : [],
			views: Array.isArray(stats.views) ? stats.views : [],
			saves: Array.isArray(stats.saves) ? stats.saves : [],
			shares: Array.isArray(stats.shares) ? stats.shares : [],
		};

		const likesMap = mapify(raw.likes);
		const commentsMap = mapify(raw.comments);
		const viewsMap = mapify(raw.views);
		const savesMap = mapify(raw.saves);
		const sharesMap = mapify(raw.shares);

		const followersByDate = new Map(
			Array.isArray(followersGrowthAgg)
				? followersGrowthAgg.map((row) => [String(row._id), Number(row.newFollowers || 0)])
				: [],
		);

		const newFollowersInRange = Array.isArray(followersGrowthAgg)
			? followersGrowthAgg.reduce((sum, row) => sum + Number(row.newFollowers || 0), 0)
			: 0;

		let runningFollowers = Math.max(0, followersCount - newFollowersInRange);

		const followersGrowth = dateRange.map((date) => {
			const dateKey = getDateKey(date);
			const newFollowers = followersByDate.get(dateKey) || 0;
			runningFollowers += newFollowers;
			return {
				date: dateKey,
				count: runningFollowers,
				newFollowers,
			};
		});

		const engagementTrend = dateRange.map((date) => {
  const dateKey = getDateKey(date);

  const likes = likesMap[dateKey] || 0;
  const comments = commentsMap[dateKey] || 0;
  const views = viewsMap[dateKey] || 0;
  const saves = savesMap[dateKey] || 0;
  const shares = sharesMap[dateKey] || 0;

  return {
    date: dateKey,
    likes,
    comments,
    views,
    saves,
    shares,
    interactions: likes + comments + saves + shares,
  };
});

		const postTrendDates = buildDateRange(7);

		const topPosts = topPostsRaw.map((post) => {
			const commentsByDate = new Map();
			const safeComments = Array.isArray(post.comments) ? post.comments : [];

			safeComments.forEach((comment) => {
				if (!comment?.createdAt) return;
				const key = getDateKey(comment.createdAt);
				commentsByDate.set(key, (commentsByDate.get(key) || 0) + 1);
			});

			const commentTrendValues = postTrendDates.map((date) => {
				const dateKey = getDateKey(date);
				return commentsByDate.get(dateKey) || 0;
			});

			const weights = commentTrendValues.map((value) => value + 1);
			const likesTrendValues = createMetricTrendFromWeights(post.likesCount, weights);
			const viewsTrendValues = createMetricTrendFromWeights(post.viewsCount, weights);
			const savesTrendValues = createMetricTrendFromWeights(post.savesCount, weights);

			const trend = postTrendDates.map((date, index) => ({
				date: getDateKey(date),
				likes: likesTrendValues[index] || 0,
				comments: commentTrendValues[index] || 0,
				views: viewsTrendValues[index] || 0,
				saves: savesTrendValues[index] || 0,
			}));

			return {
				postId: String(post._id),
				image: post.image || '',
				caption: post.caption || '',
				category: post.category || 'other',
				createdAt: post.createdAt,
				likes: Number(post.likesCount || 0),
				comments: Number(post.commentsCount || 0),
				views: Number(post.viewsCount || 0),
				saves: Number(post.savesCount || 0),
				shares: Number(post.sharesCount || 0),
				engagementRate: roundToTwo(post.engagementRate || 0),
				performanceScore: roundToTwo(post.performanceScore || 0),
				trend,
				trendNote:
					'Comments are event-based. Likes/views/saves trend is estimated proportionally from recent engagement activity.',
			};
		});

		const bestConnections = Array.isArray(bestConnectionsAgg)
			? bestConnectionsAgg.map((entry) => ({
				userId: entry.user?.userId || '',
				username: entry.user?.username || '',
				firstName: entry.user?.firstName || '',
				lastName: entry.user?.lastName || '',
				profilePic: entry.user?.profilePic || '',
				interactionScore: Number(entry.interactionScore || 0),
				likes: Number(entry.likes || 0),
				comments: Number(entry.comments || 0),
				shares: Number(entry.shares || 0),
				views: Number(entry.views || 0),
			}))
			: [];

		return res.json({
			message: 'Overall account dashboard fetched successfully',
			dashboard: {
				account: {
					id: String(user._id),
					firstName: user.firstName,
					lastName: user.lastName,
					username: user.username,
					email: user.email,
					mobilenumber: user.mobilenumber,
					role: user.role,
					isVerified: Boolean(user.isVerified),
					profilePic: user.profilePic || '',
					bio: user.bio || '',
					createdAt: user.createdAt,
				},
				overview: {
					postsCount,
					followersCount,
					followingCount,
					totalLikes,
					totalComments,
					totalShares,
					totalViews,
					totalBookmarks,
					nlScore: Number(user.nlScore || 0),
				},
				derived: {
					interactions,
					avgLikesPerPost,
					avgCommentsPerPost,
					avgViewsPerPost,
					engagementRate,
					performanceScore,
					scoreBand: getScoreBand(performanceScore),
					scoreBreakdown: {
						engagement: engagementPoints,
						views: viewsPoints,
						followers: followersPoints,
						posts: postsPoints,
						total: performanceScore,
					},
				},
				trends: {
					windowDays: trendDays,
					followersGrowth,
					engagementTrend,
				},
				bestConnections,
				opportunitySignals,
				topPosts,
			},
		});
	} catch (error) {
		console.error('❌ Overall account dashboard error:', error);
		return res.status(500).json({
			message: 'Server error fetching dashboard data',
		});
	}
};

