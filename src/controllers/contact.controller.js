import { sendContactEmail } from '../config/email.js';

export const receiveContactForm = async (req, res) => {
  try {
    const { email, name, subject, message } = req.body;
    await sendContactEmail(name, email, subject, message);
    res.status(200).json({ message: 'Your message has been sent successfully!' });
  } catch (error) {
    console.error('Error processing contact form:', error);
    res.status(500).json({ message: 'An error occurred while sending your message. Please try again later.' });
  }
};