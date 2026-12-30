import { type RequestHandler, Router } from "express";
import { historyController } from "./history.controller.js";
import type { HistoryService } from "./history.service.js";

export function historyRoutes(deps: {
  history: HistoryService;
  requireAuth: RequestHandler;
}): Router {
  const controller = historyController(deps.history);
  return Router().post("/syncHistory", deps.requireAuth, controller.sync);
}
