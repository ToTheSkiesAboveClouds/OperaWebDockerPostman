import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { api } from "../api.js";
import { useI18n } from "../i18n.jsx";
import { ErrorBanner, Field, Modal, SelectField, Skeletons, Spinner, fieldError, useErrorText, useLoad, useToast } from "../ui.jsx";

// Создание и редактирование брони. Режим определяется наличием :id в адресе.
export default function ReservationFormPage() {
  const { id } = useParams();
  const editing = Boolean(id);
  const { t } = useI18n();
  const navigate = useNavigate();
  const toast = useToast();
  const errorText = useErrorText();

  const { data, error, loading, reload } = useLoad(async () => {
    const [guests, rooms, existing] = await Promise.all([api.guests(), api.rooms(), editing ? api.reservation(id) : null]);
    return { guests, rooms, existing };
  }, [id]);

  const [form, setForm] = useState(null);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [guestModal, setGuestModal] = useState(false);
  const [extraGuests, setExtraGuests] = useState([]);

  // Форма заполняется, когда данные загрузились (при редактировании значениями брони)
  const values =
    form ??
    (data
      ? {
          guest: data.existing?.guest ?? "",
          room: data.existing?.room ?? "",
          check_in: data.existing?.check_in ?? "",
          check_out: data.existing?.check_out ?? "",
          adults: data.existing?.adults ?? 1,
        }
      : null);
  const set = (k) => (e) => setForm({ ...values, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    const errs = {};
    if (!values.guest) errs.guest = t("val.required");
    if (!values.room) errs.room = t("val.required");
    if (!values.check_in) errs.check_in = t("val.required");
    if (!values.check_out) errs.check_out = t("val.required");
    else if (values.check_in && values.check_out <= values.check_in) errs.check_out = "check_out > check_in";
    setErrors(errs);
    setFormError(null);
    if (Object.keys(errs).length) return;
    const payload = { ...values, guest: Number(values.guest), room: Number(values.room), adults: Number(values.adults) };
    setBusy(true);
    try {
      const saved = editing ? await api.updateReservation(id, payload) : await api.createReservation(payload);
      toast(editing ? t("res.updated") : t("res.created"));
      navigate(`/reservations/${saved.id}`, { replace: true });
    } catch (err) {
      if (err.status === 400) {
        setErrors(Object.fromEntries(["guest", "room", "check_in", "check_out", "adults"].map((k) => [k, fieldError(err, k)])));
        const general = fieldError(err, "detail") || fieldError(err, "non_field_errors");
        if (general) setFormError(general);
      } else if (err.status !== 401) {
        setFormError(errorText(err));
      }
    } finally {
      setBusy(false);
    }
  }

  const guests = data ? [...data.guests, ...extraGuests] : [];

  return (
    <form className="section-card stack" onSubmit={submit} noValidate>
      <h2 style={{ fontSize: 22 }}>{editing ? t("res.editTitle", { id }) : t("res.new")}</h2>
      <ErrorBanner error={error} onRetry={reload} />
      <ErrorBanner error={formError} />
      {loading ? (
        <Skeletons count={3} />
      ) : values ? (
        <>
          <div className="row" style={{ alignItems: "flex-start" }}>
            <div className="grow">
              <SelectField label={t("res.guest")} value={values.guest} onChange={set("guest")} error={errors.guest}>
                <option value="">{t("res.selectGuest")}</option>
                {guests.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.first_name} {g.last_name}
                  </option>
                ))}
              </SelectField>
            </div>
            <button type="button" className="btn tonal" onClick={() => setGuestModal(true)}>
              {t("res.newGuest")}
            </button>
          </div>
          <SelectField label={t("res.room")} value={values.room} onChange={set("room")} error={errors.room}>
            <option value="">{t("res.selectRoom")}</option>
            {data.rooms.map((r) => (
              <option key={r.id} value={r.id} disabled={r.status === "out_of_order"}>
                {r.number} · {t(`type.${r.room_type}`)} · {t("rooms.capacity", { n: r.capacity })}
              </option>
            ))}
          </SelectField>
          <div className="form-grid two">
            <Field label={t("res.checkIn")} type="date" value={values.check_in} onChange={set("check_in")} error={errors.check_in} />
            <Field label={t("res.checkOut")} type="date" value={values.check_out} onChange={set("check_out")} error={errors.check_out} />
          </div>
          <Field label={t("res.adults")} type="number" min="1" value={values.adults} onChange={set("adults")} error={errors.adults} />
          <div className="row" style={{ justifyContent: "flex-end" }}>
            <button className="btn text" type="button" onClick={() => navigate(-1)} disabled={busy}>
              {t("common.cancel")}
            </button>
            <button className="btn" type="submit" disabled={busy}>
              {busy && <Spinner small />}
              {t("common.save")}
            </button>
          </div>
        </>
      ) : null}
      {guestModal && (
        <GuestModal
          onClose={() => setGuestModal(false)}
          onCreated={(g) => {
            setExtraGuests([...extraGuests, g]);
            setForm({ ...values, guest: g.id });
            setGuestModal(false);
            toast(t("res.guestCreated"));
          }}
        />
      )}
    </form>
  );
}

function GuestModal({ onClose, onCreated }) {
  const { t } = useI18n();
  const errorText = useErrorText();
  const [g, setG] = useState({ first_name: "", last_name: "", email: "", phone: "", nationality: "" });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setG({ ...g, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    e.stopPropagation(); // модалка внутри формы брони: не отправлять внешнюю форму
    const errs = {};
    if (!g.first_name.trim()) errs.first_name = t("val.required");
    if (!g.last_name.trim()) errs.last_name = t("val.required");
    setErrors(errs);
    setError(null);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      onCreated(await api.createGuest(g));
    } catch (err) {
      if (err.status === 400) setErrors(Object.fromEntries(Object.keys(g).map((k) => [k, fieldError(err, k)])));
      else setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={t("res.newGuest")} onClose={onClose}>
      <div className="stack">
        <ErrorBanner error={error} />
        <Field label={t("res.firstName")} value={g.first_name} onChange={set("first_name")} error={errors.first_name} autoFocus />
        <Field label={t("res.lastName")} value={g.last_name} onChange={set("last_name")} error={errors.last_name} />
        <Field label={t("auth.email")} type="email" value={g.email} onChange={set("email")} error={errors.email} />
        <Field label={t("profile.phone")} value={g.phone} onChange={set("phone")} error={errors.phone} />
        <Field label={t("res.nationality")} value={g.nationality} onChange={set("nationality")} error={errors.nationality} />
        <div className="actions">
          <button className="btn text" type="button" onClick={onClose} disabled={busy}>
            {t("common.cancel")}
          </button>
          <button className="btn" type="button" onClick={submit} disabled={busy}>
            {busy && <Spinner small />}
            {t("common.add")}
          </button>
        </div>
      </div>
    </Modal>
  );
}
