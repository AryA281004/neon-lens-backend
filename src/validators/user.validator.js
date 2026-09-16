import { z } from "zod";

export const updateMyUserSchema = z
	.object({
		firstName: z
			.string()
			.trim()
			.min(1, "First name is required")
			.max(50, "First name is too long")
			.optional(),

		lastName: z
			.string()
			.trim()
			.min(1, "Last name is required")
			.max(50, "Last name is too long")
			.optional(),

		mobilenumber: z
			.string()
			.trim()
			.regex(/^[0-9]{10}$/, "Mobile number must be 10 digits")
			.optional(),

		bio: z
			.string()
			.trim()
			.max(500, "Bio can be at most 500 characters")
			.optional(),

		profilePic: z
			.string()
			.trim()
			.url("Profile picture must be a valid URL")
			.optional()
			.or(z.literal("")),
	})
	.refine((data) => Object.keys(data).length > 0, {
		message: "At least one field is required",
		path: ["body"],
	});
