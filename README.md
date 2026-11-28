# Hotel PMS: полнофункциональное приложение с аутентификацией

Учебный проект для отеля, по мотивам системы Opera: гости, документы, номера, удобства, бронирования и счёт гостя (folio).
Стек: Django REST Framework + JWT (simplejwt), PostgreSQL, React (Vite), nginx, Docker Compose. Три отдельных сервиса: `frontend`, `backend`, `db`.

## Архитектура

```
 Браузер ── http://localhost:3000 ──▶ ┌────────────┐
                                      │ frontend   │  nginx: раздаёт React-сборку,
                                      │ nginx+SPA  │  /api/ и /health/ проксирует на backend
                                      └─────┬──────┘
                                            │ сеть hotel-net, http://backend:8000
 Postman ── http://localhost:8000 ──▶ ┌─────▼──────┐   host=db:5432   ┌──────────────┐
                                      │ backend    │ ───────────────▶ │ db           │
                                      │ Django+DRF │                  │ PostgreSQL16 │
                                      │ gunicorn   │                  └──────┬───────┘
                                      └────────────┘                  volume pgdata
```

- `frontend`: многоэтапный Dockerfile (сборка на Node, раздача через nginx). Браузер обращается к одному адресу, поэтому CORS не нужен.
- `backend`: при старте применяет миграции (схема и стартовые данные) и запускает gunicorn.
- `db`: `postgres:16-alpine`, данные в named volume `pgdata`, наружу порт не открыт.
- Бэкенд стартует после healthcheck базы, фронтенд после бэкенда.

## Запуск

Нужен Docker Desktop.

```bash
cp .env.example .env      # впиши свои SECRET_KEY и POSTGRES_PASSWORD
docker compose up --build
```

После старта:
- приложение: http://localhost:3000
- API напрямую (для Postman): http://localhost:8000/api/
- проверка бэкенда: http://localhost:8000/health/

Остановка:

```bash
docker compose down       # контейнеры удалены, данные в томе pgdata остались
docker compose down -v    # удаляет и том, то есть все данные (нужно, если сменил пароль БД)
```

### Демо-доступ

При первом запуске создаются 10 тестовых пользователей (`aigerim`, `daniyar`, `madina`, `nurlan`, `saltanat`, `timur`, `zarina`, `arman`, `dinara`, `yerlan`) с паролем `Demo12345!` (только для учебной демонстрации). Можно также зарегистрироваться на странице Sign up.

### Переменные окружения (`.env`)

| Переменная | Назначение |
|---|---|
| `SECRET_KEY` | секретный ключ Django (он же подписывает JWT) |
| `DEBUG` | `1` включает режим отладки, по умолчанию `0` |
| `ALLOWED_HOSTS` | разрешённые хосты, по умолчанию `*` |
| `TIME_ZONE` | часовой пояс, по умолчанию `Asia/Almaty` |
| `APP_PORT` | порт бэкенда на компьютере (8000) |
| `FRONTEND_PORT` | порт фронтенда на компьютере (3000) |
| `JWT_ACCESS_MINUTES` | срок жизни access-токена, по умолчанию 30 |
| `JWT_REFRESH_DAYS` | срок жизни refresh-токена, по умолчанию 1 |
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` | параметры БД для контейнера `db` и бэкенда |

Файл `.env` не хранится в Git, шаблон лежит в `.env.example`.

## Модель данных и связи

| Связь | Тип | Реализация |
|---|---|---|
| Guest - Passport | один к одному | `Passport.guest = OneToOneField` |
| User - StaffProfile | один к одному | `StaffProfile.user = OneToOneField` |
| Guest - Reservation | один ко многим | `Reservation.guest = ForeignKey` |
| Room - Reservation | один ко многим | `Reservation.room = ForeignKey` |
| Reservation - Charge | один ко многим | `Charge.reservation = ForeignKey` |
| Room - Amenity | многие ко многим | `Room.amenities = ManyToManyField` |

Стартовые данные (миграция `0004_seed_demo_data`): 12 номеров, 10 удобств, 12 гостей, 12 документов, 12 броней, 12 строк счёта, 10 пользователей с профилями. В каждой таблице не меньше 10 записей.

Правила: брони в одном номере не пересекаются; заезд только в чистый номер и создаёт начисление за проживание; выезд только при нулевом балансе; гостя и номер с бронями удалить нельзя (409).

## Аутентификация и доступ

- Регистрация `POST /api/auth/signup/`, вход `POST /api/auth/login/`, обновление `POST /api/auth/refresh/`.
- Клиент отправляет `Authorization: Bearer <access>`. Access живёт 30 минут, refresh один день.
- Публичные GET: `/api/rooms/` и `/api/amenities/` (и их детали). Все POST, PUT, PATCH, DELETE и остальные ресурсы требуют токен (401 без него).
- Подробности и таблица прав: [`docs/API.md`](docs/API.md).

## Frontend

- Публичная страница `/`: сводка по номерам и каталог (для вошедших ещё заезды, выезды, гости в отеле и загрузка).
- Защищённые маршруты: `/profile` (данные пользователя, смена username и пароля) и `/reservations` (поиск по кнопке «Найти» с серверной пагинацией, полный CRUD броней, счёт гостя, заезд, выезд, отмена). Без входа они ведут на `/login`, после входа возвращают на нужную страницу.
- Токены хранятся в `localStorage`; при ответе 401 клиент один раз обновляет access по refresh и повторяет запрос, а если не вышло, разлогинивает и показывает сообщение о конце сессии.
- Состояния загрузки (скелетоны, спиннеры) и ошибок (баннер с кнопкой «Повторить», сообщения под полями формы, тосты).
- Интерфейс на русском и английском, светлая и тёмная темы.

Разработка без Docker (по желанию): `cd frontend && npm install && npm run dev`, адрес http://localhost:5173, запросы `/api` проксируются на `http://localhost:8000`.

## Postman

Коллекция: [`postman/Hotel_PMS.postman_collection.json`](postman/Hotel_PMS.postman_collection.json) (96 запросов).

Postman → Import → выбрать файл. Переменная `baseUrl` равна `http://localhost:8000`. Папка `0b. Authentication` регистрирует нового пользователя, входит и сохраняет `accessToken`; все остальные запросы автоматически отправляют `Authorization: Bearer {{accessToken}}`. Запускать лучше через Runner целиком: коллекцию можно прогонять повторно, она создаёт и удаляет свои данные. Папка `0c` проверяет, что публичные GET работают без токена, а защищённые запросы возвращают 401.

## Чек-лист ручной проверки

Строки разделены табуляцией (можно вставить в таблицу).

```
№	Кто	Запрос	Что отправить	Ожидаемый результат	OK
1	Гость	Открыть http://localhost:3000	Ничего	Каталог из 12 номеров с удобствами, без входа	OK
2	Гость	Открыть /profile	Ничего	Редирект на /login	OK
3	Гость	Регистрация	username, пароль 8+ символов, повтор пароля	Аккаунт создан, открыт /profile	OK
4	Гость	Регистрация с занятым username	Тот же username	Ошибка под полем username	OK
5	Гость	Вход с неверным паролем	aigerim / wrong	Сообщение о неверных данных	OK
6	Пользователь	Вход	aigerim / Demo12345!	Открыты брони, в меню есть Профиль	OK
7	Пользователь	Профиль: смена username	Новое имя	Тост об успехе, имя обновлено	OK
8	Пользователь	Профиль: смена пароля	Старый и новый пароль	Тост об успехе; вход со старым паролем невозможен	OK
9	Пользователь	Создать бронь	Гость, номер, даты	Бронь создана, статус Ожидается	OK
10	Пользователь	Добавить строку счёта	Начисление 2500	Баланс вырос	OK
11	Пользователь	Заселить, затем выселить	Кнопки на странице брони	Статусы В отеле, затем Выехал; счёт закрыт	OK
12	Пользователь	Удалить бронь	Подтверждение	Бронь исчезла из списка	OK
13	Пользователь	Выйти	Кнопка Выйти	Токены удалены, /reservations ведёт на /login	OK
14	Postman	GET /api/guests/ без токена	Без Authorization	401	OK
15	Postman	GET /api/rooms/ без токена	Без Authorization	200 (публичный)	OK
16	Postman	POST /api/rooms/ без токена	Тело номера	401	OK
```

## Тесты бэкенда

```bash
SECRET_KEY=x DB_ENGINE=django.db.backends.sqlite3 POSTGRES_DB=test.sqlite3 python manage.py test
```

33 теста: CRUD, бизнес-правила, регистрация, вход, защита эндпоинтов, публичные GET, смена пароля и профиля, связи и количество записей.

## Структура репозитория

```
.
├── compose.yaml            # сервисы frontend, backend, db, сеть, том
├── Dockerfile              # образ бэкенда
├── .env.example            # шаблон переменных окружения
├── requirements.txt
├── manage.py
├── config/                 # настройки Django (JWT, права по умолчанию)
├── hotel/                  # модели, сериализаторы, представления, auth, тесты
│   └── migrations/         # схема БД и стартовые данные
├── frontend/               # React + Vite, Dockerfile, nginx.conf
│   └── src/                # pages/, api.js, auth.jsx, i18n.jsx, ui.jsx
├── docs/API.md             # документация API
└── postman/                # Postman Collection
```
