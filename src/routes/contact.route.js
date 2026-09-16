import express from 'express';
const router = express.Router();
import { receiveContactForm } from '../controllers/contact.controller.js';

//this will recuieve email from user and send it to our email
router.post('/send-message', receiveContactForm);

export default router;