import { Router } from "express";
import * as tickets from "../controllers/tickets.js";
import * as accounts from "../controllers/accounts.js";
import { requireAuth, requireRole } from "../middleware/auth.js";

export const api = Router();
api.use((_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
api.post("/auth/register", accounts.register);
api.post("/auth/login", accounts.login);

const v1 = Router();
v1.use(requireAuth);
v1.route("/tickets")
  .get(tickets.list)
  .post(requireRole("user"), tickets.create);
v1.route("/tickets/:id")
  .get(tickets.get)
  .patch(requireRole("user"), tickets.update)
  .delete(requireRole("admin"), tickets.remove);
v1.patch("/tickets/:id/status", requireRole("admin"), tickets.status);
v1.route("/tickets/:id/comments")
  .get(tickets.comments)
  .post(requireRole("admin"), tickets.comment);
v1.get("/tickets/:id/history", requireRole("admin"), tickets.history);
v1.get("/categories", accounts.categories);
api.use("/v1", v1);
