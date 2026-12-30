import { z } from "zod";
import { emailBodySchema } from "../auth/auth.schemas.js";

export const suggestionsBodySchema = emailBodySchema.extend({
  limit: z.number().int().min(1).max(50).default(20).describe("How many songs to suggest"),
});

export const suggestionsResponse = z.object({
  status: z.literal(true),
  success: z.array(z.string()).describe("Song ids, the best suggestion first"),
});
