import jwt from "jsonwebtoken";
import { db } from "../config/db.js";
import { tokenConfig } from "../config/auth.js";
import { idDto } from "../dto/tickets.js";
import { Problem } from "./errors.js";

export async function requireAuth(req, _res, next) {
  const token = /^Bearer ([^\s]+)$/i.exec(req.get("Authorization") ?? "")?.[1];
  const invalid = () =>
    new Problem(401, "Передайте действительный Bearer-токен.");
  if (!token) throw invalid();

  const { secret, issuer, audience } = tokenConfig();
  let claims;
  try {
    claims = jwt.verify(token, secret, {
      algorithms: ["HS256"],
      issuer,
      audience,
    });
  } catch {
    throw invalid();
  }
  if (!idDto.safeParse(claims?.sub).success || !Number.isFinite(claims.exp))
    throw invalid();

  req.user = await db.user.findUnique({
    where: { id: claims.sub },
    select: { id: true, role: true },
  });
  if (!req.user) throw invalid();
  next();
}

export function requireRole(...roles) {
  return (req, _res, next) => {
    if (!roles.includes(req.user.role))
      throw new Problem(403, "Для этой операции требуется другая роль.");
    next();
  };
}
