import mongoose from "mongoose";
import projectModel from "../models/project.model.js";
import postModel from "../models/post.model.js";

const normalizeIdArray = (value) => {
  let ids = value;

  if (!ids) {
    return { ids: [], invalid: [] };
  }

  if (typeof ids === "string") {
    try {
      ids = JSON.parse(ids);
    } catch (error) {
      ids = ids.split(",").map((item) => item.trim());
    }
  }

  if (!Array.isArray(ids)) {
    return { ids: [], invalid: [String(ids)] };
  }

  const invalid = [];
  const valid = [];

  ids.forEach((id) => {
    const candidate = String(id || "").trim();
    if (!candidate) return;
    if (!mongoose.Types.ObjectId.isValid(candidate)) {
      invalid.push(candidate);
      return;
    }
    valid.push(new mongoose.Types.ObjectId(candidate));
  });

  const deduped = [];
  const seen = new Set();

  valid.forEach((id) => {
    const key = id.toString();
    if (!seen.has(key)) {
      seen.add(key);
      deduped.push(id);
    }
  });

  return { ids: deduped, invalid };
};

const ensureUser = (req, res) => {
  const userId = req.user?.id;
  if (!userId) {
    res.status(401).json({ message: "User not authenticated" });
    return null;
  }
  return userId;
};

const fetchOwnedPosts = async (postIds, userId) => {
  if (!postIds.length) return [];
  return postModel
    .find({ _id: { $in: postIds }, author: userId })
    .select("_id image");
};

export const createProject = async (req, res) => {
  try {
    const userId = ensureUser(req, res);
    if (!userId) return;

    const { title, description, coverImage, postIds, isPublic } = req.body;

    if (!title || !String(title).trim()) {
      return res.status(400).json({ message: "Title is required" });
    }

    const { ids, invalid } = normalizeIdArray(postIds);

    if (invalid.length) {
      return res.status(400).json({
        message: "Invalid post ids",
        invalid,
      });
    }

    const ownedPosts = await fetchOwnedPosts(ids, userId);

    if (ids.length && ownedPosts.length !== ids.length) {
      return res.status(400).json({
        message: "One or more posts are not owned by this user",
      });
    }

    const resolvedCover =
      (coverImage && String(coverImage).trim()) || ownedPosts[0]?.image || "";

    const project = await projectModel.create({
      owner: userId,
      title: String(title).trim(),
      description: String(description || "").trim(),
      coverImage: resolvedCover,
      postIds: ids,
      isPublic: isPublic !== false,
    });

    res.status(201).json({
      message: "Project created",
      project,
    });
  } catch (error) {
    console.error("Create project error:", error);
    res.status(500).json({ message: "Server error creating project" });
  }
};

export const getMyProjects = async (req, res) => {
  try {
    const userId = ensureUser(req, res);
    if (!userId) return;

    const projects = await projectModel
      .find({ owner: userId })
      .sort({ createdAt: -1 })
      .lean();

    const formatted = projects.map((project) => ({
      ...project,
      postsCount: Array.isArray(project.postIds) ? project.postIds.length : 0,
    }));

    res.json({
      message: "Projects retrieved",
      projects: formatted,
    });
  } catch (error) {
    console.error("Get projects error:", error);
    res.status(500).json({ message: "Server error fetching projects" });
  }
};

export const getProjectById = async (req, res) => {
  try {
    const userId = ensureUser(req, res);
    if (!userId) return;

    const { projectId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(projectId)) {
      return res.status(400).json({ message: "Invalid project id" });
    }

    const project = await projectModel
      .findOne({ _id: projectId, owner: userId })
      .populate("postIds", "image caption category tags likes comments createdAt");

    if (!project) {
      return res.status(404).json({ message: "Project not found" });
    }

    const payload = project.toObject();
    payload.posts = Array.isArray(payload.postIds) ? payload.postIds : [];
    delete payload.postIds;

    res.json({
      message: "Project retrieved",
      project: payload,
    });
  } catch (error) {
    console.error("Get project error:", error);
    res.status(500).json({ message: "Server error fetching project" });
  }
};

export const updateProject = async (req, res) => {
  try {
    const userId = ensureUser(req, res);
    if (!userId) return;

    const { projectId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(projectId)) {
      return res.status(400).json({ message: "Invalid project id" });
    }

    const project = await projectModel.findOne({ _id: projectId, owner: userId });

    if (!project) {
      return res.status(404).json({ message: "Project not found" });
    }

    const { title, description, coverImage, postIds, isPublic } = req.body;

    if (title !== undefined && !String(title).trim()) {
      return res.status(400).json({ message: "Title is required" });
    }

    const updates = {};

    if (title !== undefined) updates.title = String(title).trim();
    if (description !== undefined) updates.description = String(description || "").trim();
    if (isPublic !== undefined) updates.isPublic = Boolean(isPublic);

    let ownedPosts = null;

    if (postIds !== undefined) {
      const { ids, invalid } = normalizeIdArray(postIds);

      if (invalid.length) {
        return res.status(400).json({
          message: "Invalid post ids",
          invalid,
        });
      }

      ownedPosts = await fetchOwnedPosts(ids, userId);

      if (ids.length && ownedPosts.length !== ids.length) {
        return res.status(400).json({
          message: "One or more posts are not owned by this user",
        });
      }

      updates.postIds = ids;
    }

    let nextCover = project.coverImage || "";

    if (coverImage !== undefined) {
      nextCover = String(coverImage || "").trim();
    }

    if (!nextCover) {
      const sourcePosts = ownedPosts || (await fetchOwnedPosts(project.postIds || [], userId));
      nextCover = sourcePosts[0]?.image || "";
    }

    if (coverImage !== undefined || postIds !== undefined) {
      updates.coverImage = nextCover;
    }

    const updatedProject = await projectModel.findByIdAndUpdate(
      projectId,
      updates,
      { new: true },
    );

    res.json({
      message: "Project updated",
      project: updatedProject,
    });
  } catch (error) {
    console.error("Update project error:", error);
    res.status(500).json({ message: "Server error updating project" });
  }
};

export const deleteProject = async (req, res) => {
  try {
    const userId = ensureUser(req, res);
    if (!userId) return;

    const { projectId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(projectId)) {
      return res.status(400).json({ message: "Invalid project id" });
    }

    const project = await projectModel.findOneAndDelete({
      _id: projectId,
      owner: userId,
    });

    if (!project) {
      return res.status(404).json({ message: "Project not found" });
    }

    res.json({ message: "Project deleted" });
  } catch (error) {
    console.error("Delete project error:", error);
    res.status(500).json({ message: "Server error deleting project" });
  }
};
