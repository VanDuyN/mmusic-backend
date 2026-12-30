import type { RequestHandler } from "express";
import { requireOwnEmail } from "../auth/auth.middleware.js";
import { suggestionsBodySchema } from "./suggestions.schemas.js";
import type { SuggestionsService } from "./suggestions.service.js";

export function suggestionsController(suggestions: SuggestionsService) {
  return {
    list: async (req, res) => {
      const { email, limit } = suggestionsBodySchema.parse(req.body);
      const user = requireOwnEmail(req, email);
      res.json({ status: true, success: await suggestions.list(user.id, limit) });
    },
  } satisfies Record<string, RequestHandler>;
}
