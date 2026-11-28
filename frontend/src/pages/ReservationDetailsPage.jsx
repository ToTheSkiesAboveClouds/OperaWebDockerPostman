import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api } from "../api.js";
import { useI18n } from "../i18n.jsx";
import {
  Badge, ConfirmDialog, ErrorBanner, Field, Icon, Modal, RES_COLOR, SelectField, Skeletons, Spinner,
  fieldError, fullDate, money, useErrorText, useLoad, useToast,
} from "../ui.jsx";

export default function ReservationDetailsPage() {
  const { id } = useParams();
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const toast = useToast();
  const errorText = useErrorText();

  const { data, error, loading, reload } = useLoad(async () => {
    const [reservation, folio] = await Promise.all([api.reservation(id), api.folio(id)]);
    return { reservation, folio };
  }, [id]);

  const [confirm, setConfirm] = useState(null); // {kind, id?}
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState(null);
  const [chargeOpen, setChargeOpen] = useState(false);

  const r = data?.reservation;
  const folio = data?.folio;
  const closed = r && (r.status === "checked_out" || r.status === "cancelled");

  async function run(fn, okMessage, after) {
    setBusy(true);
    setActionError(null);
    try {
      await fn();
      setConfirm(null);
      toast(okMessage);
      if (after) after();
      else reload();
    } catch (err) {
      setConfirm(null);
      if (err.status !== 401) setActionError((err.data?.detail || errorText(err)));
    } finally {
      setBusy(false);
    }
  }

  function onConfirm() {
    if (confirm.kind === "delete") return run(() => api.deleteReservation(id), t("res.deleted"), () => navigate("/reservations", { replace: true }));
    if (confirm.kind === "charge") return run(() => api.deleteCharge(confirm.id), t("folio.removed"));
    return run(() => api.action(id, confirm.kind), t("act.done"));
  }

  const confirmText = confirm && {
    delete: t("confirm.delete", { id }),
    cancel: t("confirm.cancel", { id }),
    "check-in": t("confirm.checkIn"),
    "check-out": t("confirm.checkOut"),
    charge: t("confirm.deleteCharge"),
  }[confirm.kind];

  return (
    <div className="stack">
      <ErrorBanner error={error} onRetry={reload} />
      <ErrorBanner error={actionError} />
      {loading ? (
        <Skeletons count={3} />
      ) : r ? (
        <>
          <section className="section-card">
            <div className="row between" style={{ marginBottom: 12 }}>
              <h2 style={{ fontSize: 22 }}>{r.guest_name}</h2>
              <Badge color={RES_COLOR[r.status]} solid>
                {t(`status.${r.status}`)}
              </Badge>
            </div>
            <dl className="kv">
              <dt>{t("res.room")}</dt>
              <dd>{r.room_number}</dd>
              <dt>{t("res.checkIn")}</dt>
              <dd>{fullDate(r.check_in, lang)}</dd>
              <dt>{t("res.checkOut")}</dt>
              <dd>{fullDate(r.check_out, lang)}</dd>
              <dt>{t("res.nights")}</dt>
              <dd>{r.nights}</dd>
              <dt>{t("res.adults")}</dt>
              <dd>{r.adults}</dd>
            </dl>
            <div className="row wrap" style={{ marginTop: 16 }}>
              {r.status === "booked" && (
                <>
                  <button className="btn" onClick={() => setConfirm({ kind: "check-in" })}>
                    {t("act.check-in")}
                  </button>
                  <Link className="btn tonal" to={`/reservations/${r.id}/edit`}>
                    {t("common.edit")}
                  </Link>
                  <button className="btn outlined" onClick={() => setConfirm({ kind: "cancel" })}>
                    {t("act.cancel")}
                  </button>
                </>
              )}
              {r.status === "checked_in" && (
                <button className="btn" onClick={() => setConfirm({ kind: "check-out" })}>
                  {t("act.check-out")}
                </button>
              )}
              <button className="btn danger" onClick={() => setConfirm({ kind: "delete" })}>
                {t("common.delete")}
              </button>
            </div>
          </section>

          <section className="section-card stack">
            <div className="row between">
              <h2>{t("folio.title")}</h2>
              {!closed && (
                <button className="btn tonal" onClick={() => setChargeOpen(true)}>
                  <Icon name="plus" />
                  {t("folio.add")}
                </button>
              )}
            </div>
            <div className="stat-grid" style={{ marginBottom: 0 }}>
              <div className="stat">
                <div className="value">{money(folio.total_charges)}</div>
                <div className="label">{t("folio.charges")}</div>
              </div>
              <div className="stat">
                <div className="value">{money(folio.total_payments)}</div>
                <div className="label">{t("folio.payments")}</div>
              </div>
              <div className="stat">
                <div className="value">{money(folio.balance)}</div>
                <div className="label">{t("folio.balance")}</div>
              </div>
            </div>
            {closed && <div className="banner info">{t("folio.closed")}</div>}
            {folio.lines.length === 0 ? (
              <p className="muted">{t("folio.empty")}</p>
            ) : (
              <ul className="lines">
                {folio.lines.map((l) => (
                  <li key={l.id} className="row between">
                    <div className="grow">
                      <div>{l.description}</div>
                      <div className="muted">{t(`folio.${l.kind}`)}</div>
                    </div>
                    <strong style={{ color: l.kind === "payment" ? "var(--green)" : undefined }}>
                      {l.kind === "payment" ? "-" : ""}
                      {money(l.amount)}
                    </strong>
                    {!closed && (
                      <button className="icon-btn" aria-label={t("common.delete")} onClick={() => setConfirm({ kind: "charge", id: l.id })}>
                        <Icon name="trash" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      ) : null}

      {confirm && (
        <ConfirmDialog
          title={confirmText}
          text={confirmText}
          confirmLabel={confirm.kind === "delete" || confirm.kind === "charge" ? t("common.delete") : t(`act.${confirm.kind}`)}
          danger={confirm.kind === "delete" || confirm.kind === "charge" || confirm.kind === "cancel"}
          busy={busy}
          onConfirm={onConfirm}
          onCancel={() => setConfirm(null)}
        />
      )}
      {chargeOpen && (
        <ChargeModal
          reservationId={id}
          onClose={() => setChargeOpen(false)}
          onSaved={() => {
            setChargeOpen(false);
            toast(t("folio.added"));
            reload();
          }}
        />
      )}
    </div>
  );
}

function ChargeModal({ reservationId, onClose, onSaved }) {
  const { t } = useI18n();
  const errorText = useErrorText();
  const [form, setForm] = useState({ kind: "charge", description: "", amount: "" });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    const errs = {};
    if (!form.description.trim()) errs.description = t("val.required");
    if (!(Number(form.amount) > 0)) errs.amount = t("val.required");
    setErrors(errs);
    setError(null);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      await api.addCharge(reservationId, { ...form, description: form.description.trim() });
      onSaved();
    } catch (err) {
      if (err.status === 400) {
        setErrors({ description: fieldError(err, "description"), amount: fieldError(err, "amount") });
        const general = fieldError(err, "reservation") || fieldError(err, "detail");
        if (general) setError(general);
      } else setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={t("folio.add")} onClose={onClose}>
      <form className="stack" onSubmit={submit} noValidate>
        {error && <div className="banner error">{error}</div>}
        <SelectField label={t("folio.kind")} value={form.kind} onChange={set("kind")}>
          <option value="charge">{t("folio.charge")}</option>
          <option value="payment">{t("folio.payment")}</option>
        </SelectField>
        <Field label={t("folio.description")} value={form.description} onChange={set("description")} error={errors.description} autoFocus />
        <Field label={t("folio.amount")} type="number" min="0" step="0.01" value={form.amount} onChange={set("amount")} error={errors.amount} />
        <div className="actions">
          <button className="btn text" type="button" onClick={onClose} disabled={busy}>
            {t("common.cancel")}
          </button>
          <button className="btn" type="submit" disabled={busy}>
            {busy && <Spinner small />}
            {t("common.add")}
          </button>
        </div>
      </form>
    </Modal>
  );
}
