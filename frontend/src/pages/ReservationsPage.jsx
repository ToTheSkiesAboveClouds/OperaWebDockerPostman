import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api.js";
import { useI18n } from "../i18n.jsx";
import { Badge, ErrorBanner, Icon, RES_COLOR, Skeletons, Spinner, shortDate, useErrorText } from "../ui.jsx";

const STATUSES = ["booked", "checked_in", "checked_out", "cancelled"];

// Защищённая страница. Список не грузится сам: запрос уходит только по кнопке «Найти»
// (или Enter), а не на каждый введённый символ. Результат приходит страницами по 50.
export default function ReservationsPage() {
  const { t, lang } = useI18n();
  const errorText = useErrorText();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [result, setResult] = useState(null); // {items, count, next, search, status}
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  async function load(page, append) {
    setLoading(true);
    setError(null);
    const params = append ? { search: result.search, status: result.status, page } : { search: query.trim(), status, page };
    try {
      const data = await api.searchReservations(params);
      setResult({
        items: append ? [...result.items, ...data.results] : data.results,
        count: data.count,
        next: data.next ? page + 1 : null,
        search: params.search,
        status: params.status,
      });
    } catch (err) {
      if (err.status !== 401) setError(errorText(err));
    } finally {
      setLoading(false);
    }
  }

  const submit = (e) => {
    e.preventDefault();
    load(1, false);
  };

  return (
    <div className="stack">
      <form className="stack" onSubmit={submit}>
        <div className="row" style={{ gap: 8 }}>
          <div className="search grow">
            <Icon name="search" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("res.search")} aria-label={t("res.search")} />
          </div>
          <button className="btn" type="submit" disabled={loading}>
            {loading && !result?.next ? <Spinner small /> : null}
            {t("common.search")}
          </button>
        </div>
        <div className="chips">
          <button type="button" className={`chip${status === "" ? " selected" : ""}`} onClick={() => setStatus("")}>
            {t("common.all")}
          </button>
          {STATUSES.map((s) => (
            <button type="button" key={s} className={`chip${status === s ? " selected" : ""}`} onClick={() => setStatus(s)}>
              {t(`status.${s}`)}
            </button>
          ))}
        </div>
      </form>

      <ErrorBanner error={error} onRetry={() => load(1, false)} />

      {!result && !loading && !error && <div className="center-box">{t("res.hint")}</div>}
      {loading && !result && <Skeletons count={4} />}

      {result && (
        <>
          <p className="muted">{t("res.found", { n: result.count })}</p>
          {result.items.length === 0 ? (
            <div className="center-box">{t("res.empty")}</div>
          ) : (
            <div className="grid-cards">
              {result.items.map((r) => (
                <Link key={r.id} to={`/reservations/${r.id}`} className="card stack link-card" style={{ gap: 6 }}>
                  <div className="row between">
                    <h3>{r.guest_name}</h3>
                    <Badge color={RES_COLOR[r.status]} solid>
                      {t(`status.${r.status}`)}
                    </Badge>
                  </div>
                  <p className="muted">
                    {t("res.room")} {r.room_number} · {shortDate(r.check_in, lang)} - {shortDate(r.check_out, lang)} · {r.nights} {t("res.nights").toLowerCase()}
                  </p>
                </Link>
              ))}
            </div>
          )}
          {result.next && (
            <div className="row" style={{ justifyContent: "center" }}>
              <button className="btn tonal" onClick={() => load(result.next, true)} disabled={loading}>
                {loading && <Spinner small />}
                {t("res.showMore")}
              </button>
            </div>
          )}
        </>
      )}
      <Link to="/reservations/new" className="fab" aria-label={t("res.new")}>
        <Icon name="plus" />
      </Link>
    </div>
  );
}
