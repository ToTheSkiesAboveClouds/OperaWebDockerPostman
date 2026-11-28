import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth.jsx";
import { useI18n } from "../i18n.jsx";
import { ErrorBanner, Field, Spinner, useErrorText, useToast } from "../ui.jsx";

export default function LoginPage() {
  const { t } = useI18n();
  const { login, expired, clearExpired } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const errorText = useErrorText();
  const from = location.state?.from;

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    if (!username.trim() || !password) {
      setError(t("auth.fillAll"));
      return;
    }
    setBusy(true);
    setError(null);
    clearExpired();
    try {
      await login(username.trim(), password);
      toast(t("auth.welcome"));
      navigate(from || "/reservations", { replace: true });
    } catch (err) {
      // 401 при входе значит неверный логин или пароль
      setError(err.status === 401 ? t("auth.badCredentials") : errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="section-card auth-card stack" onSubmit={submit} noValidate>
      <h2 style={{ fontSize: 22 }}>{t("auth.login")}</h2>
      {expired && <div className="banner info">{t("err.session")}</div>}
      {from && !expired && <div className="banner info">{t("auth.needLogin")}</div>}
      <ErrorBanner error={error} />
      <Field label={t("auth.username")} value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" autoFocus />
      <Field label={t("auth.password")} type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
      <button className="btn" type="submit" disabled={busy}>
        {busy && <Spinner small />}
        {busy ? t("common.wait") : t("auth.login")}
      </button>
      <p className="muted" style={{ textAlign: "center" }}>
        {t("auth.noAccount")} <Link to="/signup">{t("auth.signup")}</Link>
      </p>
    </form>
  );
}
