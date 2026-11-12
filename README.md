# Diary REST API

REST API личного дневника на Node.js и Express с основным PostgreSQL API на Sequelize и параллельным MongoDB API на Mongoose.

## Запуск всего проекта в Docker

Требуются Docker Engine с поддержкой `docker compose` и свободные порты `80` и `3000`. Официальные образы Node.js, Nginx, PostgreSQL и MongoDB загружаются с зеркала `dockerhub.timeweb.cloud`. Compose запускает четыре сервиса в общей сети:

| Сервис | Назначение |
| --- | --- |
| `frontend` | Собирает React/Vite и раздаёт файлы через Nginx на порту 80. |
| `backend` | Запускает Express, Socket.IO и существующие миграции Sequelize. |
| `postgres` | Хранит реляционные данные в постоянном томе `postgres-data`. |
| `mongo` | Хранит документы MongoDB в постоянном томе `mongo-data`. |

Скопируйте пример конфигурации, если локального `.env` ещё нет, и замените демонстрационные значения секретов и паролей:

```powershell
Copy-Item .env.example .env
```

Для запуска:

```powershell
docker compose up --build
```

Миграции уже существующей схемы запускаются при старте backend; seeders автоматически не запускаются. Vite при сборке получает браузерный адрес API `http://localhost:3000` (не имя Compose-сервиса). Поэтому backend публикуется на порту 3000, а CORS разрешает `http://localhost` и `http://127.0.0.1`. Для другого адреса настройте `VITE_API_URL` и `CLIENT_ORIGIN` в `.env` и пересоберите frontend.

Полезные команды PowerShell:

```powershell
# Остановить контейнеры; тома и данные сохраняются
docker compose down

# Посмотреть логи всех сервисов или одного сервиса
docker compose logs -f
docker compose logs -f backend

# Посмотреть контейнеры проекта
docker compose ps

# ОСТОРОЖНО: удалить контейнеры и все постоянные тома с данными
docker compose down --volumes
```

Фотографии находятся в постоянном томе `uploads`. Команда `docker compose down` сохраняет все три тома; `docker compose down --volumes` безвозвратно удаляет данные PostgreSQL, MongoDB и загруженные фотографии.

Backend также отвечает на `http://localhost:3000/health`. PostgreSQL и MongoDB проверяются healthcheck перед запуском backend; frontend стартует после готовности backend.

## Переменные окружения

Создайте `.env` на основе `.env.example`:

```env
PORT=3000
POSTGRES_DB=diary
POSTGRES_USER=diary
POSTGRES_PASSWORD=change-me-local-only
DATABASE_URL=postgresql://diary:change-me-local-only@localhost:5432/diary
MONGO_URI=mongodb://mongo:27017/diary
JWT_SECRET=replace-with-a-long-random-value
DEMO_USER_PASSWORD=replace-with-a-local-demo-password
CLIENT_ORIGIN=http://localhost,http://127.0.0.1
VITE_API_URL=http://localhost:3000
```

| Переменная | Назначение |
| --- | --- |
| `PORT` | Порт Express-сервера (в Compose — `3000`). |
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` | Создание PostgreSQL базы и пользователя; Compose использует их и для `DATABASE_URL`, поэтому пароль должен состоять из URL-безопасных символов. |
| `DATABASE_URL` | URL PostgreSQL для запуска без Compose; Compose формирует внутренний URL с хостом `postgres`. |
| `MONGO_URI` | URI базы для Mongoose; в Compose должен указывать на сервис `mongo`. |
| `JWT_SECRET` | Секрет подписи JWT; замените демонстрационное значение. |
| `DEMO_USER_PASSWORD` | Пароль для ручного запуска демо-seeder; автоматически не используется. |
| `CLIENT_ORIGIN` | Список разрешённых CORS origins, разделённых запятыми. |
| `VITE_API_URL` | Адрес API, встраиваемый при сборке frontend; браузер использует `http://localhost:3000`. |

`.env` не коммитится. В Docker Compose PostgreSQL URL собирается из `POSTGRES_USER`, `POSTGRES_PASSWORD` и `POSTGRES_DB` с внутренним хостом `postgres`, независимо от значения `DATABASE_URL` в `.env`; используйте для `POSTGRES_PASSWORD` URL-безопасные символы. `MONGO_URI` по умолчанию указывает на `mongo`. Если в уже существующем `.env` URI ведёт во внешнюю MongoDB, замените его для Compose на `mongodb://mongo:27017/diary`. Для локального запуска Node.js вне Compose укажите в `DATABASE_URL` адрес PostgreSQL с хостом `localhost`, а в `MONGO_URI` — URI локальной MongoDB или MongoDB Atlas; специальные символы в пароле URI должны быть закодированы. Без `MONGO_URI` существующий PostgreSQL API продолжает работать, а MongoDB-маршруты отвечают `503`. Замените демонстрационный `JWT_SECRET` длинным случайным значением. Seed демо-пользователя не выполняется автоматически; если запускаете его вручную, задайте `DEMO_USER_PASSWORD`. `CLIENT_ORIGIN` задаёт разрешённые origins для CORS через запятую.

## Первый запуск

Для локального запуска backend требуется Node.js 18 или новее; сборка frontend на текущей версии Vite требует Node.js 20.19+ (или 22.12+).

```bash
npm install
npm run db:migrate -- --config config/config.js --env development
npm run db:seed -- --config config/config.js --env development
npm run dev
```

Для обычного запуска используйте `npm start`. Сбросить схему и повторно загрузить сиды можно командой `npm run db:reset`.

Проверить клиент из корня проекта можно командами `npm run lint` и `npm run build`. Для них предварительно установите клиентские зависимости: `npm install --prefix client`.
После получения обновлений схемы базы данных примените новые миграции командой `npm run db:migrate -- --config config/config.js --env development`.
Запустить автоматические проверки API и Mongoose-модели можно командой `npm test`.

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

## Лабораторная №7: синхронизация в реальном времени

Основной REST API остаётся источником данных: создание, изменение и удаление записей выполняются через `/entries`. После успешной операции сервер отправляет через Socket.IO событие только в комнату владельца записи и передаёт минимальный объект `{ "entryId": 123 }`. Другие вкладки перечитывают текущий отфильтрованный список и статистику через REST; приватное содержимое записи через Socket.IO не передаётся.

Socket.IO берёт JWT из `handshake.auth.token`, проверяет его тем же `JWT_SECRET` и самостоятельно определяет комнату `user:<id>`. Клиент показывает состояние подключения и число активных сессий; при переподключении список и статистика загружаются повторно. Для локального запуска разрешены origins `http://localhost:5173` и `http://127.0.0.1:5173`; для production задайте frontend origin в `CLIENT_ORIGIN`.

Установите зависимости в корне и в клиенте (если они ещё не установлены), выполните миграции и запустите процессы в двух терминалах:

```bash
npm install
npm install --prefix client
npm run db:migrate
npm run dev
npm run dev --prefix client
```

Войдите под одной учётной записью в двух окнах/вкладках браузера. Создайте, измените или удалите запись в одном окне: второе окно должно обновить список и статистику и показать уведомление. Индикатор соединения и число активных сессий отображаются над списком записей. Проверки Socket.IO выполняются командой `npm test`; проверки клиента — `npm run lint` и `npm run build`.

## Лабораторная №6: MongoDB

PostgreSQL API остаётся основным и не меняется. Параллельная реализация на Mongoose использует отдельную коллекцию `mongo_entries` и префикс `/mongo/entries`. При запуске, если задан `MONGO_URI`, сервер подключается к MongoDB; статус отображается в ответе `GET /`. Скопируйте `.env.example` в `.env`, добавьте URI Atlas или локальной MongoDB в `MONGO_URI` и перезапустите сервер. Для Atlas создайте Database User и разрешите IP-адрес приложения в Network Access; специальные символы в пароле URI должны быть URL-кодированы.

MongoDB API использует тот же JWT, что и PostgreSQL API; `userId` берётся из токена, поэтому пользователь видит только свои документы. Документ записи содержит вложенные массивы `tags`, `photos` и `comments` — им не нужны отдельные таблицы или коллекции. Удаление записи сразу удаляет вложенные элементы вместе с документом.

| Реляционная модель PostgreSQL | Документная модель MongoDB |
| --- | --- |
| Запись, фото и теги хранятся в таблицах `Entries`, `Photos`, `Tags`, связи — в `EntryTag`. | Запись хранится одним BSON-документом; её `tags`, `photos` и `comments` — вложенные массивы. |
| Для объединения данных применяются внешние ключи и `JOIN`. | Вложенные данные читаются вместе с документом без `JOIN`; для связанных записей можно использовать ссылки. |
| Структура и связи задаются схемой SQL и ограничениями БД. | Документы гибкие, а Mongoose-схема валидирует структуру приложения. |

| Метод | Маршрут | Описание |
| --- | --- | --- |
| `GET` | `/mongo/entries` | Список с `search`, `tag`, `mood`, `isPrivate`, `date`, `sort`, `limit`, `offset`; общий размер — `X-Total-Count` |
| `GET` | `/mongo/entries/:id` | Получить документ по MongoDB ObjectId |
| `POST` | `/mongo/entries` | Создать запись с вложенными тегами и фото |
| `PUT` | `/mongo/entries/:id` | Полное обновление (нужны `title` и `content`) |
| `PATCH` | `/mongo/entries/:id` | Частичное обновление |
| `DELETE` | `/mongo/entries/:id` | Удалить документ и вернуть удалённую запись |
| `POST` | `/mongo/entries/:id/comments` | Добавить вложенный комментарий |
| `PATCH` | `/mongo/entries/:id/comments/:commentId` | Изменить вложенный комментарий |

Все MongoDB-маршруты требуют заголовок `Authorization: Bearer <JWT>`. Пример тела `POST`:

```json
{
  "title": "Вечерняя прогулка",
  "content": "Нашла новый тихий маршрут.",
  "date": "2026-10-31",
  "mood": "calm",
  "isPrivate": true,
  "tags": ["прогулка", "личное"],
  "photos": [{ "url": "/uploads/walk.jpg", "caption": "Осенний парк" }]
}
```

Для проверки получите токен через `POST /auth/login`, затем вызовите `POST /mongo/entries` и остальные маршруты с тем же `Authorization`. В MongoDB Compass выберите базу из `MONGO_URI` и коллекцию `mongo_entries`, чтобы увидеть вложенные массивы. MongoDB-коллекция независима от SQL-таблицы `Entries`: миграции Sequelize её не создают. Без `MONGO_URI` PostgreSQL API продолжает работать, а MongoDB-маршруты отвечают `503`.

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
| Подключение MongoDB | `config/mongo.js` |
| Mongoose-модель со вложенными массивами | `models/mongo-entry.model.js` |
| CRUD и обновление вложенных комментариев | `controllers/mongo-entries.controller.js` |
| Маршруты параллельного MongoDB API | `routes/mongo-entries.routes.js` |
| Миграции таблиц и поля `location` | `migrations/` |
| Начальные данные | `seeders/` |
