import argon2 from 'argon2';
import { db } from '../src/config/db.js';

try {
  const accounts = [
    ['admin', 'Системный администратор', process.env.ADMIN_PASSWORD, 'ADMIN_PASSWORD'],
    ['user', 'Сотрудник колледжа', process.env.DEMO_PASSWORD, 'DEMO_PASSWORD']
  ];
  for (const [role, name, password, variable] of accounts) {
    const email = `${role}@helpdesk.test`;
    const existing = await db.user.findUnique({ where: { email }, select: { role: true } });
    if (existing) {
      if (existing.role !== role) throw new Error(`Адрес ${email} занят учётной записью с другой ролью.`);
      await db.user.update({ where: { email }, data: { name } });
      continue;
    }
    if (role === 'user' && !password) continue;
    if (!password || password.length > 128) {
      throw new Error(`Задайте пароль в ${variable} (до 128 символов).`);
    }
    const passwordHash = await argon2.hash(password, { type: argon2.argon2id });
    await db.user.create({ data: { email, name, passwordHash, role } });
    console.log(`Создана учётная запись ${email} (${role}).`);
  }
  for (const name of ['Доступ и учётные записи', 'Рабочее оборудование', 'Сеть и Интернет']) {
    await db.category.upsert({ where: { name }, update: {}, create: { name } });
  }
} finally {
  await db.$disconnect();
}
