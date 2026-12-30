import { z } from "zod";
import { emailBodySchema } from "../auth/auth.schemas.js";
import { idBodySchema } from "../catalog/catalog.schemas.js";

/** How many songs a history holds, on the server and in the app. */
export const MAX_HISTORY = 50;

const time = z.number({ error: "Times are in milliseconds since 1970" }).int();

export const syncHistorySchema = emailBodySchema.extend({
  entries: z
    .array(z.object({ id: idBodySchema.shape.id, playedAt: time.min(1) }))
    .max(MAX_HISTORY)
    .describe("Songs played on this device, each with the last time, in milliseconds since 1970"),
  clearedAt: time
    .min(0)
    .default(0)
    .describe("When the history was last cleared on this device; 0 or left out for never"),
});

export const historyResponse = z.object({
  status: z.literal(true),
  success: z.object({
    entries: z
      .array(z.object({ id: z.string(), playedAt: z.number().int() }))
      .describe(`The last ${MAX_HISTORY} songs played on any device, the latest first`),
    clearedAt: z.number().int().describe("When the history was last cleared on any device"),
  }),
});
