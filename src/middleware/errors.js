export class Problem extends Error {
  constructor(status, detail) {
    super(detail);
    this.status = status;
  }
}

const titles = {
  400: "Некорректный запрос",
  401: "Требуется вход",
  403: "Доступ запрещён",
  404: "Ресурс не найден",
  409: "Конфликт состояния",
  413: "Запрос слишком большой",
  500: "Ошибка сервера",
};

export function parse(schema, value) {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  const issue = result.error.issues[0];
  const field = issue.path.join(".");
  throw new Problem(
    400,
    field
      ? `Проверьте поле «${field}».`
      : "Проверьте формат и состав полей запроса.",
  );
}

function normalize(error) {
  if (error instanceof Problem) return error;
  if (error.type === "entity.too.large")
    return new Problem(413, "Лимит тела запроса составляет 1 МиБ.");
  if (
    [
      "entity.parse.failed",
      "request.size.invalid",
      "encoding.unsupported",
      "charset.unsupported",
    ].includes(error.type)
  ) {
    return new Problem(400, "Проверьте формат JSON и заголовки запроса.");
  }
  if (error.code === "P2002")
    return new Problem(
      409,
      "Запись с таким уникальным значением уже существует.",
    );
  if (error.code === "P2003" || error.code === "P2025")
    return new Problem(404, "Связанная запись не найдена.");
  if (error.code === "P2034")
    return new Problem(409, "Данные изменились параллельно. Повторите запрос.");
  return new Problem(500, "Сервер не смог обработать запрос.");
}

export function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);
  const { status, message } = normalize(error);
  if (status === 500 && !(error instanceof Problem)) {
    console.error("Request failed:", req.method, error.name, error.code ?? "");
  }
  if (status === 401) res.set("WWW-Authenticate", "Bearer");
  return res.status(status).type("application/problem+json").json({
    type: "about:blank",
    title: titles[status],
    status,
    detail: message,
  });
}
