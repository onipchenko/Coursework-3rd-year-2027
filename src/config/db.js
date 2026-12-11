import { Prisma, PrismaClient } from '@prisma/client';

export const db = new PrismaClient();

export function transaction(work) {
  return db.$transaction(work, {
    isolationLevel: Prisma.TransactionIsolationLevel.Serializable
  });
}
