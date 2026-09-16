import express from "express";
import { authMiddleware } from "../middleware/auth.middleware.js";
import {
  createProject,
  deleteProject,
  getMyProjects,
  getProjectById,
  updateProject,
} from "../controllers/project.controller.js";

const route = express.Router();

route.post("/", authMiddleware, createProject);
route.get("/me", authMiddleware, getMyProjects);
route.get("/:projectId", authMiddleware, getProjectById);
route.put("/:projectId", authMiddleware, updateProject);
route.delete("/:projectId", authMiddleware, deleteProject);

export default route;
