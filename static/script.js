const form = document.getElementById('authForm');
const title = document.getElementById('title');
const switchEl = document.querySelector('.switch');
const switchBtns = document.querySelectorAll('.switch-btn');
const submitBtn = document.getElementById('submitBtn');
const message = document.getElementById('formMessage');
const registerOnly = document.querySelectorAll('.register-only');
const loginOnly = document.querySelectorAll('.login-only');

const fields = {
  login: { input: document.getElementById('login'), error: document.getElementById('loginError') },
  fullname: { input: document.getElementById('fullname'), error: document.getElementById('fullnameError') },
  email: { input: document.getElementById('email'), error: document.getElementById('emailError') },
  phone: { input: document.getElementById('phone'), error: document.getElementById('phoneError') },
  password: { input: document.getElementById('password'), error: document.getElementById('passwordError') },
  passwordConfirm: { input: document.getElementById('passwordConfirm'), error: document.getElementById('passwordConfirmError') },
};

// Разрешённые почтовые домены для регистрации
const ALLOWED_EMAIL_DOMAINS = [
  'gmail.com', 'mail.ru', 'yandex.ru', 'yandex.com', 'ya.ru',
  'outlook.com', 'hotmail.com', 'live.com', 'icloud.com',
  'yahoo.com', 'bk.ru', 'inbox.ru', 'list.ru',
];

// ---------- Маска телефона: +7 (___) ___-__-__ ----------

const PHONE_PREFIX = '+7 (';

function formatPhone(digits) {
  // digits — только цифры без кода страны, максимум 10
  let result = PHONE_PREFIX;
  const d = digits.slice(0, 10);
  if (d.length === 0) return '';
  result += d.slice(0, 3);
  if (d.length >= 3) result += ') ';
  if (d.length > 3) result += d.slice(3, 6);
  if (d.length > 6) result += '-' + d.slice(6, 8);
  if (d.length > 8) result += '-' + d.slice(8, 10);
  return result;
}

// Извлекаем 10 цифр номера, игнорируя код страны и всё лишнее
function extractPhoneDigits(value) {
  let digits = value.replace(/\D/g, '');
  // Если пользователь ввёл код страны 7 или 8 в начале, отбрасываем его
  if (digits.startsWith('7') || digits.startsWith('8')) digits = digits.slice(1);
  return digits.slice(0, 10);
}

function applyPhoneMask(input) {
  const digits = extractPhoneDigits(input.value);
  input.value = formatPhone(digits);
}

const phoneInput = fields.phone.input;

// Устанавливаем префикс сразу при фокусе, если поле пустое
phoneInput.addEventListener('focus', () => {
  if (!phoneInput.value) phoneInput.value = PHONE_PREFIX;
  // Курсор ставим в конец
  requestAnimationFrame(() => {
    phoneInput.setSelectionRange(phoneInput.value.length, phoneInput.value.length);
  });
});

// Не даём удалить префикс +7 (
phoneInput.addEventListener('keydown', (e) => {
  const prefixLen = PHONE_PREFIX.length;
  const pos = phoneInput.selectionStart;
  const selEnd = phoneInput.selectionEnd;

  if (e.key === 'Backspace' && pos <= prefixLen && selEnd <= prefixLen) {
    e.preventDefault();
    return;
  }
  if (e.key === 'Delete' && pos < prefixLen) {
    e.preventDefault();
    return;
  }
  // Блокируем ввод букв и знаков, кроме служебных клавиш
  const service = ['Backspace', 'Delete', 'ArrowLeft', 'ArrowRight', 'Tab', 'Home', 'End'];
  if (service.includes(e.key) || e.ctrlKey || e.metaKey) return;
  if (!/^\d$/.test(e.key)) e.preventDefault();
});

phoneInput.addEventListener('input', () => {
  applyPhoneMask(phoneInput);
});

phoneInput.addEventListener('paste', (e) => {
  e.preventDefault();
  const text = (e.clipboardData || window.clipboardData).getData('text');
  const digits = extractPhoneDigits(text);
  phoneInput.value = formatPhone(digits);
});

// Пустое поле без цифр возвращаем к пустому значению при уходе с фокуса
phoneInput.addEventListener('blur', () => {
  if (phoneInput.value === PHONE_PREFIX) phoneInput.value = '';
});

let mode = 'login';

function setMode(newMode) {
  mode = newMode;
  const isRegister = mode === 'register';

  switchEl.classList.toggle('is-register', isRegister);
  switchBtns.forEach((btn) => {
    const active = btn.dataset.mode === mode;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', active);
  });

  registerOnly.forEach((el) => (el.hidden = !isRegister));
  loginOnly.forEach((el) => (el.hidden = isRegister));

  title.textContent = isRegister ? 'Регистрация' : 'Вход';
  submitBtn.textContent = isRegister ? 'Зарегистрироваться' : 'Войти';
  fields.password.input.autocomplete = isRegister ? 'new-password' : 'current-password';
  document.getElementById('forgotLink').hidden = isRegister;

  clearErrors();
  message.textContent = '';
  message.classList.remove('success');
  form.reset();
}

switchBtns.forEach((btn) => {
  btn.addEventListener('click', () => setMode(btn.dataset.mode));
});

document.querySelectorAll('.toggle-pass').forEach((btn) => {
  btn.addEventListener('click', () => {
    const input = document.getElementById(btn.dataset.target);
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    btn.setAttribute('aria-label', show ? 'Скрыть пароль' : 'Показать пароль');
    btn.style.color = show ? 'var(--text)' : '';
  });
});

function setError(key, text) {
  const { input, error } = fields[key];
  error.textContent = text;
  input.classList.toggle('invalid', Boolean(text));
}

function clearErrors() {
  Object.keys(fields).forEach((key) => setError(key, ''));
}

// ---------- Валидаторы ----------

// ФИО: минимум 3 отдельных слова, только буквы, дефис и апостроф внутри слова
function validateFullname(value) {
  const words = value.trim().split(/\s+/).filter(Boolean);
  if (words.length < 3) return 'Укажите фамилию, имя и отчество';
  const wordRe = /^[A-Za-zА-Яа-яЁё]+(?:[-'][A-Za-zА-Яа-яЁё]+)*$/;
  if (!words.every((w) => wordRe.test(w))) return 'Только буквы, без цифр и знаков';
  return '';
}

// Почта: логин@домен.зона, домен из разрешённого списка
function validateEmail(value) {
  const email = value.trim().toLowerCase();
  if (!email) return 'Введите почту';
  if (email.indexOf('@') === -1) return 'В почте должен быть знак @';
  if (email.split('@').length !== 2) return 'Знак @ должен быть один';
  const re = /^[a-z0-9]+(?:[._-][a-z0-9]+)*@[a-z0-9-]+\.[a-z]{2,}$/;
  if (!re.test(email)) return 'Некорректный формат почты';
  const domain = email.split('@')[1];
  if (!ALLOWED_EMAIL_DOMAINS.includes(domain)) {
    return 'Используйте почту gmail, mail.ru, yandex и т. п.';
  }
  return '';
}

// Телефон: необязательный + в начале, затем 10–15 цифр, без минусов и букв
function validatePhone(value) {
  const raw = value.trim();
  if (!raw) return 'Введите номер телефона';
  if (raw.includes('-') && raw.replace(/[^-]/g, '').length > 0) {
    // Дефисы допустимы как разделители, но не как знак минус
    if (/^-|[^\d\s()+-]/.test(raw)) return 'Недопустимые символы';
  }
  if (raw.startsWith('-')) return 'Номер не может начинаться с минуса';
  if ((raw.match(/\+/g) || []).length > 1 || (raw.includes('+') && !raw.startsWith('+'))) {
    return 'Знак + допускается только в начале';
  }
  if (/[^\d\s()+\-]/.test(raw)) return 'Допустимы только цифры и +';
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 10) return 'Слишком короткий номер';
  if (digits.length > 15) return 'Слишком длинный номер';
  return '';
}

// Пароль
function validatePassword(value) {
  if (!value) return 'Введите пароль';
  if (value.length < 6) return 'Минимум 6 символов';
  return '';
}

// Общая проверка формы
function validate() {
  clearErrors();
  let valid = true;
  const check = (key, errText) => {
    if (errText) {
      setError(key, errText);
      valid = false;
    }
  };

  if (mode === 'login') {
    if (!fields.login.input.value.trim()) check('login', 'Введите имя пользователя или email');
  }

  if (mode === 'register') {
    check('fullname', validateFullname(fields.fullname.input.value));
    check('email', validateEmail(fields.email.input.value));
    check('phone', validatePhone(fields.phone.input.value));
  }

  const password = fields.password.input.value;
  check('password', validatePassword(password));

  if (mode === 'register' && !fields.passwordConfirm.input.value) {
    check('passwordConfirm', 'Повторите пароль');
  } else if (mode === 'register' && fields.passwordConfirm.input.value !== password) {
    check('passwordConfirm', 'Пароли не совпадают');
  }

  return valid;
}

// ---------- Имитация сервера ----------

function fakeLogin(login, password) {
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      if (login === 'demo' && password === '123456') resolve({ name: login });
      else reject(new Error('Неверное имя пользователя или пароль'));
    }, 900);
  });
}

function fakeRegister(data) {
  return new Promise((resolve) => {
    setTimeout(() => resolve({ name: data.fullname.split(/\s+/)[1] || data.fullname }), 900);
  });
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  message.textContent = '';
  message.classList.remove('success');

  if (!validate()) return;

  submitBtn.disabled = true;
  const idleText = mode === 'register' ? 'Зарегистрироваться' : 'Войти';
  submitBtn.textContent = mode === 'register' ? 'Регистрация...' : 'Вход...';

  try {
    if (mode === 'login') {
      const user = await fakeLogin(fields.login.input.value.trim(), fields.password.input.value);
      message.textContent = `Добро пожаловать, ${user.name}!`;
    } else {
      const user = await fakeRegister({
        fullname: fields.fullname.input.value.trim(),
        email: fields.email.input.value.trim(),
        phone: fields.phone.input.value.trim(),
        password: fields.password.input.value,
      });
      message.textContent = `Аккаунт создан, ${user.name}!`;
    }
    message.classList.add('success');
    form.reset();
  } catch (err) {
    message.textContent = err.message;
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = idleText;
  }
});

Object.values(fields).forEach(({ input }) => {
  input.addEventListener('input', () => {
    input.classList.remove('invalid');
    message.textContent = '';
  });
});

setMode('login');