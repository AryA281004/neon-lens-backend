import ImageKit from '@imagekit/nodejs';


const imagekit = new ImageKit({
    
    privateKey: process.env.IMAGEKIT_PRIVATE_KEY,
    
});

async function uploadToImageKit(buffer) {

    console.log("Uploading image to ImageKit...",buffer);

    const result = await imagekit.files.upload({
        file: buffer.toString('base64'),
        fileName: "user-profile.jpg"
    }); 
    return result;
}

export { uploadToImageKit };