import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../api.js";
import { useI18n } from "../i18n.jsx";
import { Badge, ErrorBanner, Icon, RES_COLOR, Skeletons, Spinner, shortDate, useLoad } from "../ui.jsx";

const STATUSES = ["booked", "checked_in", "checked_out", "cancelled"];
const SORTS = [
  ["-check_in", "res.sortNewest"],
  ["check_in", "res.sortOldest"],
  ["check_out", "res.sortCheckOut"],
];
const DEFAULT_SORT = "-check_in";
const PAGE_SIZE = 10;

// Защищённая страница. Поиск, фильтр, сортировка и номер страницы лежат в адресе
// (/reservations?search=...&status=...&ordering=...&page=2), поэтому после перезагрузки
// и в закладке страница выглядит так же. Данные постранично запрашиваются у сервера.
export default function ReservationsPage() {
  const { t, lang } = useI18n();
  const [params, setParams] = useSearchParams();
  const search = params.get("search") || "";
  const status = STATUSES.includes(params.get("status")) ? params.get("status") : "";
  const ordering = SORTS.some(([v]) => v === params.get("ordering")) ? params.get("ordering") : DEFAULT_SORT;
  const page = Math.max(1, parseInt(params.get("page") || "1", 10) || 1);

  // текст в поле ввода хранится отдельно и попадает в адрес по кнопке «Найти» или Enter
  const [query, setQuery] = useState(search);
  useEffect(() => setQuery(search), [search]);

  const list = useLoad(() => api.searchReservations({ search, status, ordering, page, pageSize: PAGE_SIZE }), [search, status, ordering, page]);

  // любое изменение фильтра возвращает на первую страницу, если страница не указана явно
  function update(changes) {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries({ page: "1", ...changes })) {
      const isDefault = !value || (key === "page" && value === "1") || (key === "ordering" && value === DEFAULT_SORT);
      if (isDefault) next.delete(key);
      else next.set(key, value);
    }
    setParams(next);
  }

  // страница из адреса может не существовать (сервер ответит 404): возвращаемся на первую
  useEffect(() => {
    if (list.error?.status === 404 && page > 1) update({ page: "1" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list.error]);

  const submit = (e) => {
    e.preventDefault();
    update({ search: query.trim() });
  };

  const data = list.data;
  const pages = data ? Math.max(1, Math.ceil(data.count / PAGE_SIZE)) : 1;

  return (
    <div className="stack">
      <form className="stack" onSubmit={submit}>
        <div className="row" style={{ gap: 8 }}>
          <div className="search grow">
            <Icon name="search" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("res.search")} aria-label={t("res.search")} />
          </div>
          <button className="btn" type="submit" disabled={list.loading}>
            {list.loading && <Spinner small />}
            {t("common.search")}
          </button>
        </div>
        <div className="chips">
          <button type="button" className={`chip${status === "" ? " selected" : ""}`} onClick={() => update({ status: "" })}>
            {t("common.all")}
          </button>
          {STATUSES.map((s) => (
            <button type="button" key={s} className={`chip${status === s ? " selected" : ""}`} onClick={() => update({ status: s })}>
              {t(`status.${s}`)}
            </button>
          ))}
        </div>
        <div className="field" style={{ maxWidth: 280 }}>
          <select id="res-sort" value={ordering} onChange={(e) => update({ ordering: e.target.value })}>
            {SORTS.map(([value, label]) => (
              <option key={value} value={value}>
                {t(label)}
              </option>
            ))}
          </select>
          <label htmlFor="res-sort">{t("res.sort")}</label>
        </div>
      </form>

      {list.error?.status !== 404 && <ErrorBanner error={list.error} onRetry={list.reload} />}

      {!data && list.loading && <Skeletons count={4} />}

      {data && (
        <>
          <p className="muted">{t("res.found", { n: data.count })}</p>
          {data.results.length === 0 ? (
            <div className="center-box">{t("res.empty")}</div>
          ) : (
            <div className="grid-cards">
              {data.results.map((r) => (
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
          {pages > 1 && (
            <div className="row" style={{ justifyContent: "center", gap: 12 }}>
              <button className="btn tonal" type="button" onClick={() => update({ page: String(page - 1) })} disabled={page <= 1 || list.loading}>
                {t("common.prev")}
              </button>
              <span className="muted">{t("res.page", { p: page, n: pages })}</span>
              <button className="btn tonal" type="button" onClick={() => update({ page: String(page + 1) })} disabled={page >= pages || list.loading}>
                {t("common.next")}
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
