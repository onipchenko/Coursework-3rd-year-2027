const byId = (id) => document.getElementById(id);
const states = { NEW: "Новая", IN_PROGRESS: "В работе", RESOLVED: "Решена" };
const roleNames = { user: "Сотрудник", admin: "Сисадмин" };
const nextStatus = { NEW: "IN_PROGRESS", IN_PROGRESS: "RESOLVED" };
const path = "/api/v1";
const filters = byId("filters");
const authForm = byId("auth-form");
const ticketForm = byId("ticket-form");
const ticketDialog = byId("ticket-dialog");
const detail = byId("detail");
const state = {
  token: "",
  user: null,
  page: 1,
  selected: null,
  register: false,
  listVersion: 0,
  detailVersion: 0,
};
const sessionKey = "helpdesk:session";

const formatDate = (value) =>
  value
    ? new Intl.DateTimeFormat("ru-RU", {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date(value))
    : "—";
const ticketUrl = (id) => `${path}/tickets/${encodeURIComponent(id)}`;

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function notice(message, error = false) {
  const node = byId("notice");
  node.textContent = message;
  node.classList.toggle("error", error);
  node.hidden = !message;
}

async function api(url, method = "GET", body) {
  const headers = { Accept: "application/json" };
  const token = state.token;
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const response = await fetch(url, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const payload = await response.json();
  if (!response.ok) {
    if (response.status === 401 && token && token === state.token) endSession();
    throw new Error(payload.detail || "Не удалось выполнить запрос.");
  }
  return payload;
}

function updateSession() {
  const { user } = state;
  byId("session").hidden = !user;
  byId("auth").hidden = Boolean(user);
  byId("desk").hidden = !user;
  byId("new-ticket").hidden = user?.role !== "user";
  if (!user) return;
  byId("account").textContent = `${user.name} · ${roleNames[user.role]}`;
  byId("page-title").textContent =
    user.role === "admin" ? "Все заявки" : "Мои заявки";
}

function endSession() {
  try {
    sessionStorage.removeItem(sessionKey);
  } catch {
  }
  state.token = "";
  state.user = null;
  state.selected = null;
  state.listVersion++;
  state.detailVersion++;
  ticketDialog.close();
  detail.replaceChildren(
    element("p", "Выберите обращение, чтобы открыть карточку.", "muted"),
  );
  byId("tickets").replaceChildren();
  notice("");
  updateSession();
}

function setOptions(select, values) {
  for (const [value, name] of Object.entries(values))
    select.add(new Option(name, value));
}
setOptions(filters.elements.status, states);

function toggleMode() {
  state.register = !state.register;
  byId("auth-title").textContent = state.register
    ? "Регистрация сотрудника"
    : "Вход для сотрудников";
  byId("auth-submit").textContent = state.register
    ? "Зарегистрироваться"
    : "Войти";
  byId("auth-mode").textContent = state.register
    ? "У меня есть учётная запись"
    : "Создать учётную запись";
  byId("name-field").hidden = !state.register;
  authForm.elements.name.required = state.register;
  authForm.elements.password.autocomplete = state.register
    ? "new-password"
    : "current-password";
  notice("");
}

byId("auth-mode").addEventListener("click", toggleMode);
byId("signout").addEventListener("click", endSession);
authForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const { email, password, name } = Object.fromEntries(new FormData(authForm));
  byId("auth-submit").disabled = true;
  try {
    if (state.register) {
      await api("/api/auth/register", "POST", { email, password, name });
      toggleMode();
      authForm.elements.password.value = "";
      notice("Учётка создана. Войдите с указанным паролем.");
      return;
    }
    const data = await api("/api/auth/login", "POST", { email, password });
    authForm.reset();
    Object.assign(state, { token: data.accessToken, user: data.user, page: 1 });
    const { id, name: profileName, role } = data.user;
    try {
      sessionStorage.setItem(
        sessionKey,
        JSON.stringify({ token: state.token, user: { id, name: profileName, role } }),
      );
    } catch {
    }
    filters.reset();
    updateSession();
    await loadList();
  } catch (error) {
    notice(error.message, true);
  } finally {
    byId("auth-submit").disabled = false;
  }
});

function restoreSession() {
  let saved;
  try {
    saved = JSON.parse(sessionStorage.getItem(sessionKey));
  } catch {
    return;
  }
  if (
    typeof saved?.token !== "string" ||
    !saved.token ||
    typeof saved.user?.id !== "string" ||
    typeof saved.user.name !== "string" ||
    !Object.hasOwn(roleNames, saved.user.role)
  )
    return;
  state.token = saved.token;
  state.user = saved.user;
  updateSession();
  loadList().catch((error) => notice(error.message, true));
}

function statusMark(ticket) {
  const mark = element("span", states[ticket.status], "status");
  mark.dataset.state = ticket.status;
  return mark;
}

async function loadList() {
  const version = ++state.listVersion;
  const query = new URLSearchParams({ page: state.page, limit: 20 });
  if (filters.elements.status.value)
    query.set("status", filters.elements.status.value);
  const result = await api(`${path}/tickets?${query}`);
  if (version !== state.listVersion) return;
  const queue = byId("tickets");
  const rows = result.items.map((ticket) => {
    const row = element("button", undefined, "ticket");
    row.type = "button";
    row.dataset.id = ticket.id;
    row.setAttribute("aria-current", String(ticket.id === state.selected));
    const content = element("span");
    content.append(
      element("span", ticket.title, "item-title"),
      element("span", formatDate(ticket.createdAt), "date"),
    );
    row.append(content, statusMark(ticket));
    row.addEventListener("click", () =>
      showTicket(ticket.id).catch((error) => notice(error.message, true)),
    );
    return row;
  });
  queue.replaceChildren(
    ...(rows.length
      ? rows
      : [element("p", "Обращений по выбранным фильтрам нет.", "empty muted")]),
  );
  byId("summary").textContent = `Найдено: ${result.total}`;
  const lastPage = Math.max(1, Math.ceil(result.total / result.limit));
  if (state.page > lastPage) {
    state.page = lastPage;
    return loadList();
  }
  byId("page").textContent = `${result.page} / ${lastPage}`;
  byId("prev").disabled = state.page <= 1;
  byId("next").disabled = state.page >= lastPage;
}

function goPage(page) {
  state.page = page;
  loadList().catch((error) => notice(error.message, true));
}
filters.addEventListener("change", () => goPage(1));
byId("refresh-tickets").addEventListener("click", () => goPage(state.page));
byId("prev").addEventListener("click", () => goPage(state.page - 1));
byId("next").addEventListener("click", () => goPage(state.page + 1));

async function showTicket(id) {
  const version = ++state.detailVersion;
  const [ticket, comments] = await Promise.all([
    api(ticketUrl(id)),
    api(`${ticketUrl(id)}/comments?limit=10`),
  ]);
  if (version !== state.detailVersion || !state.user) return;
  state.selected = id;
  for (const row of byId("tickets").querySelectorAll("button"))
    row.setAttribute("aria-current", String(row.dataset.id === id));
  const facts = element("dl", undefined, "facts");
  for (const [label, value] of [
    ...(state.user.role === "admin"
      ? [["Сотрудник", ticket.requester.name]]
      : []),
    ["Категория", ticket.category.name],
    ["Подана", formatDate(ticket.createdAt)],
  ])
    facts.append(element("dt", label), element("dd", value));
  detail.replaceChildren(
    element("h2", ticket.title),
    statusMark(ticket),
    facts,
    element("p", ticket.description, "ticket-description"),
  );
  renderComments(ticket, comments);
  if (state.user.role === "admin") renderStatusControl(ticket);
}

function submit(form, action) {
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = form.querySelector("button");
    button.disabled = true;
    try {
      await action(new FormData(form));
    } catch (error) {
      notice(error.message, true);
    } finally {
      button.disabled = false;
    }
  });
}

function field(text, input, name) {
  const label = element("label", text);
  input.name = name;
  label.append(input);
  return label;
}

function renderComments(ticket, response) {
  const section = element("section");
  const list = element("div");
  const heading = element("h3", "Ответы техподдержки");
  section.append(heading, list);
  function display(page) {
    list.replaceChildren();
    if (!page.items.length)
      list.append(element("p", "Ответа пока нет.", "muted"));
    for (const comment of page.items) {
      const entry = element("article", undefined, "message");
      entry.append(
        element(
          "p",
          `${comment.author.name} · ${formatDate(comment.createdAt)}`,
          "meta",
        ),
        element("p", comment.body, "comment"),
      );
      list.append(entry);
    }
    if (page.total > page.limit) {
      const controls = element("div", undefined, "pagination");
      for (const [label, target] of [
        ["Назад", page.page - 1],
        ["Далее", page.page + 1],
      ]) {
        const button = element("button", label, "secondary");
        button.disabled =
          target < 1 || target > Math.ceil(page.total / page.limit);
        button.addEventListener("click", async () => {
          try {
            display(
              await api(
                `${ticketUrl(ticket.id)}/comments?page=${target}&limit=10`,
              ),
            );
          } catch (error) {
            notice(error.message, true);
          }
        });
        controls.append(button);
      }
      list.append(controls);
    }
  }
  display(response);
  detail.append(section);
  if (state.user.role !== "admin" || ticket.status === "RESOLVED") return;
  const form = element("form");
  const body = element("textarea");
  body.required = true;
  body.maxLength = 4000;
  body.rows = 3;
  form.append(
    field("Ответ сотруднику", body, "body"),
    element("button", "Отправить ответ"),
  );
  submit(form, async (data) => {
    await api(`${ticketUrl(ticket.id)}/comments`, "POST", {
      body: data.get("body"),
    });
    await showTicket(ticket.id);
    notice("Ответ отправлен.");
  });
  detail.append(form);
}

function renderStatusControl(ticket) {
  const status = nextStatus[ticket.status];
  if (!status) return;
  const button = element(
    "button",
    status === "IN_PROGRESS" ? "Взять в работу" : "Отметить решённой",
    "secondary",
  );
  button.addEventListener("click", async () => {
    button.disabled = true;
    try {
      await api(`${ticketUrl(ticket.id)}/status`, "PATCH", { status });
      await Promise.all([showTicket(ticket.id), loadList()]);
    } catch (error) {
      notice(error.message, true);
    } finally {
      button.disabled = false;
    }
  });
  detail.append(button);
}

async function openTicketForm() {
  const id = state.user.id;
  const categories = await api(`${path}/categories`);
  if (state.user?.id !== id) return;
  ticketForm.reset();
  const select = ticketForm.elements.categoryId;
  select.replaceChildren(
    new Option("Выберите категорию", ""),
    ...categories.map((item) => new Option(item.name, item.id)),
  );
  try {
    const draft = JSON.parse(localStorage.getItem(draftKey(id)));
    if (draft) {
      ticketForm.elements.title.value = draft.title ?? "";
      ticketForm.elements.description.value = draft.description ?? "";
      select.value = draft.categoryId ?? "";
    }
  } catch {
  }
  byId("ticket-form-error").hidden = true;
  ticketDialog.showModal();
}

const draftKey = (id) => `helpdesk:ticket-draft:${id}`;
ticketForm.addEventListener("input", () => {
  if (!state.user) return;
  try {
    localStorage.setItem(
      draftKey(state.user.id),
      JSON.stringify(Object.fromEntries(new FormData(ticketForm))),
    );
  } catch {
  }
});
byId("new-ticket").addEventListener("click", () =>
  openTicketForm().catch((error) => notice(error.message, true)),
);
byId("cancel").addEventListener("click", () => ticketDialog.close());
ticketForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const id = state.user.id;
  const button = event.submitter;
  button.disabled = true;
  try {
    const ticket = await api(
      `${path}/tickets`,
      "POST",
      Object.fromEntries(new FormData(ticketForm)),
    );
    try {
      localStorage.removeItem(draftKey(id));
    } catch {
    }
    ticketDialog.close();
    state.page = 1;
    await Promise.all([loadList(), showTicket(ticket.id)]);
    notice("Обращение сохранено.");
  } catch (error) {
    const message = byId("ticket-form-error");
    message.textContent = error.message;
    if (ticketDialog.open) message.hidden = false;
    else notice(error.message, true);
  } finally {
    button.disabled = false;
  }
});

restoreSession();
