import express from 'express';
const router = express.Router();

import { authMiddleware } from '../middleware/auth.middleware.js';
import { 
        editfirstName , 
        editlastName , 
        editUserName , 
        editProfilePic , 
        editBio ,
        editEquipment,
    } from '../controllers/edit.controller.js';
import multer from 'multer';
import { uploadToImageKit } from '../config/imagekit.js';

const storage = multer.memoryStorage();
const upload = multer({ storage });



router.put('/edit/firstName', authMiddleware, editfirstName);
router.put('/edit/lastName', authMiddleware, editlastName);
router.put('/edit/username', authMiddleware, editUserName);

router.put('/edit/profilePic', authMiddleware, upload.single('profilePic'), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ message: "No file uploaded" });
        }
        const result = await uploadToImageKit(req.file.buffer);
        const imageUrl = result.url;
        const updatedUser = await editProfilePic(req.user.id, imageUrl);
        res.json(updatedUser);
    } catch (error) {
        res.status(500).json({
            message: "Failed to update profile picture",
            error: error.message,
        });
    }
});

router.put('/edit/bio', authMiddleware, editBio);
router.put('/edit/equipment', authMiddleware, editEquipment);

export default router;