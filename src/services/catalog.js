import { db } from '../config/db.js';

export function categories() {
  return db.category.findMany({
    where: { isActive: true },
    select: { id: true, name: true },
    orderBy: { name: 'asc' }
  });
}
