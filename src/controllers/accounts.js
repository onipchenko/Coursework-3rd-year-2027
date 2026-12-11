import * as auth from "../services/auth.js";
import * as catalog from "../services/catalog.js";

export async function register(req, res) {
  res.status(201).json(await auth.register(req.body));
}

export async function login(req, res) {
  res.json(await auth.login(req.body));
}

export async function categories(_req, res) {
  res.json(await catalog.categories());
}
