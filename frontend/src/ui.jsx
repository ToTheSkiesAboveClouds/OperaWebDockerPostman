import { createContext, useCallback, useContext, useEffect, useId, useState } from "react";
import { useI18n } from "./i18n.jsx";

// ---------- иконки (контурные, 24x24) ----------
const ICONS = {
  hotel: "M3 19V6M3 15h18v4M21 15v-4a3 3 0 0 0-3-3h-7v7M7.5 12h.01",
  calendar: "M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM8 3v4M16 3v4M3 10h18",
  person: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 4-6 8-6s8 2 8 6",
  plus: "M12 5v14M5 12h14",
  back: "M15 5l-7 7 7 7",
  logout: "M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9",
  login: "M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3",
  edit: "M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z",
  trash: "M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6",
  check: "M5 12l5 5L20 7",
  x: "M6 6l12 12M18 6L6 18",
  sun: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4",
  moon: "M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z",
  globe: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18",
  search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-4.3-4.3",
};

export function Icon({ name }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={ICONS[name]} />
    </svg>
  );
}

// ---------- логотип: знак Q + слово «onaev» ----------
export function isDark() {
  const forced = document.documentElement.dataset.theme;
  if (forced) return forced === "dark";
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches;
}

export function Logo({ dark }) {
  // Только знак Q: синий в светлой теме, белый в тёмной
  return (
    <span className="logo" aria-label="Qonaev">
      <img src={dark ? "/logo-white.png" : "/logo.png"} alt="Qonaev" />
    </span>
  );
}

// ---------- тема (светлая, тёмная, как в системе) ----------
export function useTheme() {
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem("qonaev.theme") || "system";
    } catch {
      return "system";
    }
  });
  useEffect(() => {
    if (theme === "system") delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem("qonaev.theme", theme);
    } catch {
      /* ничего */
    }
  }, [theme]);
  const dark = theme === "dark" || (theme === "system" && window.matchMedia?.("(prefers-color-scheme: dark)").matches);
  return { dark, toggle: () => setTheme(dark ? "light" : "dark") };
}

// ---------- загрузка и ошибки ----------
export function Spinner({ small }) {
  return <div className={`spinner${small ? " small" : ""}`} role="status" aria-label="loading" />;
}

export function CenterLoader({ text }) {
  return (
    <div className="center-box">
      <Spinner />
      {text && <span>{text}</span>}
    </div>
  );
}

export function Skeletons({ count = 4 }) {
  return (
    <div className="stack" aria-busy="true">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="skeleton" />
      ))}
    </div>
  );
}

// Текст ошибки API на языке интерфейса
export function useErrorText() {
  const { t } = useI18n();
  return (err) => {
    if (!err) return "";
    if (err.status === 0) return t("err.network");
    if (err.status === 401) return t("err.session");
    if (err.status === 403) return t("err.forbidden");
    if (err.status === 404) return t("err.notFound");
    if (err.status >= 500) return t("err.server");
    return err.message || t("err.unknown");
  };
}

export function ErrorBanner({ error, onRetry }) {
  const { t } = useI18n();
  const text = useErrorText();
  if (!error) return null;
  return (
    <div className="banner error" role="alert">
      <span className="grow">{typeof error === "string" ? error : text(error)}</span>
      {onRetry && (
        <button className="btn text" onClick={onRetry}>
          {t("common.retry")}
        </button>
      )}
    </div>
  );
}

// ---------- всплывающие сообщения ----------
const ToastContext = createContext(() => {});
export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const toast = useCallback((message, kind = "ok") => {
    const id = Math.random();
    setItems((list) => [...list, { id, message, kind }]);
    setTimeout(() => setItems((list) => list.filter((x) => x.id !== id)), 3500);
  }, []);
  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div className="toasts" aria-live="polite">
        {items.map((x) => (
          <div key={x.id} className={`toast ${x.kind}`}>
            {x.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
export const useToast = () => useContext(ToastContext);

// ---------- окна ----------
export function Modal({ title, children, onClose }) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose?.();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <h2>{title}</h2>
        {children}
      </div>
    </div>
  );
}

export function ConfirmDialog({ title, text, confirmLabel, danger, busy, onConfirm, onCancel }) {
  const { t } = useI18n();
  return (
    <Modal title={title} onClose={onCancel}>
      <p className="muted" style={{ fontSize: 15 }}>
        {text}
      </p>
      <div className="actions">
        <button className="btn text" onClick={onCancel} disabled={busy}>
          {t("common.cancel")}
        </button>
        <button className={`btn ${danger ? "danger" : ""}`} onClick={onConfirm} disabled={busy}>
          {busy ? <Spinner small /> : null}
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}

// ---------- поля форм ----------
export function Field({ label, error, help, type = "text", float, ...props }) {
  const id = useId();
  const floating = float || type === "date";
  return (
    <div className={`field${error ? " error" : ""}${floating ? " float" : ""}`}>
      <input id={id} type={type} placeholder=" " aria-invalid={Boolean(error)} {...props} />
      <label htmlFor={id}>{label}</label>
      {(error || help) && <div className="help">{error || help}</div>}
    </div>
  );
}

export function SelectField({ label, error, help, children, ...props }) {
  const id = useId();
  return (
    <div className={`field float${error ? " error" : ""}`}>
      <select id={id} aria-invalid={Boolean(error)} {...props}>
        {children}
      </select>
      <label htmlFor={id}>{label}</label>
      {(error || help) && <div className="help">{error || help}</div>}
    </div>
  );
}

// ---------- статусы ----------
export const RES_COLOR = { booked: "var(--blue)", checked_in: "var(--green)", checked_out: "var(--gray)", cancelled: "var(--red)" };
export const OCC_COLOR = { occupied: "var(--gray)", arriving: "var(--amber)", free: "var(--green)" };
export const ROOM_COLOR = { clean: "var(--blue)", dirty: "var(--red)", out_of_order: "var(--black)" };

export function Badge({ color, children, solid }) {
  return (
    <span className={`badge${solid ? " solid" : ""}`} style={{ "--c": color }}>
      {children}
    </span>
  );
}

// ---------- форматы ----------
export function money(value) {
  const n = Number(value);
  return `${Number.isFinite(n) ? n.toLocaleString("ru-RU", { maximumFractionDigits: 2 }) : value} ₸`;
}

export function shortDate(iso, lang) {
  if (!iso) return "";
  const d = new Date(`${iso}T00:00:00`);
  return d.toLocaleDateString(lang === "en" ? "en-GB" : "ru-RU", { day: "2-digit", month: "short" });
}

export function fullDate(iso, lang) {
  if (!iso) return "";
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  return d.toLocaleDateString(lang === "en" ? "en-GB" : "ru-RU", { day: "numeric", month: "long", year: "numeric" });
}

// ---------- загрузка данных: data / loading / error / reload ----------
export function useLoad(loader, deps = []) {
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let cancelled = false;
    setState((s) => ({ ...s, loading: true, error: null }));
    loader()
      .then((data) => !cancelled && setState({ data, error: null, loading: false }))
      .catch((error) => !cancelled && setState({ data: null, error, loading: false }));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  return { ...state, reload: () => setTick((n) => n + 1) };
}

// Ошибка конкретного поля из ответа 400: {"username": ["..."]}
export function fieldError(error, name) {
  const value = error?.fields?.[name];
  if (!value) return undefined;
  return Array.isArray(value) ? value.join(" ") : String(value);
}
