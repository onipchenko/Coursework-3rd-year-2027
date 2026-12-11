import argon2 from 'argon2';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { db } from '../config/db.js';
import { tokenConfig } from '../config/auth.js';
import { parse, Problem } from '../middleware/errors.js';

const email = z.string().trim().toLowerCase().pipe(z.email().max(254));
const loginPassword = z.string().min(1).max(128);
const loginDto = z.strictObject({ email, password: loginPassword });
const registerDto = z.strictObject({
  email, password: loginPassword, name: z.string().trim().min(2).max(80)
});
export const profileSelect = { id: true, name: true, email: true, role: true };

export async function register(body) {
  const { email, name, password } = parse(registerDto, body);
  const passwordHash = await argon2.hash(password, { type: argon2.argon2id });
  return db.user.create({ data: { email, name, passwordHash, role: 'user' }, select: profileSelect });
}

export async function login(body) {
  const { email, password } = parse(loginDto, body);
  const record = await db.user.findUnique({ where: { email }, select: { ...profileSelect, passwordHash: true } });
  if (!record || !await argon2.verify(record.passwordHash, password)) {
    throw new Problem(401, 'Проверьте email и пароль.');
  }
  const { passwordHash, ...user } = record;
  const { secret, issuer, audience } = tokenConfig();
  const accessToken = jwt.sign({}, secret, {
    algorithm: 'HS256', subject: user.id, issuer, audience, expiresIn: '30m'
  });
  return { accessToken, user };
}
