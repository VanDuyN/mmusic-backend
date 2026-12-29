import { z } from "zod";

const id = z.string().trim().min(1).max(100);

export const idBodySchema = z.object({ id });
export const idsBodySchema = z.object({ ids: z.array(id).max(500) });
