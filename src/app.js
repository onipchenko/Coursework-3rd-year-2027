import express from "express";
import { fileURLToPath } from "node:url";
import { api } from "./routes/api.js";
import { errorHandler, Problem } from "./middleware/errors.js";

export const app = express();
app.disable("x-powered-by");
app.use((_req, res, next) => {
  res.set({
    "Content-Security-Policy":
      "default-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
  });
  next();
});
app.use("/api", express.json({ limit: "1mb" }), api);
app.use(express.static(fileURLToPath(new URL("../public/", import.meta.url))));
app.use((_req, _res, next) => next(new Problem(404, "Маршрут не найден.")));
app.use(errorHandler);
