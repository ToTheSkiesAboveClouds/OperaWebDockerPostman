import { createContext, useCallback, useContext, useMemo, useState } from "react";

const RU = {
  "occ.occupied": "Заселён", "occ.arriving": "Заезд сегодня", "occ.free": "Свободен",
  "home.today": "Сегодня, {date}", "home.arrivals": "Заезды (факт / план)", "home.departures": "Выезды (факт / план)",
  "home.inHouse": "Гостей в отеле", "home.occupancy": "Загрузка отеля", "home.roomState": "Состояние номеров",
  "home.catalog": "Номера", "home.loginHint": "Войдите, чтобы увидеть заезды, выезды и загрузку отеля.",
  "common.search": "Найти", "res.hint": "Введите гостя или номер и нажмите «Найти». Пустой запрос покажет последние брони.",
  "res.showMore": "Показать ещё", "res.found": "Найдено: {n}",
  "res.sort": "Сортировка", "res.sortNewest": "Заезд: сначала новые", "res.sortOldest": "Заезд: сначала старые", "res.sortCheckOut": "По дате выезда", "res.page": "Страница {p} из {n}", "common.prev": "Назад", "common.next": "Вперёд",
  "rooms.sort": "Сортировка", "rooms.sortNumber": "По номеру", "rooms.sortPriceAsc": "Сначала дешёвые", "rooms.sortPriceDesc": "Сначала дорогие", "rooms.sortFloor": "По этажу",
  "common.retry": "Повторить", "common.cancel": "Отмена", "common.language": "Язык", "common.theme": "Тема",
  "common.back": "Назад", "common.save": "Сохранить", "common.all": "Все", "common.any": "Любое",
  "common.wait": "Подождите...", "common.optional": "Необязательно", "common.delete": "Удалить",
  "common.edit": "Изменить", "common.close": "Закрыть", "common.create": "Создать", "common.add": "Добавить",
  "nav.home": "Номера", "nav.reservations": "Брони", "nav.profile": "Профиль",
  "err.network": "Нет связи с сервером. Проверьте подключение и повторите.",
  "err.session": "Сессия истекла. Войдите снова.",
  "err.forbidden": "Недостаточно прав для этого действия.",
  "err.notFound": "Не найдено.",
  "err.server": "Ошибка сервера. Попробуйте позже.",
  "err.unknown": "Что-то пошло не так.",
  "auth.login": "Вход", "auth.signup": "Регистрация", "auth.username": "Имя пользователя", "auth.password": "Пароль",
  "auth.email": "Email", "auth.confirm": "Повторите пароль", "auth.fillAll": "Введите имя пользователя и пароль.",
  "auth.welcome": "Добро пожаловать!", "auth.badCredentials": "Неверное имя пользователя или пароль.",
  "auth.needLogin": "Для этой страницы нужно войти.", "auth.noAccount": "Нет аккаунта?",
  "auth.haveAccount": "Уже есть аккаунт?", "auth.created": "Аккаунт создан",
  "val.username": "Минимум 3 символа.", "val.password": "Минимум 8 символов.", "val.mismatch": "Пароли не совпадают.",
  "val.email": "Некорректный email.", "val.required": "Обязательное поле.",
  "rooms.heading": "Номера отеля", "rooms.sub": "Публичный каталог, доступен без входа.",
  "rooms.loginHint": "Войдите, чтобы управлять бронированиями.", "rooms.statRooms": "Номеров",
  "rooms.statClean": "Чистых", "rooms.statAmenities": "Удобств", "rooms.statFrom": "От / ночь",
  "rooms.search": "Поиск по номеру", "rooms.amenity": "Удобство", "rooms.empty": "Ничего не найдено.",
  "rooms.room": "Номер", "rooms.floor": "{n} этаж", "rooms.capacity": "до {n} гостей", "rooms.night": "ночь",
  "type.single": "Одноместный", "type.double": "Двухместный", "type.twin": "Твин", "type.suite": "Люкс",
  "roomStatus.clean": "Чистый", "roomStatus.dirty": "Грязный", "roomStatus.out_of_order": "Не работает",
  "profile.position": "Должность", "profile.phone": "Телефон", "profile.joined": "Дата регистрации",
  "profile.noPosition": "Должность не указана", "profile.logout": "Выйти", "profile.loggedOut": "Вы вышли",
  "profile.editTitle": "Изменить данные", "profile.saved": "Профиль сохранён",
  "profile.passwordTitle": "Смена пароля", "profile.oldPassword": "Текущий пароль",
  "profile.newPassword": "Новый пароль", "profile.changePassword": "Сменить пароль",
  "profile.passwordChanged": "Пароль изменён",
  "res.title": "Бронь #{id}", "res.editTitle": "Изменение брони #{id}", "res.new": "Новая бронь",
  "res.heading": "Бронирования", "res.search": "Поиск по гостю или номеру",
  "res.empty": "Бронирований нет.", "res.guest": "Гость", "res.room": "Номер", "res.checkIn": "Заезд",
  "res.checkOut": "Выезд", "res.adults": "Взрослых", "res.nights": "Ночей", "res.status": "Статус",
  "res.created": "Бронь создана", "res.updated": "Бронь обновлена", "res.deleted": "Бронь удалена",
  "res.newGuest": "Новый гость", "res.selectGuest": "Выберите гостя", "res.selectRoom": "Выберите номер",
  "res.firstName": "Имя", "res.lastName": "Фамилия", "res.nationality": "Гражданство",
  "res.guestCreated": "Гость добавлен",
  "status.booked": "Ожидается", "status.checked_in": "В отеле", "status.checked_out": "Выехал", "status.cancelled": "Отменена",
  "act.check-in": "Заселить", "act.check-out": "Выселить", "act.cancel": "Отменить бронь",
  "act.done": "Готово",
  "confirm.delete": "Удалить бронь #{id}? Это действие нельзя отменить.",
  "confirm.cancel": "Отменить бронь #{id}?", "confirm.checkOut": "Выселить гостя? Счёт будет закрыт.",
  "confirm.checkIn": "Заселить гостя в номер?", "confirm.deleteCharge": "Удалить строку счёта?",
  "folio.title": "Счёт", "folio.charges": "Начислено", "folio.payments": "Оплачено", "folio.balance": "Баланс",
  "folio.empty": "Строк счёта нет.", "folio.add": "Добавить строку", "folio.kind": "Тип",
  "folio.charge": "Начисление", "folio.payment": "Оплата", "folio.description": "Описание",
  "folio.amount": "Сумма", "folio.added": "Строка добавлена", "folio.removed": "Строка удалена",
  "folio.closed": "Счёт закрыт: изменения недоступны.",
};

const EN = {
  "occ.occupied": "Occupied", "occ.arriving": "Arriving today", "occ.free": "Vacant",
  "home.today": "Today, {date}", "home.arrivals": "Arrivals (done / planned)", "home.departures": "Departures (done / planned)",
  "home.inHouse": "Guests in house", "home.occupancy": "Hotel occupancy", "home.roomState": "Room status",
  "home.catalog": "Rooms", "home.loginHint": "Log in to see arrivals, departures and occupancy.",
  "common.search": "Search", "res.hint": "Enter a guest or room and press Search. An empty query shows the latest reservations.",
  "res.showMore": "Show more", "res.found": "Found: {n}",
  "res.sort": "Sort", "res.sortNewest": "Check-in: newest first", "res.sortOldest": "Check-in: oldest first", "res.sortCheckOut": "By check-out date", "res.page": "Page {p} of {n}", "common.prev": "Previous", "common.next": "Next",
  "rooms.sort": "Sort", "rooms.sortNumber": "By number", "rooms.sortPriceAsc": "Cheapest first", "rooms.sortPriceDesc": "Most expensive first", "rooms.sortFloor": "By floor",
  "common.retry": "Retry", "common.cancel": "Cancel", "common.language": "Language", "common.theme": "Theme",
  "common.back": "Back", "common.save": "Save", "common.all": "All", "common.any": "Any",
  "common.wait": "Please wait...", "common.optional": "Optional", "common.delete": "Delete",
  "common.edit": "Edit", "common.close": "Close", "common.create": "Create", "common.add": "Add",
  "nav.home": "Rooms", "nav.reservations": "Reservations", "nav.profile": "Profile",
  "err.network": "Cannot reach the server. Check your connection and retry.",
  "err.session": "Session expired. Please log in again.",
  "err.forbidden": "You do not have permission for this action.",
  "err.notFound": "Not found.",
  "err.server": "Server error. Try again later.",
  "err.unknown": "Something went wrong.",
  "auth.login": "Log in", "auth.signup": "Sign up", "auth.username": "Username", "auth.password": "Password",
  "auth.email": "Email", "auth.confirm": "Confirm password", "auth.fillAll": "Enter username and password.",
  "auth.welcome": "Welcome!", "auth.badCredentials": "Wrong username or password.",
  "auth.needLogin": "You need to log in to open this page.", "auth.noAccount": "No account?",
  "auth.haveAccount": "Already have an account?", "auth.created": "Account created",
  "val.username": "At least 3 characters.", "val.password": "At least 8 characters.", "val.mismatch": "Passwords do not match.",
  "val.email": "Invalid email.", "val.required": "Required field.",
  "rooms.heading": "Hotel rooms", "rooms.sub": "Public catalog, no login needed.",
  "rooms.loginHint": "Log in to manage reservations.", "rooms.statRooms": "Rooms",
  "rooms.statClean": "Clean", "rooms.statAmenities": "Amenities", "rooms.statFrom": "From / night",
  "rooms.search": "Search by number", "rooms.amenity": "Amenity", "rooms.empty": "Nothing found.",
  "rooms.room": "Room", "rooms.floor": "floor {n}", "rooms.capacity": "up to {n} guests", "rooms.night": "night",
  "type.single": "Single", "type.double": "Double", "type.twin": "Twin", "type.suite": "Suite",
  "roomStatus.clean": "Clean", "roomStatus.dirty": "Dirty", "roomStatus.out_of_order": "Out of order",
  "profile.position": "Position", "profile.phone": "Phone", "profile.joined": "Joined",
  "profile.noPosition": "No position set", "profile.logout": "Log out", "profile.loggedOut": "Logged out",
  "profile.editTitle": "Edit profile", "profile.saved": "Profile saved",
  "profile.passwordTitle": "Change password", "profile.oldPassword": "Current password",
  "profile.newPassword": "New password", "profile.changePassword": "Change password",
  "profile.passwordChanged": "Password changed",
  "res.title": "Reservation #{id}", "res.editTitle": "Edit reservation #{id}", "res.new": "New reservation",
  "res.heading": "Reservations", "res.search": "Search by guest or room",
  "res.empty": "No reservations.", "res.guest": "Guest", "res.room": "Room", "res.checkIn": "Check-in",
  "res.checkOut": "Check-out", "res.adults": "Adults", "res.nights": "Nights", "res.status": "Status",
  "res.created": "Reservation created", "res.updated": "Reservation updated", "res.deleted": "Reservation deleted",
  "res.newGuest": "New guest", "res.selectGuest": "Select guest", "res.selectRoom": "Select room",
  "res.firstName": "First name", "res.lastName": "Last name", "res.nationality": "Nationality",
  "res.guestCreated": "Guest added",
  "status.booked": "Expected", "status.checked_in": "In house", "status.checked_out": "Checked out", "status.cancelled": "Cancelled",
  "act.check-in": "Check in", "act.check-out": "Check out", "act.cancel": "Cancel reservation",
  "act.done": "Done",
  "confirm.delete": "Delete reservation #{id}? This cannot be undone.",
  "confirm.cancel": "Cancel reservation #{id}?", "confirm.checkOut": "Check the guest out? The folio will be closed.",
  "confirm.checkIn": "Check the guest in?", "confirm.deleteCharge": "Delete this folio line?",
  "folio.title": "Folio", "folio.charges": "Charges", "folio.payments": "Payments", "folio.balance": "Balance",
  "folio.empty": "No folio lines.", "folio.add": "Add line", "folio.kind": "Type",
  "folio.charge": "Charge", "folio.payment": "Payment", "folio.description": "Description",
  "folio.amount": "Amount", "folio.added": "Line added", "folio.removed": "Line removed",
  "folio.closed": "Folio is closed: no changes allowed.",
};

const DICT = { ru: RU, en: EN };
const I18nContext = createContext(null);

function initialLang() {
  try {
    return localStorage.getItem("qonaev.lang") || "ru";
  } catch {
    return "ru";
  }
}

export function I18nProvider({ children }) {
  const [lang, setLangState] = useState(initialLang);
  const setLang = useCallback((l) => {
    setLangState(l);
    try {
      localStorage.setItem("qonaev.lang", l);
    } catch {
      /* ignore */
    }
    document.documentElement.lang = l;
  }, []);
  const t = useCallback(
    (key, vars) => {
      let s = DICT[lang][key] ?? RU[key] ?? key;
      if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, v);
      return s;
    },
    [lang]
  );
  const value = useMemo(() => ({ lang, setLang, t }), [lang, setLang, t]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export const useI18n = () => useContext(I18nContext);
