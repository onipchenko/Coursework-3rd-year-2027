export function tokenConfig() {
  const secret = process.env.JWT_SECRET;
  if (!secret || Buffer.byteLength(secret) < 32) {
    throw new Error('JWT_SECRET должен содержать не менее 32 байт.');
  }
  return { secret, issuer: 'helpdesk', audience: 'helpdesk-web' };
}
