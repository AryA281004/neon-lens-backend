import { z } from "zod";

// 📸 Create Post Schema
export const createPostSchema = z.object({
  image: z.string().url("Valid image URL required").min(1, "Image URL is required").optional(),

  caption: z
    .string()
    .max(2000, "Caption too long")
    .optional()
    .default(""),

  category: z
    .enum(["landscape", "portrait", "wildlife", "street", "macro", "architecture", "other"])
    .optional()
    .default("other"),

  tags: z
    .string()
    .or(z.array(z.string()))
    .transform((val) => {
      if (typeof val === 'string') {
        try {
          return JSON.parse(val);
        } catch (e) {
          return [];
        }
      }
      return val;
    })
    .refine((val) => Array.isArray(val), "Tags must be an array")
    .refine((val) => val.every(tag => typeof tag === 'string' && tag.startsWith('#')), "All tags must start with #")
    .optional()
    .default([]),

  location: z
    .string()
    .max(100, "Location too long")
    .optional()
    .default(""),
});

// ✏️ Update Post Schema
export const updatePostSchema = z.object({
  caption: z
    .string()
    .max(2000, "Caption too long")
    .optional(),

  category: z
    .enum(["landscape", "portrait", "wildlife", "street", "macro", "architecture", "other"])
    .optional(),

  tags: z
    .string()
    .or(z.array(z.string()))
    .transform((val) => {
      if (typeof val === 'string') {
        try {
          return JSON.parse(val);
        } catch (e) {
          return [];
        }
      }
      return val;
    })
    .refine((val) => Array.isArray(val), "Tags must be an array")
    .refine((val) => val.every(tag => typeof tag === 'string' && tag.startsWith('#')), "All tags must start with #")
    .optional(),

  location: z
    .string()
    .max(100, "Location too long")
    .optional(),
});

// 💬 Comment Schema
export const commentSchema = z.object({
  text: z
    .string()
    .min(1, "Comment cannot be empty")
    .max(500, "Comment too long"),
});

// 🔄 Share Post Schema
export const sharePostSchema = z.object({
  recipientIds: z
    .array(z.string().min(1, "Recipient id is required"))
    .min(1, "At least one recipient is required"),
});
