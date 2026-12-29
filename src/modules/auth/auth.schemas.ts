import { z } from "zod";

export const emailSchema = z
  .string({ error: "Email is required" })
  .trim()
  .toLowerCase()
  .max(254)
  .pipe(z.email("Email is not valid"));

export const registerSchema = z.object({
  name: z
    .string({ error: "Name is required" })
    .trim()
    .min(1, "Name is required")
    .max(60, "Name must be at most 60 characters"),
  email: emailSchema,
  password: z
    .string({ error: "Password is required" })
    .min(8, "Password must be at least 8 characters")
    .max(128, "Password must be at most 128 characters"),
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string({ error: "Password is required" }).min(1, "Password is required").max(128),
});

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
