import followModel from '../models/follow.model.js';

/**
 * Check if two users follow each other (mutual follow)
 */
export const isMutualFollow = async (userA, userB) => {
  try {
    const [aFollowsB, bFollowsA] = await Promise.all([
      followModel.exists({ follower: userA, following: userB }),
      followModel.exists({ follower: userB, following: userA }),
    ]);

    return !!(aFollowsB && bFollowsA);
  } catch (error) {
    console.error('Permission check failed:', error);
    return false;
  }
};