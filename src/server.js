import { app } from "./app.js";
import { db } from "./config/db.js";
import { tokenConfig } from "./config/auth.js";

tokenConfig();
const host = process.env.HOST || "127.0.0.1";
const port = Number(process.env.PORT || 3000);
try {
  await db.$connect();
  app.listen(port, host, () =>
    console.log(`Help Desk: http://${host}:${port}`),
  );
} catch (error) {
  console.error(
    "Сервер не запущен. Проверьте настройку PostgreSQL.",
    error.code ?? error.name,
  );
  process.exitCode = 1;
}
