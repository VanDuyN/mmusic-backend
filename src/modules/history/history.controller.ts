import type { RequestHandler } from "express";
import { requireOwnEmail } from "../auth/auth.middleware.js";
import { syncHistorySchema } from "./history.schemas.js";
import type { HistoryService } from "./history.service.js";

export function historyController(history: HistoryService) {
  return {
    sync: async (req, res) => {
      const { email, ...known } = syncHistorySchema.parse(req.body);
      const user = requireOwnEmail(req, email);
      res.json({ status: true, success: await history.sync(user.id, known) });
    },
  } satisfies Record<string, RequestHandler>;
}
