import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api.js";
import { useAuth } from "../auth.jsx";
import { useI18n } from "../i18n.jsx";
import { ErrorBanner, Field, Icon, Spinner, fieldError, fullDate, useErrorText, useToast } from "../ui.jsx";

// Защищённая страница: данные текущего пользователя, смена username, смена пароля.
export default function ProfilePage() {
  const { t, lang } = useI18n();
  const { user, updateProfile, logout } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const errorText = useErrorText();

  const [profile, setProfile] = useState({ username: user.username, email: user.email || "", position: user.position || "", phone: user.phone || "" });
  const [profileErrors, setProfileErrors] = useState({});
  const [profileError, setProfileError] = useState(null);
  const [savingProfile, setSavingProfile] = useState(false);

  const [pw, setPw] = useState({ old: "", next: "", confirm: "" });
  const [pwErrors, setPwErrors] = useState({});
  const [pwError, setPwError] = useState(null);
  const [savingPw, setSavingPw] = useState(false);

  async function saveProfile(e) {
    e.preventDefault();
    setProfileError(null);
    const errs = {};
    if (profile.username.trim().length < 3) errs.username = t("val.username");
    if (profile.email && !/^\S+@\S+\.\S+$/.test(profile.email)) errs.email = t("val.email");
    setProfileErrors(errs);
    if (Object.keys(errs).length) return;
    setSavingProfile(true);
    try {
      const me = await updateProfile({ ...profile, username: profile.username.trim() });
      setProfile({ username: me.username, email: me.email || "", position: me.position || "", phone: me.phone || "" });
      toast(t("profile.saved"));
    } catch (err) {
      if (err.status === 400) {
        setProfileErrors({ username: fieldError(err, "username"), email: fieldError(err, "email") });
      } else if (err.status !== 401) {
        setProfileError(errorText(err));
      }
    } finally {
      setSavingProfile(false);
    }
  }

  async function savePassword(e) {
    e.preventDefault();
    setPwError(null);
    const errs = {};
    if (!pw.old) errs.old = t("val.required");
    if (pw.next.length < 8) errs.next = t("val.password");
    if (pw.confirm !== pw.next) errs.confirm = t("val.mismatch");
    setPwErrors(errs);
    if (Object.keys(errs).length) return;
    setSavingPw(true);
    try {
      await api.changePassword(pw.old, pw.next);
      setPw({ old: "", next: "", confirm: "" });
      toast(t("profile.passwordChanged"));
    } catch (err) {
      if (err.status === 400) {
        setPwErrors({ old: fieldError(err, "old_password"), next: fieldError(err, "new_password") });
      } else if (err.status !== 401) {
        setPwError(errorText(err));
      }
    } finally {
      setSavingPw(false);
    }
  }

  async function doLogout() {
    await logout();
    toast(t("profile.loggedOut"));
    navigate("/", { replace: true });
  }

  const setP = (key) => (e) => setProfile({ ...profile, [key]: e.target.value });
  const setW = (key) => (e) => setPw({ ...pw, [key]: e.target.value });

  return (
    <div className="stack">
      <section className="section-card">
        <div className="row" style={{ gap: 16 }}>
          <div className="avatar">{user.username.slice(0, 1).toUpperCase()}</div>
          <div className="grow">
            <h2 style={{ fontSize: 22, marginBottom: 2 }}>{user.username}</h2>
            <p className="muted">{user.position || t("profile.noPosition")}</p>
          </div>
          <button className="btn outlined" onClick={doLogout}>
            <Icon name="logout" />
            {t("profile.logout")}
          </button>
        </div>
        <dl className="kv" style={{ marginTop: 16 }}>
          <dt>ID</dt>
          <dd>{user.id}</dd>
          <dt>{t("auth.username")}</dt>
          <dd>{user.username}</dd>
          <dt>{t("auth.email")}</dt>
          <dd>{user.email || "-"}</dd>
          <dt>{t("profile.position")}</dt>
          <dd>{user.position || "-"}</dd>
          <dt>{t("profile.phone")}</dt>
          <dd>{user.phone || "-"}</dd>
          <dt>{t("profile.joined")}</dt>
          <dd>{fullDate(user.date_joined, lang)}</dd>
        </dl>
      </section>

      <form className="section-card stack" onSubmit={saveProfile} noValidate>
        <h2>{t("profile.editTitle")}</h2>
        <ErrorBanner error={profileError} />
        <div className="form-grid two">
          <Field label={t("auth.username")} value={profile.username} onChange={setP("username")} error={profileErrors.username} autoComplete="username" />
          <Field label={t("auth.email")} type="email" value={profile.email} onChange={setP("email")} error={profileErrors.email} />
          <Field label={t("profile.position")} value={profile.position} onChange={setP("position")} />
          <Field label={t("profile.phone")} value={profile.phone} onChange={setP("phone")} />
        </div>
        <div className="row">
          <button className="btn" type="submit" disabled={savingProfile}>
            {savingProfile && <Spinner small />}
            {t("common.save")}
          </button>
        </div>
      </form>

      <form className="section-card stack" onSubmit={savePassword} noValidate>
        <h2>{t("profile.passwordTitle")}</h2>
        <ErrorBanner error={pwError} />
        <div className="form-grid">
          <Field label={t("profile.oldPassword")} type="password" value={pw.old} onChange={setW("old")} error={pwErrors.old} autoComplete="current-password" />
          <Field label={t("profile.newPassword")} type="password" value={pw.next} onChange={setW("next")} error={pwErrors.next} autoComplete="new-password" />
          <Field label={t("auth.confirm")} type="password" value={pw.confirm} onChange={setW("confirm")} error={pwErrors.confirm} autoComplete="new-password" />
        </div>
        <div className="row">
          <button className="btn" type="submit" disabled={savingPw}>
            {savingPw && <Spinner small />}
            {t("profile.changePassword")}
          </button>
        </div>
      </form>
    </div>
  );
}
