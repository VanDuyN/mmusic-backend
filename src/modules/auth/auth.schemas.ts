import { z } from "zod";

export const emailSchema = z
  .string({ error: "Email is required" })
  .trim()
  .toLowerCase()
  .max(254)
  .pipe(z.email("Email is not valid"));

const nameSchema = z
  .string({ error: "Name is required" })
  .trim()
  .min(1, "Name is required")
  .max(60, "Name must be at most 60 characters");

const newPasswordSchema = z
  .string({ error: "Password is required" })
  .min(8, "Password must be at least 8 characters")
  .max(128, "Password must be at most 128 characters");

const passwordSchema = z
  .string({ error: "Password is required" })
  .min(1, "Password is required")
  .max(128);

export const registerSchema = z.object({
  name: nameSchema,
  email: emailSchema,
  password: newPasswordSchema,
});

export const loginSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
});

export const renameSchema = z.object({ email: emailSchema, name: nameSchema });

export const changePasswordSchema = z.object({
  email: emailSchema,
  currentPassword: passwordSchema,
  newPassword: newPasswordSchema,
});

export const deleteAccountSchema = z.object({ email: emailSchema, password: passwordSchema });

export const emailBodySchema = z.object({ email: emailSchema });

export const tokenResponse = z.object({ status: z.literal(true), token: z.string() });

export const profileResponse = z.object({
  status: z.literal(true),
  data: z.object({
    _id: z.string(),
    name: z.string(),
    email: z.string(),
    image: z.string().describe("Path on this server, or empty"),
  }),
});
