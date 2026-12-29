import { z } from "zod";
import { emailBodySchema } from "../auth/auth.schemas.js";
import { idBodySchema } from "../catalog/catalog.schemas.js";

export const favouriteBodySchema = z.object({ ...idBodySchema.shape, ...emailBodySchema.shape });

export const favouriteIdsResponse = z.object({
  status: z.literal(true),
  success: z.array(z.string()).describe("Song ids, the latest first"),
});

export const isFavouriteResponse = z.object({
  status: z.boolean().describe("Whether the song is a favourite"),
});
