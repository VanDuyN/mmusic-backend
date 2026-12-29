import { type RequestHandler, Router } from "express";
import { requireOwnEmail } from "../../middleware/authenticate.js";
import { emailBodySchema, loginSchema, registerSchema } from "./auth.schemas.js";
import type { AuthService } from "./auth.service.js";

export function authRoutes(deps: {
  service: AuthService;
  requireAuth: RequestHandler;
  limiter: RequestHandler;
}): Router {
  const { service, requireAuth, limiter } = deps;
  const router = Router();

  router.post("/register", limiter, async (req, res) => {
    await service.register(registerSchema.parse(req.body));
    res.status(201).json({ status: true });
  });

  router.post("/login", limiter, async (req, res) => {
    const { email, password } = loginSchema.parse(req.body);
    res.json({ status: true, token: await service.login(email, password) });
  });

  router.post("/getDataUser", requireAuth, (req, res) => {
    const user = requireOwnEmail(req, emailBodySchema.parse(req.body).email);
    res.json({
      status: true,
      data: { _id: user.id, name: user.name, email: user.email, image: user.image },
    });
  });

  return router;
}
