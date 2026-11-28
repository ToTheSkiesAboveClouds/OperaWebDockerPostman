import { Link, Navigate, NavLink, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "./auth.jsx";
import { useI18n } from "./i18n.jsx";
import { CenterLoader, Icon, Logo, useTheme } from "./ui.jsx";
import LoginPage from "./pages/LoginPage.jsx";
import SignupPage from "./pages/SignupPage.jsx";
import ProfilePage from "./pages/ProfilePage.jsx";
import ReservationDetailsPage from "./pages/ReservationDetailsPage.jsx";
import ReservationFormPage from "./pages/ReservationFormPage.jsx";
import ReservationsPage from "./pages/ReservationsPage.jsx";
import RoomsPage from "./pages/RoomsPage.jsx";

// ---------- защита маршрутов ----------
// Пока проверяется сохранённый токен, показываем загрузку. Нет пользователя: отправляем на /login,
// запомнив, куда он шёл, чтобы после входа вернуть его на нужную страницу.
function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <CenterLoader />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  return children;
}

// Уже вошедшему экраны входа и регистрации не нужны
function GuestOnly({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <CenterLoader />;
  if (user) return <Navigate to="/profile" replace />;
  return children;
}

// ---------- название раздела и «родитель» для кнопки «Назад» ----------
function routeInfo(pathname, t) {
  if (pathname === "/") return { title: t("nav.home"), home: true };
  if (pathname === "/reservations") return { title: t("nav.reservations") };
  if (pathname === "/profile") return { title: t("nav.profile") };
  if (pathname === "/login") return { title: t("auth.login"), parent: "/" };
  if (pathname === "/signup") return { title: t("auth.signup"), parent: "/" };
  if (pathname === "/reservations/new") return { title: t("res.new"), parent: "/reservations" };
  let m = pathname.match(/^\/reservations\/(\d+)\/edit$/);
  if (m) return { title: t("res.editTitle", { id: m[1] }), parent: `/reservations/${m[1]}` };
  m = pathname.match(/^\/reservations\/(\d+)$/);
  if (m) return { title: t("res.title", { id: m[1] }), parent: "/reservations" };
  return { title: "Qonaev", parent: "/" };
}

function TopBar({ info, dark, onToggleTheme }) {
  const { lang, setLang, t } = useI18n();
  const navigate = useNavigate();
  const actions = (
    <div className="actions">
      <button className="icon-btn" onClick={() => setLang(lang === "ru" ? "en" : "ru")} aria-label={t("common.language")} title={t("common.language")}>
        <span style={{ fontSize: 13, fontWeight: 700 }}>{lang === "ru" ? "EN" : "RU"}</span>
      </button>
      <button className="icon-btn" onClick={onToggleTheme} aria-label={t("common.theme")} title={t("common.theme")}>
        <Icon name={dark ? "sun" : "moon"} />
      </button>
    </div>
  );

  if (info.home) {
    // Главная: логотип слева (на телефоне), название раздела по центру
    return (
      <header className="topbar center">
        <Link to="/" aria-label="Qonaev" style={{ zIndex: 1 }}>
          <Logo dark={dark} />
        </Link>
        <span className="title">{info.title}</span>
        <span className="spacer" />
        {actions}
      </header>
    );
  }
  return (
    <header className="topbar center">
      {info.parent ? (
        <button className="icon-btn" onClick={() => navigate(info.parent)} aria-label={t("common.back")} style={{ zIndex: 1 }}>
          <Icon name="back" />
        </button>
      ) : null}
      <span className="title">{info.title}</span>
      <span className="spacer" />
      {actions}
    </header>
  );
}

// Язык и тема: внизу левой панели (на телефоне они остаются в верхней строке)
function RailTools({ dark, onToggleTheme }) {
  const { lang, setLang, t } = useI18n();
  return (
    <div className="rail-tools">
      <button className="icon-btn" onClick={() => setLang(lang === "ru" ? "en" : "ru")} aria-label={t("common.language")} title={t("common.language")}>
        <span style={{ fontSize: 13, fontWeight: 700 }}>{lang === "ru" ? "EN" : "RU"}</span>
      </button>
      <button className="icon-btn" onClick={onToggleTheme} aria-label={t("common.theme")} title={t("common.theme")}>
        <Icon name={dark ? "sun" : "moon"} />
      </button>
    </div>
  );
}

function NavItems() {
  const { user } = useAuth();
  const { t } = useI18n();
  const items = [
    { to: "/", icon: "hotel", label: t("nav.home"), end: true },
    { to: "/reservations", icon: "calendar", label: t("nav.reservations") },
    user ? { to: "/profile", icon: "person", label: t("nav.profile") } : { to: "/login", icon: "login", label: t("auth.login") },
  ];
  return items.map((item) => (
    <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => `nav-item${isActive ? " active" : ""}`}>
      <span className="pill">
        <Icon name={item.icon} />
      </span>
      {item.label}
    </NavLink>
  ));
}

export default function App() {
  const { t } = useI18n();
  const location = useLocation();
  const { dark, toggle } = useTheme();
  const info = routeInfo(location.pathname, t);

  return (
    <div className="shell">
      <nav className="rail" aria-label="Main">
        <Link to="/" aria-label="Qonaev">
          <Logo dark={dark} />
        </Link>
        <NavItems />
        <RailTools dark={dark} onToggleTheme={toggle} />
      </nav>
      <div className="main">
        <TopBar info={info} dark={dark} onToggleTheme={toggle} />
        <main className="content">
          <Routes>
            <Route path="/" element={<RoomsPage />} />
            <Route path="/login" element={<GuestOnly><LoginPage /></GuestOnly>} />
            <Route path="/signup" element={<GuestOnly><SignupPage /></GuestOnly>} />
            <Route path="/profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />
            <Route path="/reservations" element={<ProtectedRoute><ReservationsPage /></ProtectedRoute>} />
            <Route path="/reservations/new" element={<ProtectedRoute><ReservationFormPage /></ProtectedRoute>} />
            <Route path="/reservations/:id" element={<ProtectedRoute><ReservationDetailsPage /></ProtectedRoute>} />
            <Route path="/reservations/:id/edit" element={<ProtectedRoute><ReservationFormPage /></ProtectedRoute>} />
            <Route path="*" element={<div className="center-box"><h2>404</h2><Link to="/">{t("nav.home")}</Link></div>} />
          </Routes>
        </main>
      </div>
      <nav className="bottom-nav" aria-label="Main">
        <NavItems />
        <RailTools dark={dark} onToggleTheme={toggle} />
      </nav>
    </div>
  );
}
