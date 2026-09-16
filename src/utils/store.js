


// Multer setup for handling multipart/form-data (file uploads)
import multer from "multer";

const storage = multer.memoryStorage();

const upload = multer({
  storage,
  limits: {
    fileSize: 7 * 1024 * 1024, // 7MB
  },
});

export default upload;
