import express from 'express';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { getOverallAccountDashboard } from '../controllers/dashboard.controller.js';

const route = express.Router();

// 📈 Overall account dashboard (auth required)
route.get('/overall-account', authMiddleware, getOverallAccountDashboard);

export default route;
