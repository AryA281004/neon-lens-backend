import userModel from "../models/user.model.js";

const MAX_LIMIT = 50;
const DEFAULT_LIMIT = 12;
const DEFAULT_PAGE = 1;
const MAX_QUERY_LENGTH = 80;
const ALLOWED_ROLES = new Set(["photographer", "studio"]);

const clampInt = (value, fallback, min, max) => {
	const num = Number(value);
	if (!Number.isFinite(num)) return fallback;

	const rounded = Math.floor(num);
	if (rounded < min) return min;
	if (rounded > max) return max;

	return rounded;
};

const normalizeQuery = (query) => {
	if (typeof query !== "string") return "";

	return query
		.trim()
		.replace(/^@+/, "")
		.replace(/\s+/g, " ")
		.slice(0, MAX_QUERY_LENGTH);
};

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const getNormalizedRole = (role) => {
	if (typeof role !== "string") return "";
	return role.trim().toLowerCase();
};

const buildBaseMatch = ({ role }) => {
	const match = {};
	const normalizedRole = getNormalizedRole(role);

	if (ALLOWED_ROLES.has(normalizedRole)) {
		match.role = normalizedRole;
	}

	return match;
};

const buildSortStage = ({ hasQuery }) => {
	if (hasQuery) {
		return {
			relevanceScore: -1,
			followersCount: -1,
			nlScore: -1,
			createdAt: -1,
		};
	}

	return { followersCount: -1, nlScore: -1, createdAt: -1 };
};

export const searchUsersService = async ({
	q,
	page = DEFAULT_PAGE,
	limit = DEFAULT_LIMIT,
	role,
}) => {
	const resolvedPage = clampInt(page, DEFAULT_PAGE, 1, 100000);
	const resolvedLimit = clampInt(limit, DEFAULT_LIMIT, 1, MAX_LIMIT);
	const skip = (resolvedPage - 1) * resolvedLimit;

	const normalizedQuery = normalizeQuery(q);
	const hasQuery = normalizedQuery.length > 0;

	const baseMatch = buildBaseMatch({ role });
	const pipeline = [];

	if (hasQuery) {
		const escapedQuery = escapeRegex(normalizedQuery);
		const queryRegex = new RegExp(escapedQuery, "i");
		const tokens = normalizedQuery
			.toLowerCase()
			.split(" ")
			.filter((token) => token.length > 1)
			.slice(0, 6);

		const tokenOrConditions = tokens.flatMap((token) => {
			const escapedToken = escapeRegex(token);
			const tokenRegex = new RegExp(escapedToken, "i");
			return [
				{ username: { $regex: tokenRegex } },
				{ firstName: { $regex: tokenRegex } },
				{ lastName: { $regex: tokenRegex } },
			];
		});

		pipeline.push({
			$addFields: {
				_fullName: {
					$trim: {
						input: {
							$concat: [
								{ $ifNull: ["$firstName", ""] },
								" ",
								{ $ifNull: ["$lastName", ""] },
							],
						},
					},
				},
			},
		});

		pipeline.push({
			$match: {
				...baseMatch,
				$or: [
					{ username: { $regex: queryRegex } },
					{ firstName: { $regex: queryRegex } },
					{ lastName: { $regex: queryRegex } },
					{ _fullName: { $regex: queryRegex } },
					...tokenOrConditions,
				],
			},
		});

		pipeline.push({
			$addFields: {
				relevanceScore: {
					$add: [
						{
							$cond: [
								{ $eq: [{ $toLower: "$username" }, normalizedQuery.toLowerCase()] },
								120,
								0,
							],
						},
						{
							$cond: [
								{
									$regexMatch: {
										input: "$username",
										regex: `^${escapedQuery}`,
										options: "i",
									},
								},
								70,
								0,
							],
						},
						{
							$cond: [
								{
									$regexMatch: {
										input: "$username",
										regex: escapedQuery,
										options: "i",
									},
								},
								35,
								0,
							],
						},
						{
							$cond: [
								{
									$regexMatch: {
										input: "$firstName",
										regex: escapedQuery,
										options: "i",
									},
								},
								20,
								0,
							],
						},
						{
							$cond: [
								{
									$regexMatch: {
										input: "$lastName",
										regex: escapedQuery,
										options: "i",
									},
								},
								20,
								0,
							],
						},
						{
							$cond: [
								{
									$regexMatch: {
										input: "$_fullName",
										regex: escapedQuery,
										options: "i",
									},
								},
								30,
								0,
							],
						},
						...tokens.map((token) => ({
							$cond: [
								{
									$regexMatch: {
										input: "$_fullName",
										regex: escapeRegex(token),
										options: "i",
									},
								},
								6,
								0,
							],
						})),
						{
							$min: [20, { $divide: [{ $ifNull: ["$followersCount", 0] }, 250] }],
						},
						{
							$min: [15, { $divide: [{ $ifNull: ["$nlScore", 0] }, 100] }],
						},
					],
				},
			},
		});
	} else {
		pipeline.push({ $match: baseMatch });
		pipeline.push({ $addFields: { relevanceScore: 0 } });
	}

	const sortStage = buildSortStage({
		hasQuery,
	});

	pipeline.push({
		$facet: {
			users: [
				{ $sort: sortStage },
				{ $skip: skip },
				{ $limit: resolvedLimit },
				{
					$lookup: {
						from: "posts",
						let: { userId: "$_id" },
						pipeline: [
							{
								$match: {
									$expr: { $eq: ["$author", "$$userId"] },
								},
							},
							{ $count: "count" },
						],
						as: "postStats",
					},
				},
				{
					$addFields: {
						postsCount: {
							$ifNull: [
								{ $arrayElemAt: ["$postStats.count", 0] },
								{ $ifNull: ["$postsCount", 0] },
							],
						},
					},
				},
				{
					$project: {
						_id: 1,
						username: 1,
						firstName: 1,
						lastName: 1,
						profilePic: 1,
						role: 1,
						followersCount: { $ifNull: ["$followersCount", 0] },
						followingCount: { $ifNull: ["$followingCount", 0] },
						nlScore: { $ifNull: ["$nlScore", 0] },
						postsCount: 1,
						bio: 1,
						relevanceScore: { $round: ["$relevanceScore", 2] },
					},
				},
			],
			meta: [{ $count: "total" }],
		},
	});

	const [aggregated] = await userModel.aggregate(pipeline);
	const users = aggregated?.users || [];
	const total = aggregated?.meta?.[0]?.total || 0;
	const totalPages = total === 0 ? 0 : Math.ceil(total / resolvedLimit);
	const normalizedRole = getNormalizedRole(role);

	return {
		users,
		pagination: {
			total,
			page: resolvedPage,
			limit: resolvedLimit,
			totalPages,
			hasNextPage: totalPages > 0 && resolvedPage < totalPages,
			hasPrevPage: totalPages > 0 && resolvedPage > 1,
		},
		meta: {
			mode: hasQuery ? "search" : "discovery",
			query: normalizedQuery,
			filters: {
				role: ALLOWED_ROLES.has(normalizedRole) ? normalizedRole : null,
			},
			resultCount: users.length,
		},
	};
};
