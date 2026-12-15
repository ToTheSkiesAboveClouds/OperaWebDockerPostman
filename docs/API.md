# Hotel PMS: документация API

Базовый URL: `http://localhost:8000` (порт задаётся переменной `APP_PORT`).
Формат: JSON. Авторизация: JWT (заголовок `Authorization: Bearer <access>`), см. раздел «Аутентификация». Через frontend тот же API доступен по `http://localhost:3000/api/` (nginx проксирует запросы на backend).
Все списки пагинируются: ответ имеет вид `{"count": N, "next": ..., "previous": ..., "results": [...]}`, размер страницы 50, номер страницы в параметре `?page=`.
Деньги везде передаются **строкой** с двумя знаками: `"32000.00"`.

## Коды ответов

| Код | Когда |
|---|---|
| 200 | успешное чтение, обновление или действие |
| 201 | объект создан |
| 204 | объект удалён (тела нет) |
| 400 | ошибка валидации или недопустимое действие |
| 401 | нет токена, он недействителен или истёк |
| 404 | объект не найден |
| 409 | удаление невозможно: есть связанные бронирования |

Ошибка валидации полей: `{"email": ["This field is required."]}`.
Бизнес-ошибка: `{"detail": "..."}` или `{"detail": ["..."]}`.

## Права доступа

По умолчанию любой эндпоинт требует токен (`IsAuthenticated`). Публичными сделаны только чтение каталога номеров и удобств, регистрация, вход и обновление токена.

| Эндпоинт | GET | POST / PUT / PATCH / DELETE |
|---|---|---|
| `/health/` | публично | - |
| `/api/rooms/`, `/api/rooms/{id}/` | **публично** | нужен токен |
| `/api/amenities/`, `/api/amenities/{id}/`, `/api/amenities/{id}/rooms/` | **публично** | нужен токен |
| `/api/guests/`, `/api/passports/`, `/api/reservations/`, `/api/charges/` и вложенные | нужен токен | нужен токен |
| `/api/rooms/{id}/reservations/` | нужен токен | - |
| `/api/auth/signup/`, `/api/auth/login/`, `/api/auth/refresh/` | - | публично (POST) |
| `/api/auth/logout/` | - | нужен токен (POST) |
| `/api/auth/me/`, `/api/auth/change-password/` | нужен токен | нужен токен |
| `/api/dashboard/` | нужен токен | - |

## Аутентификация (JWT)

Используется библиотека `djangorestframework-simplejwt`. Access-токен живёт 30 минут (`JWT_ACCESS_MINUTES`), refresh-токен 1 день (`JWT_REFRESH_DAYS`).

### `POST /api/auth/signup/` → `201`

```json
{"username": "student1", "email": "s@example.com", "password": "Passw0rd!2026", "position": "Receptionist"}
```

Ответ: `{"user": {...}, "access": "...", "refresh": "..."}`. Ошибки `400`: имя занято (без учёта регистра), короче 3 символов, слабый пароль (минимум 8 символов, не только цифры, не слишком простой).

### `POST /api/auth/login/` → `200`

```json
{"username": "student1", "password": "Passw0rd!2026"}
```

Ответ: `{"access": "...", "refresh": "..."}`. Неверные данные: `401`.

### `POST /api/auth/refresh/` → `200`

Тело `{"refresh": "..."}`, ответ `{"access": "..."}`. Просроченный или неверный refresh: `401`.

### `POST /api/auth/logout/` → `204`

Тело: `{"refresh": "<refresh-токен>"}`. Refresh попадает в чёрный список, и по нему больше нельзя получить новый access. Без поля `refresh` ответ `400`, с неверным или просроченным токеном тоже `400`, без access-токена `401`. Уже выданный access действует до конца своего срока (по умолчанию 30 минут), поэтому клиент после выхода удаляет оба токена у себя.

### `GET /api/auth/me/` → `200`

Текущий пользователь: `{"id", "username", "email", "date_joined", "position", "phone"}`.

### `PATCH /api/auth/me/` → `200`

Обновление профиля, например `{"username": "newname"}`. Имя должно быть уникальным и не короче 3 символов, иначе `400`.

### `POST /api/auth/change-password/` → `200`

```json
{"old_password": "Passw0rd!2026", "new_password": "NewPassw0rd!2027"}
```

Старый пароль неверный, новый совпадает со старым или слабый: `400` с ключом `old_password` или `new_password`.

Готовых логинов нет: администратор создаётся из `ADMIN_USERNAME` / `ADMIN_PASSWORD` при старте и заводит остальных в `/admin/`, либо пользователь регистрируется сам через `POST /api/auth/signup/`.

## Параметры списков: поиск, фильтры, сортировка, страницы

Работают в списках гостей, номеров и броней (`GET /api/guests/`, `/api/rooms/`, `/api/reservations/`).

| Параметр | Пример | Что делает |
|---|---|---|
| `search` | `?search=Ivan 101` | гости: имя, фамилия, телефон; номера: часть номера; брони: имя гостя или номер, каждое слово должно встретиться |
| фильтры | `?status=booked&room_type=suite` | точное совпадение (набор зависит от ресурса, см. ниже) |
| `ordering` | `?ordering=-check_in` | сортировка, минус означает по убыванию, поля через запятую. Неизвестное поле даёт `400` |
| `page` | `?page=2` | номер страницы; страница вне диапазона даёт `404` |
| `page_size` | `?page_size=10` | размер страницы, по умолчанию 50, максимум 100 |

Допустимые поля `ordering`: брони `check_in`, `check_out`, `status`, `created_at`, `id` (по умолчанию `-check_in`); номера `number`, `floor`, `rate_per_night`, `capacity`, `id`; гости `last_name`, `first_name`, `created_at`, `id`. Ответ списка: `{"count": N, "next": url|null, "previous": url|null, "results": [...]}`. Пустой результат фильтра это `200` с пустым `results`.

## Обзор эндпоинтов

| Ресурс | Метод и URL | Описание |
|---|---|---|
| Health | `GET /health/` | бэкенд жив, БД отвечает |
| Dashboard | `GET /api/dashboard/` | сводка на сегодня (токен) |
| Auth | `POST /api/auth/signup/`, `login/`, `refresh/`, `logout/` | регистрация, вход, обновление токена, выход |
| | `GET`, `PATCH /api/auth/me/` | текущий пользователь, смена username |
| | `POST /api/auth/change-password/` | смена пароля |
| Amenities | `GET /api/amenities/` | список удобств (публично) |
| | `POST`, `PUT`, `PATCH`, `DELETE /api/amenities/{id}/` | управление удобствами (токен) |
| | `GET /api/amenities/{id}/rooms/` | номера с этим удобством (публично) |
| Passports | `GET`, `POST /api/passports/`, `GET`, `PUT`, `PATCH`, `DELETE /api/passports/{id}/` | документ гостя, связь 1-1 с Guest (токен) |
| Guests | `GET /api/guests/` | список гостей (`?last_name=`, `?search=`, `?ordering=`) |
| | `POST /api/guests/` | создать гостя |
| | `GET /api/guests/{id}/` | гость по ID |
| | `PUT /api/guests/{id}/` | полное обновление |
| | `PATCH /api/guests/{id}/` | частичное обновление |
| | `DELETE /api/guests/{id}/` | удалить (409, если есть бронирования) |
| | `GET /api/guests/{id}/reservations/` | бронирования гостя (фильтр `?status=`) |
| Rooms | `GET /api/rooms/` | список номеров (`?status=`, `?room_type=`, `?search=`, `?ordering=`) |
| | `POST /api/rooms/` | создать номер |
| | `GET /api/rooms/{id}/` | номер по ID |
| | `PUT /api/rooms/{id}/` | полное обновление |
| | `PATCH /api/rooms/{id}/` | частичное обновление (например, статус уборки) |
| | `DELETE /api/rooms/{id}/` | удалить (409, если есть бронирования) |
| | `GET /api/rooms/{id}/reservations/` | бронирования номера (фильтр `?status=`) |
| Reservations | `GET /api/reservations/` | список (`?status=`, `?guest=`, `?room=`, `?search=`, `?ordering=`, `?page_size=`) |
| | `POST /api/reservations/` | создать бронирование |
| | `GET /api/reservations/{id}/` | бронирование по ID |
| | `PUT /api/reservations/{id}/` | полное обновление (только статус `booked`) |
| | `PATCH /api/reservations/{id}/` | частичное обновление (только статус `booked`) |
| | `DELETE /api/reservations/{id}/` | удалить вместе со строками счёта |
| | `POST /api/reservations/{id}/check-in/` | заезд |
| | `POST /api/reservations/{id}/check-out/` | выезд |
| | `POST /api/reservations/{id}/cancel/` | отмена |
| | `GET /api/reservations/{id}/folio/` | счёт гостя |
| | `GET /api/reservations/{id}/charges/` | строки счёта бронирования (фильтр `?kind=`) |
| | `POST /api/reservations/{id}/charges/` | добавить строку счёта к этому бронированию |
| Charges | `GET /api/charges/` | список строк счёта (фильтры `?reservation=`, `?kind=`) |
| | `POST /api/charges/` | добавить начисление или оплату |
| | `GET /api/charges/{id}/` | строка по ID |
| | `PUT /api/charges/{id}/` | полное обновление |
| | `PATCH /api/charges/{id}/` | частичное обновление |
| | `DELETE /api/charges/{id}/` | удалить строку (400, если счёт закрыт) |

---

## Health

`GET /health/` → `200`

```json
{"status": "ok", "guests": 1, "rooms": 6, "reservations": 1}
```

## Guests

Поля: `first_name`, `last_name`, `email` (обязательные, email уникален), `phone`, `nationality` (необязательные), `id` и `created_at` (только чтение).

`POST /api/guests/`

```json
{
  "first_name": "Aida",
  "last_name": "Nurlanova",
  "email": "aida@example.com",
  "phone": "+77001234567",
  "nationality": "Kazakhstan"
}
```

→ `201`

```json
{
  "id": 1,
  "first_name": "Aida",
  "last_name": "Nurlanova",
  "email": "aida@example.com",
  "phone": "+77001234567",
  "nationality": "Kazakhstan",
  "created_at": "2026-10-30T15:10:05.087432+05:00"
}
```

Ошибки: `400`, если нет обязательных полей или email повторяется или некорректен:
`{"last_name": ["This field is required."], "email": ["This field is required."]}`.
`GET /api/guests/999999/` → `404 {"detail": "No Guest matches the given query."}`.
`DELETE` гостя с бронированиями → `409 {"detail": "Cannot delete: there are reservations linked to this object."}`.

## Rooms

Поля: `number` (обязательное, уникальное), `floor`, `rate_per_night` (обязательные), `room_type` (`single`, `double`, `twin`, `suite`; по умолчанию `double`), `capacity` (по умолчанию 2), `status` (`clean`, `dirty`, `out_of_order`; по умолчанию `clean`).

В базе при первом запуске создаются 6 номеров (101, 102, 201, 202, 301, 1001).

`POST /api/rooms/`

```json
{"number": "901", "floor": 9, "room_type": "double", "capacity": 2, "rate_per_night": "30000.00"}
```

→ `201`

```json
{"id": 7, "number": "901", "floor": 9, "room_type": "double", "capacity": 2, "rate_per_night": "30000.00", "status": "clean"}
```

`PATCH /api/rooms/7/` с телом `{"status": "dirty"}` меняет статус уборки.

## Reservations

Поля для записи: `guest` (ID гостя), `room` (ID номера), `check_in`, `check_out` (даты `YYYY-MM-DD`), `adults` (по умолчанию 1).
Только чтение: `id`, `guest_name`, `room_number`, `nights`, `status`, `created_at`.

Статусы: `booked` → `checked_in` → `checked_out`; из `booked` можно перейти в `cancelled`. Статус нельзя задать напрямую, он меняется действиями ниже.

Правила при создании и редактировании:
- `check_out` должен быть позже `check_in`;
- `adults` не больше вместимости номера;
- номер не должен быть `out_of_order`;
- в этом номере не должно быть другого бронирования со статусом `booked` или `checked_in`, пересекающегося по датам. Выезд в день заезда следующего гостя допустим;
- редактировать (`PUT`, `PATCH`) можно только бронирование со статусом `booked`.

`POST /api/reservations/`

```json
{"guest": 1, "room": 2, "check_in": "2026-12-10", "check_out": "2026-12-12", "adults": 2}
```

→ `201`

```json
{
  "id": 1,
  "guest": 1,
  "guest_name": "Aida Nurlanova",
  "room": 2,
  "room_number": "102",
  "check_in": "2026-12-10",
  "check_out": "2026-12-12",
  "nights": 2,
  "adults": 2,
  "status": "booked",
  "created_at": "2026-10-30T15:10:22.073502+05:00"
}
```

Пересечение дат → `400`: `{"detail": ["Room 102 is already reserved from 2026-12-10 to 2026-12-12."]}`
Превышена вместимость → `400`: `{"adults": ["Room 102 has capacity 2, got 5 adults."]}`

### Check-in: `POST /api/reservations/{id}/check-in/`

Тело не нужно. Условия: статус `booked`, номер в статусе `clean`. Результат: статус `checked_in`, на счёт гостя автоматически добавляется начисление за проживание (`ночи × rate_per_night`). Ответ `200` с бронированием (`"status": "checked_in"`).
Иначе `400 {"detail": "Cannot check in: ..."}`.

### Check-out: `POST /api/reservations/{id}/check-out/`

Условия: статус `checked_in`, баланс счёта равен 0. Результат: статус `checked_out`, номер получает статус `dirty`. Ответ `200`.
С неоплаченным счётом: `400 {"detail": "Cannot check out: folio balance is 66500.00, it must be 0."}`.

### Cancel: `POST /api/reservations/{id}/cancel/`

Только из статуса `booked`. Ответ `200` (`"status": "cancelled"`), номер освобождается на эти даты.

### Folio: `GET /api/reservations/{id}/folio/` → `200`

```json
{
  "reservation": 1,
  "guest_name": "Aida Nurlanova",
  "room_number": "102",
  "status": "checked_in",
  "total_charges": "66500.00",
  "total_payments": "0.00",
  "balance": "66500.00",
  "lines": [
    {"id": 1, "reservation": 1, "kind": "charge", "description": "Room charge: 2 night(s) x 32000.00", "amount": "64000.00", "posted_at": "2026-10-30T15:10:22.139843+05:00"},
    {"id": 2, "reservation": 1, "kind": "charge", "description": "Minibar", "amount": "2500.00", "posted_at": "2026-10-30T15:10:22.170532+05:00"}
  ]
}
```

`balance = total_charges - total_payments`.

## Charges

Строка счёта гостя. Поля: `reservation` (ID), `kind` (`charge` начисление или `payment` оплата; по умолчанию `charge`), `description`, `amount` (больше 0). `posted_at` задаётся автоматически.
Нельзя добавлять, менять и удалять строки, если бронирование `cancelled` или `checked_out` (счёт закрыт): `400 {"detail": "Folio is closed: ..."}`.

`POST /api/charges/`

```json
{"reservation": 1, "kind": "charge", "description": "Minibar", "amount": "2500.00"}
```

→ `201`

```json
{
  "id": 2,
  "reservation": 1,
  "kind": "charge",
  "description": "Minibar",
  "amount": "2500.00",
  "posted_at": "2026-10-30T15:10:22.170532+05:00"
}
```

Оплата: тот же запрос с `"kind": "payment"`.

## Dashboard и поиск броней

`GET /api/dashboard/` (нужен токен) → сводка на сегодня для главной страницы:
`{"date": "2026-11-27", "arrivals": {"planned": 1, "done": 1}, "departures": {"planned": 0, "done": 0}, "in_house": 3, "occupancy_percent": 25}`.

`GET /api/reservations/?search=ivan 101&status=booked&page=2`: поиск по имени гостя или номеру комнаты (каждое слово должно встретиться), фильтр по статусу, пагинация по 50. Фронтенд вызывает его только по кнопке «Найти».

## Amenities и связь «номер - удобство» (многие ко многим)

`GET /api/amenities/` → `{"id", "name", "description", "rooms_count"}`. В номере поле `amenities` содержит список удобств, а записываются они через `amenity_ids`:

```json
PATCH /api/rooms/3/
{"amenity_ids": [1, 2, 5]}
```

Пустой список `[]` снимает все удобства.

## Passports (связь «гость - документ», один к одному)

`POST /api/passports/`: `{"guest": 1, "number": "n1234567", "country": "KZ", "issued_on": "2022-01-10", "expires_on": "2032-01-10"}`. Номер приводится к верхнему регистру. У гостя не может быть двух документов (`400`), `expires_on` должен быть позже `issued_on`. В `GET /api/guests/{id}/` документ приходит вложенным полем `passport` (или `null`).

## Связанные данные (вложенные эндпоинты)

Все списки постраничные, как и остальные (`count`, `next`, `previous`, `results`). Неизвестный ID: `404`.

### `GET /api/guests/{id}/reservations/`

Все бронирования одного гостя. Необязательный параметр `?status=` (`booked`, `checked_in`, `checked_out`, `cancelled`).
→ `200`, элементы в том же формате, что у `GET /api/reservations/`.

```json
{"count": 1, "next": null, "previous": null, "results": [
  {"id": 1, "guest": 1, "guest_name": "Aida Nur", "room": 3, "room_number": "103",
   "check_in": "2026-12-10", "check_out": "2026-12-12", "nights": 2, "adults": 1,
   "status": "booked", "created_at": "2026-11-13T16:50:00+05:00"}
]}
```

### `GET /api/rooms/{id}/reservations/`

Все бронирования одного номера, формат и параметр `?status=` как выше.

### `GET /api/reservations/{id}/charges/`

Строки счёта этого бронирования (начисления и оплаты). Необязательный параметр `?kind=charge` или `?kind=payment`. → `200`.

### `POST /api/reservations/{id}/charges/`

Добавляет строку счёта к бронированию из URL. Поле `reservation` в теле не нужно (если передано, игнорируется).

```json
{"kind": "charge", "description": "Spa", "amount": "5000.00"}
```

→ `201` созданная строка (формат как у `POST /api/charges/`).
Ошибки `400`: `amount` не больше 0, пустое `description`, счёт закрыт (бронирование `cancelled` или `checked_out`).

## Типичный сценарий

1. `POST /api/guests/` создать гостя.
2. `GET /api/rooms/` выбрать номер.
3. `POST /api/reservations/` забронировать.
4. `POST /api/reservations/{id}/check-in/` заселить (на счёт попадает проживание).
5. `POST /api/charges/` добавить услуги и оплату на всю сумму (`kind: payment`).
6. `GET /api/reservations/{id}/folio/` убедиться, что `balance` равен `0.00`.
7. `POST /api/reservations/{id}/check-out/` выселить (номер станет `dirty`).
