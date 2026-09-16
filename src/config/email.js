import nodemailer from 'nodemailer';


const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    type: 'OAuth2',
    user: process.env.EMAIL_USER,
    clientId: process.env.CLIENT_ID,
    clientSecret: process.env.CLIENT_SECRET,
    refreshToken: process.env.REFRESH_TOKEN,
  },
});

// Verify the connection configuration
transporter.verify((error, success) => {
  if (error) {
    console.error('Error connecting to email server:', error);
  } else {
    console.log('✅Email server connected');
  }
});

// Function to send email
const sendEmail = async (to, subject, text, html) => {
  try {
    const info = await transporter.sendMail({
      from: `"Your Name" <${process.env.EMAIL_USER}>`, // sender address
      to, // list of receivers
      subject, // Subject line
      text, // plain text body
      html, // html body
    });

    console.log('Message sent: %s', info.messageId);
    console.log('Preview URL: %s', nodemailer.getTestMessageUrl(info));
  } catch (error) {
    console.error('Error sending email:', error);
  }
};


const recieveEmail = async (from, subject, text, html) => {
  try {    
    const info = await transporter.sendMail({

      from : `NeonLens Contact Form <${from}>`, // sender address
      replyTo: from, // set reply-to to the sender's email
      to: process.env.EMAIL_USER, // receiver address
      subject, // Subject line
      text, // plain text body
      html, // html body
    });
    console.log('Message sent: %s', info.messageId);
    console.log('Preview URL: %s', nodemailer.getTestMessageUrl(info));
  } catch (error) {
    console.error('Error sending email:', error);
  }
};

export const sendOtpEmail = async (to, otp) => {
  const subject = 'NeonLens • Verify Your Email';

  const text = `Your NeonLens OTP is: ${otp}`;

  const html = `
  <div style="margin:0;padding:0;background:#000;font-family:Arial,sans-serif;">
    
    <div style="max-width:420px;margin:40px auto;padding:20px;">
      
      <!-- Card -->
      <div style="
        background:#000;
        border:3px solid #fff;
        box-shadow:8px 8px 0 #fff;
        padding:30px;
        text-align:center;
      ">

        <!-- Logo -->
        <h1 style="
          color:#fff;
          font-size:28px;
          letter-spacing:2px;
          margin-bottom:10px;
        ">
          ✨ NeonLens
        </h1>

        <p style="
          color:#aaa;
          font-size:12px;
          letter-spacing:2px;
          text-transform:uppercase;
          margin-bottom:25px;
        ">
          Email Verification
        </p>

        <!-- OTP Box -->
        <div style="
          display:inline-block;
          padding:15px 25px;
          border:2px solid #fff;
          background:#000;
          color:#fff;
          font-size:24px;
          font-weight:bold;
          letter-spacing:8px;
          box-shadow:4px 4px 0 #fff;
          margin-bottom:25px;
        ">
          ${otp}
        </div>

        <p style="color:#ccc;font-size:14px;margin-bottom:10px;">
          Enter this code to continue registration.
        </p>

        <p style="color:#666;font-size:12px;">
          This code expires in 5 minutes.
        </p>

      </div>

      <!-- Footer -->
      <p style="
        text-align:center;
        color:#555;
        font-size:11px;
        margin-top:20px;
      ">
        Powered by NeonLens
      </p>

    </div>
  </div>
  `;

  await sendEmail(to, subject, text, html);
};

export const sendContactEmail = async (  name, email, forwhatsubject, message) => {
  const subject = 'User has sent a message from the contact form related to: ' + forwhatsubject;
  const text = `Email is from: ${name} with ${email} and the message is: ${message}`;
  const html = `
    <div style="margin:0;padding:0;background:#000;font-family:Arial,sans-serif;">
      <div style="max-width:600px;margin:40px auto;padding:20px;">
        <div style="background:#000;border:3px solid #fff;box-shadow:8px 8px 0 #fff;padding:30px;">
          <h1 style="color:#fff;font-size:24px;letter-spacing:2px;margin-bottom:20px;">
            New Contact Form Submission
          </h1>
          <p style="color:#ccc;font-size:14px;margin-bottom:10px;">
            ${forwhatsubject}
          </p>
          <p style="color:#aaa;font-size:12px;margin-bottom:5px;">
            <strong>Name:</strong> ${name}
          </p>
          <p style="color:#aaa;font-size:12px;margin-bottom:5px;">
            <strong>Email:</strong> ${email}
          </p>
          <p style="color:#aaa;font-size:12px;margin-bottom:20px;">
            <strong>Subject:</strong> ${subject}
          </p>
          <p style="color:#aaa;font-size:12px;">
            <strong>Message:</strong><br>
            ${message.replace(/\n/g, '<br>')}
          </p>
        </div>
        <p style="text-align:center;color:#555;font-size:11px;margin-top:20px;">
          Powered by NeonLens
        </p>
      </div>
    </div>
  `; 
  await recieveEmail(email, subject, text, html);
}