# Карта проекта

[← К запуску](../README.md) · [Команды разработчика](../vas/README.md)

## Две части, одна база

`salon/` — сайт салона. Его кнопки отправляют посетителя в VAS'. В `vas/` находятся интерфейс записи, сервер и тесты. В `database/` лежат только SQL-скрипты: сам PostgreSQL работает отдельно.

```text
VAS-BeautyVas/
├── START.cmd, ADD-ADMIN.cmd   запуск на Windows, добавление администратора
├── start-local.mjs           связывает витрину (4174) и сервис записи (4173)
├── docker-compose.yml        необязательный контейнер PostgreSQL
├── salon/dist/               шаблон HTML, CSS, шрифты и изображения витрины
├── database/                 исходная схема, дополнения и проверка в DBeaver
├── vas/
│   ├── local.mjs             запуск Express-приложения VAS'
│   ├── src/                  редактируемый React-интерфейс и стили
│   │   ├── app/              переключение экранов
│   │   ├── shared/           общие элементы и функции интерфейса
│   │   ├── features/         auth, booking, portfolio, ratings, team
│   │   ├── styles/           базовые стили и оформление по разделам
│   │   └── manifest.mjs      порядок исходников при сборке
│   ├── build.mjs             собирает файлы по манифесту
│   ├── public/               собранный интерфейс и статические ресурсы сервиса
│   ├── server/               Express HTTP, auth, booking, email, db
│   ├── scripts/              запуск, установка БД и создание администратора
│   └── tests/                тесты интерфейса, HTTP API, расписания и БД
└── docs/                     структура, сценарии работы и инструкции по БД
```

## Где менять

| Задача | Начните здесь |
|---|---|
| Изменить сайт салона на порту 4174 | [HTML](../salon/dist/index.html), [CSS](../salon/dist/style.css), [Express-приложение витрины](../vas/server/http/salon-app.mjs) и [шаблонизация](../vas/server/http/salon-view.mjs). |
| Изменить экран VAS' или переход между экранами | [app/booking-app.jsx](../vas/src/app/booking-app.jsx); общие элементы — [shared/](../vas/src/shared/). |
| Поменять данные в боковой панели записи | [Поля БД и формы управления](DATABASE.md#данные-боковой-панели-записи); сведения о филиале собирает [db/repository.mjs](../vas/server/db/repository.mjs). |
| Индивидуальная запись и история визитов | [booking/individual-and-history.jsx](../vas/src/features/booking/individual-and-history.jsx); свободные интервалы — [booking/schedule.mjs](../vas/server/booking/schedule.mjs). |
| «Вместе», «С ребёнком», выпадающие списки услуг и мастеров | [booking/family-booking.jsx](../vas/src/features/booking/family-booking.jsx), [стили списков](../vas/src/styles/booking/family-select.css); подбор времени — [group-schedule.mjs](../vas/server/booking/group-schedule.mjs), запись и отмена — [family.mjs](../vas/server/booking/family.mjs). |
| Портфолио, редактор работ и просмотр отзывов | [features/portfolio/master-portfolio.jsx](../vas/src/features/portfolio/master-portfolio.jsx), [стили](../vas/src/styles/team/master-portfolio.css), [сервер](../vas/server/http/portfolio.mjs), [миграция 08](../database/08_master_portfolio.sql). |
| Оценки и их модерация, кабинеты сотрудников | [features/ratings/](../vas/src/features/ratings/) и [features/team/](../vas/src/features/team/); правила доступа проверяет [серверный API](../vas/server/http/api.mjs). |
| Электронная почта | [server/email/mailer.mjs](../vas/server/email/mailer.mjs), [настройка SMTP](EMAIL.md), миграции 09–10. |
| Вход, регистрация и согласие | [Формы](../vas/src/features/auth/entry-forms.jsx), [работа с паролями и сессиями](../vas/server/auth/credentials.mjs), [серверная проверка](../vas/server/http/api.mjs), [текст согласия](../vas/public/consent.html). Перед обновлением текста прочитайте [памятку](../PERSONAL-DATA.md). |
| Цвета, отступы, адаптивность сервиса | [src/styles/](../vas/src/styles/). Правьте исходники, а не сгенерированные `public/app.js` и `public/style.css`. После изменений — `npm run build` из `vas/`. Новый исходный файл включите в [манифест](../vas/src/manifest.mjs). |
| Таблицы, обновления, диагностика | [database/](../database/) и [порядок применения SQL](DATABASE.md). Настройки подключения берутся из окружения или `vas/.env`. |
| Проверка изменений | [tests/](../vas/tests/): расписание — `group-schedule.test.mjs`, групповой визит — `family-flow.test.mjs`, роли и оценки — `roles-consent-moderation.test.mjs`, компоненты React — `render.test.mjs`, основные сценарии — `beauty.test.mjs`. |

## Backend на Express.js

- [vas/local.mjs](../vas/local.mjs) открывает подключение к PostgreSQL, запускает Express-приложение и почтовую очередь.
- [server/http/app.mjs](../vas/server/http/app.mjs) создаёт приложение и Router, проверяет Host, принимает JSON, отдаёт статические файлы и возвращает ответы API.
- [server/http/protocol.mjs](../vas/server/http/protocol.mjs) определяет правила HTTP-запросов, лимиты и безопасные сообщения об ошибках.
- [server/http/api.mjs](../vas/server/http/api.mjs) выполняет действия по полю `action` через общий контроллер `dispatchAction`, не смешивая бизнес-логику с Express.
- [server/db/repository.mjs](../vas/server/db/repository.mjs) загружает и сохраняет данные; правила записи — в `server/booking/`, авторизация — в `server/auth/`, почта — в `server/email/`.
- [start-local.mjs](../start-local.mjs) запускает оба процесса; отдельное Express-приложение витрины находится в `server/http/salon-app.mjs`.


## Как проходит запись

1. Форма отправляет JSON-запрос на `POST /api`. Express-приложение принимает запрос, проверяет HTTP-ограничения и передаёт действие в [http/api.mjs](../vas/server/http/api.mjs); поле `action` определяет операцию, например `groupSlots` или `groupBook`.
2. API передаёт действие в транзакцию [db/repository.mjs](../vas/server/db/repository.mjs). Репозиторий загружает состояние из PostgreSQL. На нём сервер проверяет права пользователя, а [booking/](../vas/server/booking/) рассчитывает время с учётом услуг, смен и уже занятых интервалов.
3. При поиске слотов возвращается список вариантов без создания записи. При подтверждении репозиторий сохраняет изменения в `public` и `vas_app` в одной транзакции `SERIALIZABLE`; ограничения PostgreSQL не допускают пересечения записей клиента и мастера. Затем API возвращает результат форме.

Для этой версии загрузка состояния на каждый запрос сделана намеренно. Для крупных каталогов потребуются выборочные запросы и постраничная выдача.

## Форматирование backend

Серверные модули, скрипты установки и оба файла запуска оформлены Prettier (2 пробела, одинарные кавычки, явные точки с запятой). Из `vas/` выполните `npm ci`, затем `npm run format:backend` для форматирования или `npm run format:check` для проверки. SQL-скрипты и frontend в этот процесс не входят.
