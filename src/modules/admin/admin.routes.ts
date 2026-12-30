import { type RequestHandler, Router } from "express";
import { requireAdmin } from "../auth/auth.middleware.js";
import { type AdminDependencies, adminController } from "./admin.controller.js";

/** For the administration website. Nothing here is for the app. */
export function adminRoutes({
  requireAuth,
  ...services
}: AdminDependencies & { requireAuth: RequestHandler }): Router {
  const controller = adminController(services);
  const router = Router();
  // Before every route below, so that none can be left open by mistake.
  router.use("/admin", requireAuth, requireAdmin);
  router
    .get("/admin/me", controller.me)
    .get("/admin/stats", controller.stats)
    .get("/admin/users", controller.users)
    .get("/admin/users/:id", controller.user)
    .post("/admin/users/:id/lock", controller.lock)
    .post("/admin/users/:id/unlock", controller.unlock)
    .post("/admin/uploads/image", controller.uploadImage)
    .post("/admin/uploads/audio", controller.uploadAudio);
  for (const kind of ["artists", "categories", "songs", "albums"] as const) {
    const items = controller[kind];
    router
      .get(`/admin/${kind}`, items.list)
      .post(`/admin/${kind}`, items.create)
      .get(`/admin/${kind}/:id`, items.one)
      .put(`/admin/${kind}/:id`, items.update)
      .patch(`/admin/${kind}/:id`, items.setHidden)
      .delete(`/admin/${kind}/:id`, items.remove);
  }
  return router;
}
