import type { RequestHandler } from "express";
import { currentSession, requireOwnEmail } from "./auth.middleware.js";
import {
  changePasswordSchema,
  deleteAccountSchema,
  emailBodySchema,
  loginSchema,
  registerSchema,
  renameSchema,
} from "./auth.schemas.js";
import type { AuthService } from "./auth.service.js";
import type { User } from "./users.repository.js";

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

    renewToken: async (req, res) => {
      res.json({ status: true, token: await auth.renew(currentSession(req)) });
    },

    profile: (req, res) => {
      res.json(profileOf(requireOwnEmail(req, emailBodySchema.parse(req.body).email)));
    },

    rename: async (req, res) => {
      const { email, name } = renameSchema.parse(req.body);
      requireOwnEmail(req, email);
      res.json(profileOf(await auth.rename(currentSession(req), name)));
    },

    changePassword: async (req, res) => {
      const { email, currentPassword, newPassword } = changePasswordSchema.parse(req.body);
      requireOwnEmail(req, email);
      await auth.changePassword(currentSession(req), currentPassword, newPassword);
      res.json({ status: true });
    },

    deleteAccount: async (req, res) => {
      const { email, password } = deleteAccountSchema.parse(req.body);
      requireOwnEmail(req, email);
      await auth.deleteAccount(currentSession(req), password);
      res.json({ status: true });
    },

    logout: async (req, res) => {
      await auth.logout(currentSession(req));
      res.json({ status: true });
    },
  } satisfies Record<string, RequestHandler>;
}

function profileOf({ id, name, email, image }: User) {
  return { status: true, data: { _id: id, name, email, image } };
}
