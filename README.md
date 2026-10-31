# Diary REST API

REST API личного дневника на Node.js, Express и Sequelize. Данные хранятся в локальном PostgreSQL.

## Переменные окружения

Создайте `.env` на основе `.env.example`:

```env
PORT=3000
DATABASE_URL=postgresql://postgres:password@localhost:5432/diary
JWT_SECRET=длинная_случайная_строка
DEMO_USER_PASSWORD=пароль_локального_демо-пользователя
CLIENT_ORIGIN=http://localhost:5173,http://127.0.0.1:5173
```

`.env` не коммитится. `DATABASE_URL` должен указывать на локальную базу PostgreSQL; создайте базу `diary` перед запуском миграций. `JWT_SECRET` используйте длинный и случайный. Пароль демо-пользователя задаётся только в `.env`, сид сохраняет в базе исключительно bcrypt-хеш. `CLIENT_ORIGIN` задаёт разрешённые origins для CORS через запятую; по умолчанию разрешены `http://localhost:5173` и `http://127.0.0.1:5173`.

## Первый запуск

Требуется Node.js 18 или новее.

```bash
npm install
npm run db:migrate
npm run db:seed
npm run dev
```

Для обычного запуска используйте `npm start`. Сбросить схему и повторно загрузить сиды можно командой `npm run db:reset`.

Проверить клиент из корня проекта можно командами `npm run lint` и `npm run build`. Для них предварительно установите клиентские зависимости: `npm install --prefix client`.
После получения обновлений схемы базы данных примените новые миграции командой `npm run db:migrate`.

Демо-записи принадлежат аккаунту `demo@diary.local`; пароль задаётся в `.env` через `DEMO_USER_PASSWORD`.

## Аутентификация

Зарегистрируйте аккаунт запросом `POST /auth/register` с JSON `{ "email": "you@example.com", "password": "your-password" }`, затем выполните `POST /auth/login` с теми же данными. Успешный вход возвращает `{ "token": "..." }`. Токен действует один час.

Передавайте его в заголовке `Authorization` в защищённых запросах: `Authorization: Bearer <token>`. Маршруты `/entries` и `GET /profile` требуют токен; записи доступны только их владельцу. Маршрут `/tags` остаётся публичным. После пяти неверных паролей вход блокируется на пять минут. Регистрация и вход доступны без токена.

Сид создаёт пользователя `demo@diary.local`; его пароль берётся из `DEMO_USER_PASSWORD` в `.env` и в базе хранится только в виде хеша.

## API

```bash
# Профиль с JWT
curl http://localhost:3000/profile -H "Authorization: Bearer <token>"

# Записи текущего пользователя с JWT
curl http://localhost:3000/entries -H "Authorization: Bearer <token>"

# Новая запись с фото и тегами (PowerShell использует обратные кавычки при переносе строки)
curl -X POST http://localhost:3000/entries -H "Authorization: Bearer <token>" -H "Content-Type: application/json" -d "{\"title\":\"Поездка\",\"content\":\"Посетил новый город\",\"date\":\"2026-09-18\",\"photos\":[\"/photos/city.jpg\"],\"tags\":[\"путешествия\",\"личное\"],\"isPrivate\":true}"

# Все теги
curl http://localhost:3000/tags

# Удаление своей записи: ответ 200 и { "message": "Entry deleted successfully" }
curl -X DELETE http://localhost:3000/entries/1 -H "Authorization: Bearer <token>"
```

Записи возвращаются вместе с `photos` и `tags`. Ошибки имеют формат `{ "error": "сообщение" }`.

`GET /entries` принимает `search`, `tag`, `mood`, `isPrivate`, `sort`, `date`, `limit` и `offset`; общий размер результата возвращается в заголовке `X-Total-Count`. Также доступны `GET /entries/stats` и `GET /entries/random?exclude=<id>`. Маршруты статистики и случайной записи требуют JWT.

Фотографии загружаются авторизованным запросом `POST /uploads` с `multipart/form-data`, поле `photos` (до 10 файлов, JPEG/PNG/WebP/GIF, до 5 МБ каждый). Ответ содержит массив URL. Файлы раздаются по `/uploads/<имя>`; неиспользуемые загруженные файлы удаляются при удалении записи или замене её фото.

## Что где лежит

| Артефакт | Путь |
| --- | --- |
| Точка входа и обработчики 404/500 | `server.js` |
| Конфигурация Sequelize и `DATABASE_URL` | `config/config.js` |
| Инициализация Sequelize и связи моделей | `models/index.js` |
| Модель записи | `models/entry.model.js` |
| Модель фото | `models/photo.model.js` |
| Модель тега | `models/tag.model.js` |
| CRUD записей и синхронизация фото/тегов | `controllers/entries.controller.js` |
| Список тегов | `controllers/tags.controller.js` |
| Маршруты записей | `routes/entries.routes.js` |
| Маршрут `GET /tags` | `routes/tags.routes.js` |
| Миграции таблиц и поля `location` | `migrations/` |
| Начальные данные | `seeders/` |
