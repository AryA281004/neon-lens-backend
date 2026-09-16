import express from "express";
import { searchUsers } from "../controllers/search.controller.js";

const route = express.Router();

// 🔍 Powerful user search + discovery
route.get("/users", searchUsers);

export default route;
