# Карта проекта

[← К запуску](../../README.md) · [Команды разработчика](../README.md)

## Две части, одна база

- **`vas-service/`** — наш сервис записи: интерфейс клиента и сотрудников, Express API, расписание, отзывы, почта, миграции PostgreSQL. С базой работает только сервер VAS’.
- **`client-demo/`** — отдельный пример сайта салона. Получает открытые сведения о филиале по HTTP и переводит клиента в VAS’ кнопкой «Записаться». Не подключается к PostgreSQL, не хранит пароли от БД и не импортирует исходники сервиса.

```text
VAS-BeautyVas/
├── START.cmd, ADD-ADMIN.cmd  запуск обоих приложений / добавление администратора
├── start-local.mjs           общий локальный запуск
├── vas-service/
│   ├── local.mjs            запуск сервиса на порту 4173
│   ├── src/                 исходный React-интерфейс и стили
│   ├── build.mjs            сборка интерфейса
│   ├── public/              собранные файлы и статические ресурсы сервиса
│   ├── server/              Express API, авторизация, запись, почта, PostgreSQL
│   ├── database/            исходная схема, миграции и проверка для DBeaver
│   ├── docker-compose.yml   необязательный контейнер PostgreSQL
│   ├── docs/                документация
│   ├── scripts/             установка БД и служебные команды
│   └── tests/               проверки интерфейса, HTTP API, расписания и БД
└── client-demo/
    ├── server/              сервер и шаблонизация демосайта
    └── public/              HTML, CSS, шрифты и фотографии салона
```

## Где менять

| Задача | Начните здесь |
|---|---|
| Изменить сайт салона на порту 4174 | [HTML](../../client-demo/public/index.html), [CSS](../../client-demo/public/style.css), [Express-приложение витрины](../../client-demo/server/app.mjs) и [шаблонизация](../../client-demo/server/view.mjs). |
| Изменить экран VAS' или переход между экранами | [app/booking-app.jsx](../src/app/booking-app.jsx); общие элементы — [shared/](../src/shared/). |
| Поменять данные в боковой панели записи | [Поля БД и формы управления](DATABASE.md#данные-боковой-панели-записи); сведения о филиале собирает [db/repository.mjs](../server/db/repository.mjs). |
| Индивидуальная запись и история визитов | [booking/individual-and-history.jsx](../src/features/booking/individual-and-history.jsx); свободные интервалы — [booking/schedule.mjs](../server/booking/schedule.mjs). |
| «Вместе», «С ребёнком», выпадающие списки услуг и мастеров | [booking/family-booking.jsx](../src/features/booking/family-booking.jsx), [стили списков](../src/styles/booking/family-select.css); подбор времени — [group-schedule.mjs](../server/booking/group-schedule.mjs), запись и отмена — [family.mjs](../server/booking/family.mjs). |
| Портфолио, редактор работ и просмотр отзывов | [features/portfolio/master-portfolio.jsx](../src/features/portfolio/master-portfolio.jsx), [стили](../src/styles/team/master-portfolio.css), [сервер](../server/http/portfolio.mjs), [миграция 08](../database/08_master_portfolio.sql). |
| Оценки и их модерация, кабинеты сотрудников | [features/ratings/](../src/features/ratings/) и [features/team/](../src/features/team/); правила доступа проверяет [серверный API](../server/http/api.mjs). |
| Электронная почта | [server/email/mailer.mjs](../server/email/mailer.mjs), [настройка SMTP](EMAIL.md), миграции 09–13. |
| Вход, регистрация и согласие | [Формы](../src/features/auth/entry-forms.jsx), [работа с паролями и сессиями](../server/auth/credentials.mjs), [серверная проверка](../server/http/api.mjs), [текст согласия](../public/consent.html). Перед обновлением текста прочитайте [памятку](../PERSONAL-DATA.md). |
| Цвета, отступы, адаптивность сервиса | [src/styles/](../src/styles/). Правьте исходники, а не сгенерированные `public/app.js` и `public/style.css`. После изменений — `npm run build` из `vas-service/`. Новый исходный файл включите в [манифест](../src/manifest.mjs). |
| Таблицы, обновления, диагностика | [database/](../database/) и [порядок применения SQL](DATABASE.md). Настройки подключения берутся из окружения или `vas-service/.env`. |
| Проверка изменений | [tests/](../tests/): расписание — `group-schedule.test.mjs`, групповой визит — `family-flow.test.mjs`, роли и оценки — `roles-consent-moderation.test.mjs`, компоненты React — `render.test.mjs`, основные сценарии — `beauty.test.mjs`. |

## Backend на Express.js

- [vas-service/local.mjs](../local.mjs) открывает подключение к PostgreSQL, запускает Express-приложение и почтовую очередь.
- [server/http/app.mjs](../server/http/app.mjs) создаёт приложение и Router, проверяет Host, принимает JSON, отдаёт статические файлы и возвращает ответы API.
- [server/http/protocol.mjs](../server/http/protocol.mjs) определяет правила HTTP-запросов, лимиты и безопасные сообщения об ошибках.
- [server/http/api.mjs](../server/http/api.mjs) выполняет действия по полю `action` через общий контроллер `dispatchAction`, не смешивая бизнес-логику с Express.
- [server/db/repository.mjs](../server/db/repository.mjs) загружает и сохраняет данные; правила записи — в `server/booking/`, авторизация — в `server/auth/`, почта — в `server/email/`.
- [start-local.mjs](../../start-local.mjs) запускает оба процесса; отдельное Express-приложение витрины находится в [client-demo/server/app.mjs](../../client-demo/server/app.mjs).


## Как проходит запись

1. Форма отправляет JSON-запрос на `POST /api`. Express-приложение принимает запрос, проверяет HTTP-ограничения и передаёт действие в [http/api.mjs](../server/http/api.mjs); поле `action` определяет операцию, например `groupSlots` или `groupBook`.
2. API передаёт действие в транзакцию [db/repository.mjs](../server/db/repository.mjs). Репозиторий загружает состояние из PostgreSQL. На нём сервер проверяет права пользователя, а [booking/](../server/booking/) рассчитывает время с учётом услуг, смен и уже занятых интервалов.
3. При поиске слотов возвращается список вариантов без создания записи. При подтверждении репозиторий сохраняет изменения в `public` и `vas_app` в одной транзакции `SERIALIZABLE`; ограничения PostgreSQL не допускают пересечения записей клиента и мастера. Затем API возвращает результат форме.

Для этой версии загрузка состояния на каждый запрос сделана намеренно. Для крупных каталогов потребуются выборочные запросы и постраничная выдача.

## Форматирование backend

Серверные модули VAS’, скрипты установки и local.mjs оформлены Prettier (2 пробела, одинарные кавычки, явные точки с запятой). Из `vas-service/` выполните `npm ci`, затем `npm run format:backend` для форматирования или `npm run format:check` для проверки. SQL-скрипты и frontend в этот процесс не входят.

Серверные проверки входных данных находятся в `server/http/validation.mjs`; [описание мер безопасности](SECURITY.md).
