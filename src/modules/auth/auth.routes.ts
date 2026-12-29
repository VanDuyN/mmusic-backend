import { type RequestHandler, Router } from "express";
import { authController } from "./auth.controller.js";
import type { AuthService } from "./auth.service.js";

export function authRoutes(deps: {
  auth: AuthService;
  requireAuth: RequestHandler;
  loginLimiter: RequestHandler;
  registerLimiter: RequestHandler;
  passwordLimiter: RequestHandler;
}): Router {
  const controller = authController(deps.auth);
  return Router()
    .post("/register", deps.registerLimiter, controller.register)
    .post("/login", deps.loginLimiter, controller.login)
    .post("/renewToken", deps.requireAuth, controller.renewToken)
    .post("/getDataUser", deps.requireAuth, controller.profile)
    .post("/updateName", deps.requireAuth, controller.rename)
    .post("/changePassword", deps.requireAuth, deps.passwordLimiter, controller.changePassword)
    .post("/deleteAccount", deps.requireAuth, deps.passwordLimiter, controller.deleteAccount)
    .post("/logout", deps.requireAuth, controller.logout);
}
