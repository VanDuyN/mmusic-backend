import { z } from "zod";
import { emailBodySchema } from "../auth/auth.schemas.js";
import { idBodySchema } from "../catalog/catalog.schemas.js";

export const favouriteBodySchema = z.object({ ...idBodySchema.shape, ...emailBodySchema.shape });
