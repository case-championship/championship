// Пути относительно vas/src. Всё приложение React собирается одним модулем.
// Порядок задан явно: общие компоненты, функции разделов, затем точка входа.
// Фрагменты внутри одной секции соединяются без вставок, секции — через перенос строки.
export const jsxSections = [
  [
    'shared/runtime.jsx',
    'shared/components.jsx',
    'features/booking/activation-draft.mjs',
    'features/auth/entry-forms.jsx',
    'shared/lists-and-details.jsx',
  ],
  ['features/ratings/rating-form-and-badge.jsx'],
  ['features/portfolio/master-portfolio.jsx'],
  ['shared/delete-confirmation.jsx'],
  ['features/booking/return-and-overtime.jsx'],
  ['features/booking/individual-and-history.jsx'],
  ['features/booking/family-booking.jsx'],
  ['features/team/master-schedule.jsx'],
  ['features/ratings/moderation.jsx'],
  ['features/team/management-console.jsx'],
  ['features/team/master-workspace.jsx'],
  ['features/team/host-workspace.jsx'],
  ['app/booking-app.jsx'],
]

// Порядок CSS сохраняет исходный каскад. Между фрагментами ничего не вставляется.
// Правила архивного каталога оставлены, чтобы не менять оформление действующих страниц.
export const styleSources = [
  'styles/layout-and-booking.css',
  'styles/responsive-layout.css',
  'styles/salon/showcase.css',
  'styles/ratings/visit-ratings.css',
  'styles/team/admin-access.css',
  'styles/team/master-workspace.css',
  'styles/team/access-and-row-actions.css',
  'styles/team/archive-confirmation.css',
  'styles/team/weekly-shifts.css',
  'styles/team/host-workspace.css',
  'styles/salon/directory-legacy.css',
  'styles/salon/registration-link.css',
  'styles/ratings/moderation.css',
  'styles/registration-consent.css',
  'styles/booking/family-layout.css',
  'styles/booking/family-select.css',
  'styles/booking/master-sort.css',
  'styles/team/master-portfolio.css',
  'styles/auth/email-verification.css',
  'styles/booking/return-and-overtime.css',
]
