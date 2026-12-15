// =====================================================================
// Клиент API. Здесь живёт вся работа с JWT:
//  - access и refresh хранятся в localStorage;
//  - к каждому запросу добавляется заголовок Authorization: Bearer <access>;
//  - если сервер ответил 401, один раз обновляем access по refresh и повторяем запрос;
//  - если refresh тоже не подошёл, токены стираются и вызывается обработчик «сессия истекла».
// =====================================================================

const ACCESS_KEY = "qonaev.access";
const REFRESH_KEY = "qonaev.refresh";

function read(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export const tokens = {
  get access() {
    return read(ACCESS_KEY);
  },
  get refresh() {
    return read(REFRESH_KEY);
  },
  set(access, refresh) {
    try {
      if (access) localStorage.setItem(ACCESS_KEY, access);
      if (refresh) localStorage.setItem(REFRESH_KEY, refresh);
    } catch {
      /* localStorage недоступен: работаем без сохранения */
    }
  },
  clear() {
    try {
      localStorage.removeItem(ACCESS_KEY);
      localStorage.removeItem(REFRESH_KEY);
    } catch {
      /* ничего */
    }
  },
};

// Ошибка API: status = код ответа (0, если сервер недоступен), fields = ошибки по полям при 400
export class ApiError extends Error {
  constructor(status, data, message) {
    super(message);
    this.status = status;
    this.data = data;
    this.fields = status === 400 && data && typeof data === "object" && !Array.isArray(data) ? data : {};
  }
}

function toText(value) {
  if (Array.isArray(value)) return value.map(toText).join(" ");
  if (value && typeof value === "object") return Object.values(value).map(toText).join(" ");
  return String(value);
}

function messageFrom(status, data) {
  if (status === 0) return "network";
  if (data && typeof data === "object") {
    if (data.detail) return toText(data.detail);
    const first = Object.entries(data)[0];
    if (first) return `${first[0] === "non_field_errors" ? "" : first[0] + ": "}${toText(first[1])}`;
  }
  return `HTTP ${status}`;
}

let sessionExpiredHandler = () => {};
export function setSessionExpiredHandler(fn) {
  sessionExpiredHandler = fn;
}

let refreshing = null;
function refreshAccess() {
  // Один общий запрос на обновление, даже если 401 получили сразу несколько запросов
  if (!refreshing) {
    refreshing = (async () => {
      const refresh = tokens.refresh;
      if (!refresh) throw new Error("no refresh token");
      const res = await fetch("/api/auth/refresh/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh }),
      });
      if (!res.ok) throw new Error("refresh failed");
      const data = await res.json();
      tokens.set(data.access, data.refresh);
    })().finally(() => {
      refreshing = null;
    });
  }
  return refreshing;
}

async function send(path, method, body, withAuth) {
  const headers = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (withAuth && tokens.access) headers.Authorization = `Bearer ${tokens.access}`;
  try {
    return await fetch(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new ApiError(0, null, "network");
  }
}

export async function request(path, { method = "GET", body, auth = true } = {}) {
  let res = await send(path, method, body, auth);

  if (res.status === 401 && auth && tokens.refresh) {
    try {
      await refreshAccess();
      res = await send(path, method, body, auth);
    } catch {
      tokens.clear();
      sessionExpiredHandler();
      throw new ApiError(401, null, "session");
    }
  }

  let data = null;
  if (res.status !== 204) {
    try {
      data = await res.json();
    } catch {
      data = null;
    }
  }
  if (!res.ok) {
    if (res.status === 401 && auth) {
      tokens.clear();
      sessionExpiredHandler();
    }
    throw new ApiError(res.status, data, messageFrom(res.status, data));
  }
  return data;
}

// Все страницы списка (сервер отдаёт по 50 записей)
export async function fetchAll(path, options) {
  const out = [];
  for (let page = 1; page < 50; page += 1) {
    const sep = path.includes("?") ? "&" : "?";
    const data = await request(`${path}${sep}page=${page}`, options);
    out.push(...(data.results ?? data));
    if (!data.next) break;
  }
  return out;
}

export const api = {
  // аккаунт
  login: (username, password) => request("/api/auth/login/", { method: "POST", body: { username, password }, auth: false }),
  signup: (payload) => request("/api/auth/signup/", { method: "POST", body: payload, auth: false }),
  logout: (refresh) => request("/api/auth/logout/", { method: "POST", body: { refresh } }),
  me: () => request("/api/auth/me/"),
  updateMe: (payload) => request("/api/auth/me/", { method: "PATCH", body: payload }),
  changePassword: (old_password, new_password) =>
    request("/api/auth/change-password/", { method: "POST", body: { old_password, new_password } }),

  // публичные данные
  rooms: () => fetchAll("/api/rooms/", { auth: false }),
  amenities: () => fetchAll("/api/amenities/", { auth: false }),

  // брони (только для вошедших)
  guests: () => fetchAll("/api/guests/"),
  createGuest: (payload) => request("/api/guests/", { method: "POST", body: payload }),
  // Список броней загружается только по запросу: постранично и с серверным поиском
  searchReservations: ({ search = "", status = "", ordering = "", page = 1, pageSize = 10 } = {}) => {
    const q = new URLSearchParams({ page, page_size: pageSize });
    if (search) q.set("search", search);
    if (status) q.set("status", status);
    if (ordering) q.set("ordering", ordering);
    return request(`/api/reservations/?${q}`);
  },
  dashboard: () => request("/api/dashboard/"),
  reservation: (id) => request(`/api/reservations/${id}/`),
  createReservation: (payload) => request("/api/reservations/", { method: "POST", body: payload }),
  updateReservation: (id, payload) => request(`/api/reservations/${id}/`, { method: "PATCH", body: payload }),
  deleteReservation: (id) => request(`/api/reservations/${id}/`, { method: "DELETE" }),
  action: (id, name) => request(`/api/reservations/${id}/${name}/`, { method: "POST" }),
  folio: (id) => request(`/api/reservations/${id}/folio/`),
  addCharge: (id, payload) => request(`/api/reservations/${id}/charges/`, { method: "POST", body: payload }),
  deleteCharge: (chargeId) => request(`/api/charges/${chargeId}/`, { method: "DELETE" }),
};
