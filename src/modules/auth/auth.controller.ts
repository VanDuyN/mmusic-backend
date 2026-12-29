import type { RequestHandler } from "express";
import { requireOwnEmail } from "./auth.middleware.js";
import { emailBodySchema, loginSchema, registerSchema } from "./auth.schemas.js";
import type { AuthService } from "./auth.service.js";

export function authController(auth: AuthService) {
  return {
    register: async (req, res) => {
      await auth.register(registerSchema.parse(req.body));
      res.status(201).json({ status: true });
    },

    login: async (req, res) => {
      const { email, password } = loginSchema.parse(req.body);
      res.json({ status: true, token: await auth.login(email, password) });
    },

    profile: (req, res) => {
      const user = requireOwnEmail(req, emailBodySchema.parse(req.body).email);
      res.json({
        status: true,
        data: { _id: user.id, name: user.name, email: user.email, image: user.image },
      });
    },
  } satisfies Record<string, RequestHandler>;
}
