import { z } from "zod";

// 📝 Register Schema
export const registerSchema = z.object({
  firstName: z
    .string()
    .min(1, "First name is required")
    .max(50, "First name too long"),

  lastName: z
    .string()
    .min(1, "Last name is required")
    .max(50, "Last name too long"),

  username: z
    .string()
    .min(3, "Username must be at least 3 characters")
    .max(20)
    .regex(/^[a-zA-Z0-9_]+$/, "Username can only contain letters, numbers, and underscores"),

  email: z.string().email("Invalid email address"),
  
  mobilenumber: z
    .string()
    .regex(/^[0-9]{10}$/, "Mobile number must be 10 digits"),

  password: z
  .string()
  .min(8, "Password must be at least 8 characters")
  .regex(/[A-Z]/, "Must contain one uppercase letter")
  .regex(/[a-z]/, "Must contain one lowercase letter")
  .regex(/\d/, "Must contain one number")
  .regex(/[@$!%*?&]/, "Must contain one special character"),

  role: z.enum(["photographer", "studio"])
});

// 🔐 Login Schema
export const loginSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(3, "Identifier is required")
    .max(50, "Identifier too long")
    .refine((value) => {
      // 📧 Email check
      const isEmail = /^\S+@\S+\.\S+$/.test(value);

      // 📱 Mobile check (10 digits)
      const isMobile = /^[0-9]{10}$/.test(value);

      // 👤 Username check
      const isUsername = /^[a-zA-Z0-9_]{3,20}$/.test(value);

      return isEmail || isMobile || isUsername;
    }, {
      message: "Enter a valid email, username, or mobile number"
    }),

  password: z
    .string()
    .min(6, "Password is required")
    .max(100, "Password too long"),
});

// 🔄 Refresh Token Schema
export const refreshTokenSchema = z.object({
  refreshToken: z
    .string()
    .min(1, "Refresh token is required")
});

// � OTP Request Schema
export const otpRequestSchema = z.object({
  email: z.string().email("Invalid email address"),
});

// 🔁 Switch Account Schema
export const switchAccountSchema = z.object({
  switchToken: z
    .string()
    .min(16, "switchToken is required")
    .max(256, "switchToken too long"),
});
