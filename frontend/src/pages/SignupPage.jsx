import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../auth.jsx";
import { useI18n } from "../i18n.jsx";
import { ErrorBanner, Field, Spinner, fieldError, useErrorText, useToast } from "../ui.jsx";

export default function SignupPage() {
  const { t } = useI18n();
  const { signup } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const errorText = useErrorText();

  const [form, setForm] = useState({ username: "", email: "", position: "", password: "", confirm: "" });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  // Проверка на стороне клиента; те же правила сервер проверит ещё раз
  function validate() {
    const next = {};
    if (form.username.trim().length < 3) next.username = t("val.username");
    if (form.password.length < 8) next.password = t("val.password");
    if (form.confirm !== form.password) next.confirm = t("val.mismatch");
    if (form.email && !/^\S+@\S+\.\S+$/.test(form.email)) next.email = t("val.email");
    return next;
  }

  async function submit(e) {
    e.preventDefault();
    const next = validate();
    setErrors(next);
    setError(null);
    if (Object.keys(next).length) return;
    setBusy(true);
    try {
      const payload = { username: form.username.trim(), password: form.password };
      if (form.email) payload.email = form.email;
      if (form.position) payload.position = form.position;
      await signup(payload);
      toast(t("auth.created"));
      navigate("/profile", { replace: true });
    } catch (err) {
      if (err.status === 400) {
        setErrors({
          username: fieldError(err, "username"),
          password: fieldError(err, "password"),
          email: fieldError(err, "email"),
        });
      } else {
        setError(errorText(err));
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="section-card auth-card stack" onSubmit={submit} noValidate>
      <h2 style={{ fontSize: 22 }}>{t("auth.signup")}</h2>
      <ErrorBanner error={error} />
      <Field label={t("auth.username")} value={form.username} onChange={set("username")} error={errors.username} autoComplete="username" autoFocus />
      <Field label={t("auth.email")} type="email" value={form.email} onChange={set("email")} error={errors.email} autoComplete="email" help={t("common.optional")} />
      <Field label={t("profile.position")} value={form.position} onChange={set("position")} help={t("common.optional")} />
      <Field label={t("auth.password")} type="password" value={form.password} onChange={set("password")} error={errors.password} help={t("val.password")} autoComplete="new-password" />
      <Field label={t("auth.confirm")} type="password" value={form.confirm} onChange={set("confirm")} error={errors.confirm} autoComplete="new-password" />
      <button className="btn" type="submit" disabled={busy}>
        {busy && <Spinner small />}
        {busy ? t("common.wait") : t("auth.signup")}
      </button>
      <p className="muted" style={{ textAlign: "center" }}>
        {t("auth.haveAccount")} <Link to="/login">{t("auth.login")}</Link>
      </p>
    </form>
  );
}
