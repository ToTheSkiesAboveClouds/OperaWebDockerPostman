import { useMemo } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../api.js";
import { useAuth } from "../auth.jsx";
import { useI18n } from "../i18n.jsx";
import { Badge, ErrorBanner, Icon, OCC_COLOR, ROOM_COLOR, Skeletons, money, useLoad } from "../ui.jsx";

const TYPES = ["single", "double", "twin", "suite"];
const STATES = ["clean", "dirty", "out_of_order"];
const SORTS = [
  ["number", "rooms.sortNumber"],
  ["rate_per_night", "rooms.sortPriceAsc"],
  ["-rate_per_night", "rooms.sortPriceDesc"],
  ["floor", "rooms.sortFloor"],
];

// Главная (повторяет главный экран мобильного приложения). Состояние номеров и каталог публичные,
// заезды, выезды и загрузка отеля видны только вошедшему пользователю.
export default function RoomsPage() {
  const { t, lang } = useI18n();
  const { user } = useAuth();
  const rooms = useLoad(() => api.rooms());
  const dash = useLoad(() => (user ? api.dashboard() : Promise.resolve(null)), [user?.id]);
  // поиск, тип и сортировка хранятся в адресе (/?search=12&type=suite&ordering=-rate_per_night)
  const [params, setParams] = useSearchParams();
  const query = params.get("search") || "";
  const type = TYPES.includes(params.get("type")) ? params.get("type") : "all";
  const ordering = SORTS.some(([v]) => v === params.get("ordering")) ? params.get("ordering") : "number";
  function setParam(key, value, defaultValue) {
    const next = new URLSearchParams(params);
    if (!value || value === defaultValue) next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: true });
  }

  const list = rooms.data ?? [];
  const counts = useMemo(() => Object.fromEntries(STATES.map((s) => [s, list.filter((r) => r.status === s).length])), [list]);
  const filtered = useMemo(() => {
    const desc = ordering.startsWith("-");
    const field = ordering.replace("-", "");
    const key = (r) => (field === "rate_per_night" ? Number(r.rate_per_night) : field === "floor" ? r.floor : r.number);
    const rows = list.filter((r) => (type === "all" || r.room_type === type) && (!query || r.number.includes(query.trim())));
    rows.sort((a, b) => {
      const x = key(a);
      const y = key(b);
      const cmp = typeof x === "number" ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true });
      return desc ? -cmp : cmp;
    });
    return rows;
  }, [list, type, query, ordering]);
  const today = new Date().toLocaleDateString(lang === "ru" ? "ru-RU" : "en-GB");
  const d = dash.data;
  const pct = (done, planned) => (planned ? Math.round((100 * done) / planned) : 0);

  return (
    <div className="stack">
      <div>
        <h1 style={{ fontSize: 24 }}>{t("home.today", { date: today })}</h1>
      </div>

      {!user && (
        <div className="banner info">
          <span className="grow">{t("home.loginHint")}</span>
          <Link className="btn tonal" to="/login">
            {t("auth.login")}
          </Link>
        </div>
      )}
      <ErrorBanner error={rooms.error} onRetry={rooms.reload} />
      <ErrorBanner error={dash.error} onRetry={dash.reload} />

      {user && d && (
        <div className="home-grid">
          <div className="stat">
            <div className="label">{t("home.arrivals")}</div>
            <div className="value">
              {d.arrivals.done} / {d.arrivals.planned}
            </div>
            <div className="progress"><span style={{ width: `${pct(d.arrivals.done, d.arrivals.planned)}%` }} /></div>
          </div>
          <div className="stat">
            <div className="label">{t("home.departures")}</div>
            <div className="value">
              {d.departures.done} / {d.departures.planned}
            </div>
            <div className="progress"><span style={{ width: `${pct(d.departures.done, d.departures.planned)}%` }} /></div>
          </div>
          <div className="stat">
            <div className="value">{d.in_house}</div>
            <div className="label">{t("home.inHouse")}</div>
          </div>
          <div className="stat">
            <div className="value">{d.occupancy_percent}%</div>
            <div className="label">{t("home.occupancy")}</div>
          </div>
        </div>
      )}

      {rooms.loading ? (
        <Skeletons count={4} />
      ) : rooms.data ? (
        <>
          <section className="section-card stack">
            <h2>{t("home.roomState")}</h2>
            <div className="state-bar">
              {STATES.map((s) => (
                <span key={s} style={{ flex: counts[s] || 0, background: ROOM_COLOR[s] }} />
              ))}
            </div>
            <div className="state-tiles">
              {STATES.map((s) => (
                <div key={s} className="state-tile">
                  <span className="dot" style={{ background: ROOM_COLOR[s] }} />
                  <span className="grow">{t(`roomStatus.${s}`)}</span>
                  <strong>{counts[s]}</strong>
                </div>
              ))}
            </div>
          </section>

          <h2 style={{ marginTop: 4 }}>{t("home.catalog")}</h2>
          <div className="search">
            <Icon name="search" />
            <input value={query} onChange={(e) => setParam("search", e.target.value, "")} placeholder={t("rooms.search")} aria-label={t("rooms.search")} />
          </div>
          <div className="chips">
            {["all", ...TYPES].map((v) => (
              <button key={v} className={`chip${type === v ? " selected" : ""}`} onClick={() => setParam("type", v, "all")}>
                {v === "all" ? t("common.all") : t(`type.${v}`)}
              </button>
            ))}
          </div>
          <div className="field" style={{ maxWidth: 280 }}>
            <select id="room-sort" value={ordering} onChange={(e) => setParam("ordering", e.target.value, "number")}>
              {SORTS.map(([value, label]) => (
                <option key={value} value={value}>
                  {t(label)}
                </option>
              ))}
            </select>
            <label htmlFor="room-sort">{t("rooms.sort")}</label>
          </div>

          {filtered.length === 0 ? (
            <div className="center-box">{t("rooms.empty")}</div>
          ) : (
            <div className="grid-cards">
              {filtered.map((room) => (
                <article key={room.id} className="card stack" style={{ gap: 6 }}>
                  <div className="row between">
                    <h3>
                      {t("rooms.room")} {room.number}
                    </h3>
                    <Badge color={OCC_COLOR[room.occupancy]} solid>
                      {t(`occ.${room.occupancy}`)}
                    </Badge>
                  </div>
                  <p className="muted">
                    {t(`type.${room.room_type}`)} · {t("rooms.floor", { n: room.floor })} · {t("rooms.capacity", { n: room.capacity })}
                  </p>
                  <p className="muted">
                    <span className="dot" style={{ background: ROOM_COLOR[room.status] }} /> {t(`roomStatus.${room.status}`)}
                  </p>
                  <p style={{ fontWeight: 600 }}>
                    {money(room.rate_per_night)} <span className="muted">/ {t("rooms.night")}</span>
                  </p>
                </article>
              ))}
            </div>
          )}
        </>
      ) : null}
    </div>
  );
}
