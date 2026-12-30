import { type RequestHandler, Router } from "express";
import { suggestionsController } from "./suggestions.controller.js";
import type { SuggestionsService } from "./suggestions.service.js";

export function suggestionsRoutes(deps: {
  suggestions: SuggestionsService;
  requireAuth: RequestHandler;
}): Router {
  const controller = suggestionsController(deps.suggestions);
  return Router().post("/getSuggestedSongs", deps.requireAuth, controller.list);
}
