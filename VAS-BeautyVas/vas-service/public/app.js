// 5e5be9b515d36db962abdea8a44a8b3a1fe02ab8069ea29a319293e48dacfe1b
import React, { ReactDOM } from '/vendor/react.mjs';
import { clock, prettyDate, cost, duration, sum, dayOf, addDays } from '/time.mjs';
const { useState, useEffect, useRef } = React;
import { readRoute, SalonPage, ReturnLink, applyChoice } from '/sites.mjs';
const route = readRoute(location), slug = route.slug;
const byId = (a, id) => a?.find(x => x.id === id);
const cx = (...args) => args.filter(Boolean).join(' ');
const unique = a => [...new Set(a)];
const fullName = { admin: 'Администратор', host: 'Хост', employee: 'Сотрудник', master: 'Мастер', client: 'Клиент' };
const categories = ['Волосы', 'Ногти', 'Брови и ресницы', 'Макияж', 'Спа и массаж'];
const intervals = m => m.start !== undefined ? clock(m.start) + ' – ' + clock(m.end) : clock(m.open) + ' – ' + clock(m.close);
async function request(action, values = {}) {
    const res = await fetch('/api', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ slug, ...values, action }) });
    const data = await res.json();
    if (!res.ok)
        throw Object.assign(new Error(data.error || 'Ошибка сервера'), { status: res.status });
    return data;
}
import { branchHours, branchPhoneHref, branchMedia } from '/branch-info.mjs';
const shapes = {
    plus: 'M12 5v14M5 12h14', check: 'm4.5 12 4.7 4.7L20 6', close: 'm5 5 14 14M5 19 19 5',
    search: 'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0ZM16 16l5 5',
    user: 'M16 7.3a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21c0-4.4 3.2-7 8-7s8 2.6 8 7',
    clock: 'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 0 1 19 0ZM12 6.5V12l3.5 2',
    phone: 'M6 3H4a1 1 0 0 0-1 1c0 9.4 7.6 17 17 17a1 1 0 0 0 1-1v-3l-5-2-2 2c-3-1.6-5.4-4-7-7l2-2-2-5Z',
    pin: 'M19.5 10c0 5.2-7.5 12-7.5 12S4.5 15.2 4.5 10a7.5 7.5 0 1 1 15 0ZM14.8 10a2.8 2.8 0 1 1-5.6 0 2.8 2.8 0 0 1 5.6 0Z',
    cut: 'M9 6.1a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm0 11.8a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM8.1 8.2l12.7 12.2M8.2 15.8 20.8 3.6M12 12h.1',
    color: 'M2 12h18c0 4.3-3.1 7.5-6.3 7.5H8.3C5 19.5 2 16.3 2 12Zm6.3 9h5.4M7 12l1.5-2.7 3 .3 2.1 2.4m-4.8-3 2-3.5 5.3 3-2.1 3.2m-.9-5.2L20.5 2l1.2 1.4-6.4 4.3',
    style: 'M3 9a5.8 5.8 0 0 1 7.4-5.5L19 6v6l-8.6 2.5A5.8 5.8 0 0 1 3 9ZM19 6l2-1v8l-2-1M8 15l1.6 6h3l-1.3-6.5M11 9a2.3 2.3 0 1 1-4.6 0A2.3 2.3 0 0 1 11 9Z',
    care: 'M10 3c-.9 3.4-6.5 8.4-6.5 12.1a6.5 6.5 0 0 0 13 0c0-1.7-1-3.4-2.2-5.3M7 15c0 1.6.9 2.6 2 3M18 2c0 3.4-1.8 5.2-4.5 5.2C16 7.2 18 9 18 12c0-3.1 1.4-4.8 4.4-4.8C19.5 7.2 18 5.4 18 2Z',
    fringe: 'M2 17 16 3l5 5L7 22l-5-5Zm2 2 3-3m-1 5 3-3m0-4 3 3m-1-5 3 3m-1-5 3 3m-1-5 3 3m-1-5 3 3',
    nails: 'M7 10V6a5 5 0 0 1 10 0v12a3 3 0 0 1-3 3h-4a3 3 0 0 1-3-3zm2 3V7a3 3 0 0 1 6 0v6a6 6 0 0 0-6 0Z',
    brow: 'M2 10c3-5 9-6 15-3l5 3-7-1c-6-1-8 0-13 1Zm1 4c3 2 12 4 17-1m-15 2-2 2m6-1-1 3m5-3v3m4-4 2 2',
    make: 'm6 18 8-8 2 2-8 8a1.4 1.4 0 1 1-2-2Zm8-8-1-3c2-4 4-5 8-4 1 4 0 6-4 9l-1 0m-5 1 2 2',
    back: 'm15 5-7 7 7 7', next: 'm9 5 7 7-7 7', up: 'm5 15 7-7 7 7', down: 'm5 9 7 7 7-7',
    edit: 'M4 16 16.5 3.5a2 2 0 0 1 3 0l1 1a2 2 0 0 1 0 3L8 20l-5 1 1-5Zm10-10 4 4',
    calendar: 'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2Zm2-3v6m10-6v6M3 11h18',
    eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7Zm13 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
    exit: 'M10 3H4v18h6M9 12h13m-5-5 5 5-5 5', copy: 'M9 8h11v13H9zM5 16H3V3h12v2',
    bin: 'M3 6h18M9 6V3h6v3m3 0-1 15H7L6 6m4 5v6m4-6v6'
};
function Icon({ name, size = 20 }) { return React.createElement("svg", { "aria-hidden": "true", width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "1.6", strokeLinecap: "round", strokeLinejoin: "round" },
    React.createElement("path", { d: shapes[name] || shapes.care })); }
function Mark() { return React.createElement("span", { className: "mark", "aria-hidden": "true" }, Array.from({ length: 8 }, (_, i) => React.createElement("i", { key: i, style: { transform: 'rotate(' + i * 22.5 + 'deg)' } }))); }
function Tool({ name, label, onClick, disabled = false, cls = '', size = 20 }) { return React.createElement("button", { type: "button", className: 'tool ' + cls, "aria-label": label, title: label, onClick: onClick, disabled: disabled },
    React.createElement(Icon, { name: name, size: size })); }
function ServiceIcon({ item }) {
    let icon = shapes[item.id.split('-').at(-1)] ? item.id.split('-').at(-1) : ['cut', 'nails', 'brow', 'make'][categories.indexOf(item.category)] || 'care';
    return React.createElement("span", { className: 'serviceIcon ' + icon },
        React.createElement(Icon, { name: icon, size: 24 }));
}
function BranchImage({ src, logo = false, name }) {
    const [failed, fail] = useState(false);
    if (!src || failed)
        return logo ? React.createElement(Mark, null) : null;
    return React.createElement("img", { className: logo ? 'vas-branch-logo' : 'vas-branch-cover', src: src, alt: logo ? 'Логотип ' + name : '', referrerPolicy: "no-referrer", onError: () => fail(true) });
}
function Brand({ salon, account }) {
    const logo = branchMedia(salon.logoUrl), banner = branchMedia(salon.bannerUrl), phone = salon.phone?.trim(), tel = branchPhoneHref(phone);
    return React.createElement("aside", { className: "vas-branch-brand", "data-salon": salon.id },
        React.createElement(BranchImage, { key: salon.id + '#cover#' + banner, src: banner }),
        React.createElement("div", { className: "wordmark" },
            React.createElement(BranchImage, { key: salon.id + '#logo#' + logo, src: logo, logo: true, name: salon.name }),
            salon.name),
        account,
        React.createElement(ReturnLink, { route: route, id: salon.id, Icon: Icon }),
        React.createElement("div", { className: "caption" },
            React.createElement("h2", null,
                "\u041E\u043D\u043B\u0430\u0439\u043D-\u0437\u0430\u043F\u0438\u0441\u044C ",
                React.createElement("span", { className: "provider" }, "VAS'")),
            React.createElement("p", null,
                React.createElement(Icon, { name: "pin", size: 18 }),
                salon.address || 'Адрес не указан'),
            React.createElement("p", null,
                React.createElement(Icon, { name: "clock", size: 18 }),
                branchHours(salon)),
            phone && React.createElement("p", null,
                React.createElement(Icon, { name: "phone", size: 18 }),
                tel ? React.createElement("a", { href: tel }, phone) : phone)));
}
function Pass({ required = true, login = false, section = "" }) {
    const [show, toggle] = useState(false);
    return React.createElement("label", null,
        required ? 'Пароль' : 'Новый пароль',
        React.createElement("span", { className: "pass" },
            React.createElement("input", { name: "password", type: show ? 'text' : 'password', required: required, minLength: login ? 1 : 8, maxLength: "72", placeholder: login ? 'Пароль' : required ? 'Минимум 8 символов' : 'Оставьте пустым, чтобы сохранить', autoComplete: (section ? section + ' ' : '') + (login ? 'current-password' : 'new-password') }),
            React.createElement(Tool, { name: "eye", label: show ? 'Скрыть пароль' : 'Показать пароль', onClick: () => toggle(!show) })));
}
function Modal({ title, close, children, wide = false }) {
    const ref = useRef(null);
    useEffect(() => { const node = ref.current; node.showModal(); return () => node.close(); }, []);
    return React.createElement("dialog", { ref: ref, "aria-label": title, className: wide ? 'wide' : '', onCancel: e => { e.preventDefault(); close(); }, onClick: e => { if (e.target === ref.current)
            close(); } },
        React.createElement("div", { className: "sheet" },
            React.createElement("div", { className: "headline" },
                React.createElement("h2", null, title),
                React.createElement(Tool, { name: "close", label: "\u0417\u0430\u043A\u0440\u044B\u0442\u044C", onClick: close })),
            children));
}
// Device-local, short-lived selection only. No account data, link, credentials or quoted prices.
const draftTtl = 30 * 60 * 1000;
const draftId = value => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(value);
const draftKey = branch => 'vas.booking.activation.v1:' + branch;
function selection(input) {
    if (!input || !['solo', 'family', 'child'].includes(input.mode))
        return null;
    const solo = input.mode === 'solo';
    const lines = input.members;
    if (!Array.isArray(lines) || lines.length < (solo ? 1 : 2) || lines.length > (solo ? 30 : 5))
        return null;
    const members = [];
    for (const row of lines) {
        if (!row || !(draftId(row.service) || (!solo && row.service === '')))
            return null;
        if (!draftId(row.master) && (solo || row.master != null))
            return null;
        members.push({ service: row.service, master: row.master || null });
    }
    return {
        mode: input.mode, members, together: input.mode === 'child' || input.together === true,
        step: Number.isInteger(input.step) ? Math.min(solo ? 3 : 2, Math.max(1, input.step)) : 1,
        day: typeof input.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input.day) ? input.day : '',
        start: Number.isInteger(input.start) && input.start >= 0 && input.start < 1440 ? input.start : null
    };
}
export function saveActivationDraft(branch, input) {
    if (!draftId(branch))
        return;
    try {
        const draft = selection(input);
        if (!draft) {
            localStorage.removeItem(draftKey(branch));
            return;
        }
        localStorage.setItem(draftKey(branch), JSON.stringify({ until: Date.now() + draftTtl, draft }));
    }
    catch { /* Booking stays usable with browser storage disabled. */ }
}
export function popActivationDraft(branch) {
    if (!draftId(branch))
        return null;
    try {
        const key = draftKey(branch), value = localStorage.getItem(key);
        if (!value)
            return null;
        localStorage.removeItem(key);
        const { until, draft } = JSON.parse(value);
        const now = Date.now();
        return Number.isFinite(until) && until > now && until <= now + draftTtl ? selection(draft) : null;
    }
    catch {
        return null;
    }
}
const registrationConsentVersion = 'personal-data-2026-12-23-v1';
// A pending activation is not a session. Only server-confirmed login advances booking.
function Auth({ mode, set, close, done, after, onPending, recovery }) {
    const [error, warn] = useState(''), [busy, wait] = useState(false), [challenge, setChallenge] = useState(null);
    const [resendAt, setResendAt] = useState(0), [remaining, setRemaining] = useState(0), [notice, say] = useState('');
    const login = mode !== 'register', pending = useRef(false), mounted = useRef(true);
    useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
    useEffect(() => {
        if (!resendAt)
            return;
        function tick() { const n = Math.max(0, Math.ceil((resendAt - Date.now()) / 1000)); setRemaining(n); if (!n)
            setResendAt(0); }
        tick();
        const timer = setInterval(tick, 500);
        return () => clearInterval(timer);
    }, [resendAt]);
    function showChallenge(result, resend = false) {
        const id = result.challengeId || challenge?.id, email = result.email || challenge?.email;
        if (!id || !email)
            throw Error('Не удалось начать подтверждение. Войдите ещё раз.');
        const seconds = Number.isFinite(result.resendAfterSeconds) ? Math.max(0, Math.ceil(result.resendAfterSeconds)) : 60;
        setChallenge({ email, id });
        setRemaining(seconds);
        setResendAt(seconds ? Date.now() + seconds * 1000 : 0);
        if (!resend)
            onPending?.();
        say(resend ? 'Новое письмо запрошено. Откройте ссылку из последнего письма.' : '');
    }
    function change(next) { if (!pending.current) {
        warn('');
        say('');
        setChallenge(null);
        setResendAt(0);
        setRemaining(0);
        set(next);
    } }
    async function submit(e) {
        e.preventDefault();
        if (pending.current)
            return;
        const fields = Object.fromEntries(new FormData(e.currentTarget));
        if (!login) {
            if (fields.consent !== 'on') {
                warn('Чтобы создать аккаунт, подтвердите согласие на обработку персональных данных.');
                return;
            }
            fields.consent = true;
            fields.consentVersion = registrationConsentVersion;
        }
        pending.current = true;
        wait(true);
        warn('');
        try {
            const data = await request(login ? 'login' : 'register', login ? { email: fields.email, password: fields.password } : fields);
            if (data.activationRequired)
                showChallenge(data);
            else if (data.user)
                await done(data, after);
            else
                throw Error('Не удалось войти. Попробуйте ещё раз.');
        }
        catch (ex) {
            warn(ex.message);
        }
        finally {
            pending.current = false;
            wait(false);
        }
    }
    async function checkSession(manual = false) {
        if (pending.current || !challenge)
            return;
        pending.current = true;
        if (manual) {
            wait(true);
            warn('');
            say('');
        }
        try {
            const current = await request('state');
            if (!mounted.current)
                return;
            if (current.user?.email?.toLowerCase() === challenge.email.toLowerCase())
                await done(current, after);
            else if (manual)
                say('Подтверждённый вход пока не найден. Если вы открыли ссылку на другом устройстве, войдите здесь по паролю.');
        }
        catch (ex) {
            if (manual && mounted.current)
                warn(ex.message);
        }
        finally {
            pending.current = false;
            if (manual && mounted.current)
                wait(false);
        }
    }
    useEffect(() => {
        if (!challenge)
            return;
        const check = () => { if (document.visibilityState !== 'hidden')
            checkSession(false); };
        window.addEventListener('focus', check);
        document.addEventListener('visibilitychange', check);
        return () => { window.removeEventListener('focus', check); document.removeEventListener('visibilitychange', check); };
    }, [challenge]);
    async function resend() {
        if (pending.current || !challenge || remaining)
            return;
        pending.current = true;
        wait(true);
        warn('');
        say('');
        try {
            showChallenge(await request('resendActivation', { challengeId: challenge.id }), true);
        }
        catch (ex) {
            warn(ex.message);
        }
        finally {
            pending.current = false;
            wait(false);
        }
    }
    if (challenge)
        return React.createElement(Modal, { title: "\u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u043F\u043E\u0447\u0442\u0443", close: () => !pending.current && close() },
            React.createElement("section", { className: "vas-email-verify", "aria-label": "\u041F\u043E\u0434\u0442\u0432\u0435\u0440\u0436\u0434\u0435\u043D\u0438\u0435 \u044D\u043B\u0435\u043A\u0442\u0440\u043E\u043D\u043D\u043E\u0439 \u043F\u043E\u0447\u0442\u044B" },
                React.createElement("p", { className: "vas-email-intro" },
                    "\u0421\u0441\u044B\u043B\u043A\u0430 \u0434\u043B\u044F \u043F\u043E\u0434\u0442\u0432\u0435\u0440\u0436\u0434\u0435\u043D\u0438\u044F \u043E\u0442\u043F\u0440\u0430\u0432\u043B\u0435\u043D\u0430 \u043D\u0430 ",
                    React.createElement("strong", { className: "vas-email-address" }, challenge.email)),
                React.createElement("div", { className: "form vas-email-form", "aria-busy": busy },
                    React.createElement("p", null, "\u041E\u0442\u043A\u0440\u043E\u0439\u0442\u0435 \u043F\u0438\u0441\u044C\u043C\u043E \u043E\u0442 VAS \u0438 \u043D\u0430\u0436\u043C\u0438\u0442\u0435 \u00AB\u041F\u043E\u0434\u0442\u0432\u0435\u0440\u0434\u0438\u0442\u044C \u043F\u043E\u0447\u0442\u0443\u00BB. \u0412\u044B \u0432\u0435\u0440\u043D\u0451\u0442\u0435\u0441\u044C \u043A \u0437\u0430\u043F\u0438\u0441\u0438 \u0432 \u0441\u0430\u043B\u043E\u043D."),
                    React.createElement("p", { className: "vas-email-hint" }, "\u041F\u0438\u0441\u044C\u043C\u0430 \u043D\u0435\u0442? \u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u043F\u0430\u043F\u043A\u0443 \u00AB\u0421\u043F\u0430\u043C\u00BB \u0438\u043B\u0438 \u0437\u0430\u043F\u0440\u043E\u0441\u0438\u0442\u0435 \u043D\u043E\u0432\u0443\u044E \u0441\u0441\u044B\u043B\u043A\u0443. \u041F\u043E\u0441\u043B\u0435 \u0430\u043A\u0442\u0438\u0432\u0430\u0446\u0438\u0438 \u0432\u044B \u0442\u0430\u043A\u0436\u0435 \u043C\u043E\u0436\u0435\u0442\u0435 \u0432\u043E\u0439\u0442\u0438 \u043F\u043E \u043F\u0430\u0440\u043E\u043B\u044E."),
                    notice && React.createElement("p", { className: "vas-email-status", role: "status" }, notice),
                    error && React.createElement("div", { role: "alert" }, error),
                    React.createElement("button", { type: "button", className: "primary", disabled: busy, onClick: () => checkSession(true) }, busy ? 'Подождите…' : 'Я подтвердил почту')),
                React.createElement("div", { className: "vas-email-actions" },
                    React.createElement("button", { type: "button", className: "link", disabled: busy || remaining > 0, onClick: resend }, remaining ? 'Повторная отправка через ' + remaining + ' с' : 'Отправить ссылку ещё раз'),
                    React.createElement("button", { type: "button", className: "link", disabled: busy, onClick: () => change('login') }, "\u0412\u043E\u0439\u0442\u0438 \u043F\u043E \u043F\u0430\u0440\u043E\u043B\u044E"))));
    return React.createElement(Modal, { title: login ? 'Вход' : 'Регистрация', close: () => !pending.current && close() },
        recovery && React.createElement("p", { className: "notice", role: "status" }, recovery),
        after && React.createElement("p", null, "\u0412\u043E\u0439\u0434\u0438\u0442\u0435 \u0438\u043B\u0438 \u0441\u043E\u0437\u0434\u0430\u0439\u0442\u0435 \u0430\u043A\u043A\u0430\u0443\u043D\u0442, \u0447\u0442\u043E\u0431\u044B \u043F\u043E\u0434\u0442\u0432\u0435\u0440\u0434\u0438\u0442\u044C \u0437\u0430\u043F\u0438\u0441\u044C. \u0412\u0430\u0448 \u0432\u044B\u0431\u043E\u0440 \u0441\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u0441\u044F."),
        React.createElement("form", { className: "form", key: mode, onSubmit: submit },
            !login && React.createElement("label", null,
                "\u0418\u043C\u044F \u0438 \u0444\u0430\u043C\u0438\u043B\u0438\u044F",
                React.createElement("input", { name: "name", required: true, minLength: "2", maxLength: "60", autoComplete: "name" })),
            React.createElement("label", null,
                "\u042D\u043B\u0435\u043A\u0442\u0440\u043E\u043D\u043D\u0430\u044F \u043F\u043E\u0447\u0442\u0430",
                React.createElement("input", { type: "email", name: "email", required: true, autoComplete: login ? 'username' : 'email', placeholder: "name@example.invalid" })),
            !login && React.createElement("label", null,
                "\u0422\u0435\u043B\u0435\u0444\u043E\u043D \u0434\u043B\u044F \u0441\u0432\u044F\u0437\u0438 (\u043D\u0435\u043E\u0431\u044F\u0437\u0430\u0442\u0435\u043B\u044C\u043D\u043E)",
                React.createElement("input", { name: "phone", type: "tel", autoComplete: "tel", placeholder: "+7 900 000-00-00" })),
            React.createElement(Pass, { login: login }),
            !login && React.createElement("div", { className: "vas-consent" },
                React.createElement("label", null,
                    React.createElement("input", { type: "checkbox", name: "consent", value: "on", required: true }),
                    React.createElement("span", null, "\u0414\u0430\u044E \u0441\u043E\u0433\u043B\u0430\u0441\u0438\u0435 \u043D\u0430 \u043E\u0431\u0440\u0430\u0431\u043E\u0442\u043A\u0443 \u043C\u043E\u0438\u0445 \u043F\u0435\u0440\u0441\u043E\u043D\u0430\u043B\u044C\u043D\u044B\u0445 \u0434\u0430\u043D\u043D\u044B\u0445")),
                React.createElement("a", { href: "/consent.html", target: "_blank", rel: "noopener noreferrer" }, "\u041F\u0440\u043E\u0447\u0438\u0442\u0430\u0442\u044C \u0441\u043E\u0433\u043B\u0430\u0441\u0438\u0435 (152\u2011\u0424\u0417)")),
            error && React.createElement("div", { role: "alert" }, error),
            React.createElement("button", { className: "primary", disabled: busy }, busy ? 'Подождите…' : login ? 'Войти' : 'Зарегистрироваться')),
        React.createElement("button", { type: "button", className: "link center", disabled: busy, onClick: () => change(login ? 'register' : 'login') }, login ? 'Создать аккаунт' : 'Уже есть аккаунт? Войти'));
}
function BookingEmailReceipt({ queued }) {
    return queued === true ? React.createElement("p", { className: "vas-email-receipt", role: "status" },
        React.createElement("span", null, "\u041A\u0430\u0440\u0442\u043E\u0447\u043A\u0430 \u0437\u0430\u043F\u0438\u0441\u0438 \u0441 \u0443\u0441\u043B\u0443\u0433\u0430\u043C\u0438, \u0434\u0430\u0442\u043E\u0439 \u0438 \u0432\u0440\u0435\u043C\u0435\u043D\u0435\u043C \u0432 \u043E\u0447\u0435\u0440\u0435\u0434\u0438 \u043D\u0430 \u043E\u0442\u043F\u0440\u0430\u0432\u043A\u0443 \u043F\u043E \u043F\u043E\u0447\u0442\u0435. \u0415\u0441\u043B\u0438 \u0434\u043E \u0432\u0438\u0437\u0438\u0442\u0430 \u0434\u043E\u0441\u0442\u0430\u0442\u043E\u0447\u043D\u043E \u0432\u0440\u0435\u043C\u0435\u043D\u0438, \u043C\u044B \u0442\u0430\u043A\u0436\u0435 \u043F\u0440\u0438\u0448\u043B\u0451\u043C \u043D\u0430\u043F\u043E\u043C\u0438\u043D\u0430\u043D\u0438\u0435.")) : queued === false ? React.createElement("p", { className: "vas-email-receipt", role: "status" },
        React.createElement("span", null, "\u041F\u043E\u0447\u0442\u043E\u0432\u043E\u0435 \u0443\u0432\u0435\u0434\u043E\u043C\u043B\u0435\u043D\u0438\u0435 \u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u043D\u043E. \u0417\u0430\u043F\u0438\u0441\u044C \u0441\u043E\u0445\u0440\u0430\u043D\u0435\u043D\u0430 \u0432 \u0441\u0435\u0440\u0432\u0438\u0441\u0435.")) : null;
}
function AdminPortal({ data, done }) {
    const [setup, setSetup] = useState(false), [busy, wait] = useState(false), [error, warn] = useState('');
    const pending = useRef(false), canSetup = !!data.setup;
    const settingUp = setup && canSetup;
    function change() { if (!pending.current) {
        setSetup(!settingUp);
        warn('');
    } }
    async function submit(e) {
        e.preventDefault();
        if (pending.current)
            return;
        pending.current = true;
        wait(true);
        warn('');
        const fields = Object.fromEntries(new FormData(e.target));
        try {
            done(await request(settingUp ? 'setup' : 'login', settingUp ? fields : { ...fields, expectedRole: 'admin' }));
        }
        catch (ex) {
            warn(ex.message);
        }
        finally {
            pending.current = false;
            wait(false);
        }
    }
    return React.createElement("main", { className: "dashboard vas-service-portal" },
        React.createElement("header", null,
            React.createElement("span", { className: "wordmark" },
                React.createElement(Mark, null),
                "VAS"),
            React.createElement("a", { className: "link", href: route.href('s', data.user?.salon || slug) }, "\u041A \u043E\u043D\u043B\u0430\u0439\u043D-\u0437\u0430\u043F\u0438\u0441\u0438")),
        React.createElement("div", { className: "vas-portal-content" },
            React.createElement("h1", null, settingUp ? 'Первый администратор' : 'Администратор сервиса'),
            React.createElement("p", null, settingUp ? 'Создайте первый аккаунт для управления всеми салонами VAS.' : 'Отдельный вход для управления всеми салонами VAS. Используйте действующую почту и пароль администратора.'),
            data.user && React.createElement("p", { className: "notice" },
                "\u0421\u0435\u0439\u0447\u0430\u0441 \u0432\u044B \u0432\u043E\u0448\u043B\u0438 \u043A\u0430\u043A ",
                data.user.name,
                " (",
                fullName[data.user.role],
                "). \u041D\u043E\u0432\u044B\u0439 \u0432\u0445\u043E\u0434 \u0441\u043C\u0435\u043D\u0438\u0442 \u0442\u0435\u043A\u0443\u0449\u0438\u0439 \u0430\u043A\u043A\u0430\u0443\u043D\u0442."),
            React.createElement("form", { className: "form", key: settingUp ? 'setup' : 'admin', onSubmit: submit },
                settingUp && React.createElement("label", null,
                    "\u0418\u043C\u044F \u0438 \u0444\u0430\u043C\u0438\u043B\u0438\u044F",
                    React.createElement("input", { name: "name", required: true, minLength: "2", maxLength: "60", autoComplete: "name" })),
                React.createElement("label", null,
                    "\u042D\u043B\u0435\u043A\u0442\u0440\u043E\u043D\u043D\u0430\u044F \u043F\u043E\u0447\u0442\u0430",
                    React.createElement("input", { type: "email", name: "email", required: true, autoComplete: "section-service-admin username", placeholder: "name@example.invalid" })),
                React.createElement(Pass, { login: !settingUp, section: "section-service-admin" }),
                error && React.createElement("div", { role: "alert" }, error),
                React.createElement("button", { className: "primary", disabled: busy }, busy ? 'Подождите…' : settingUp ? 'Создать администратора' : 'Войти')),
            canSetup && React.createElement("button", { type: "button", className: "link center", disabled: busy, onClick: change }, settingUp ? 'Назад ко входу' : 'Первичная настройка администратора')));
}
function Details({ items, start }) {
    let at = start;
    return React.createElement("div", null, items.map(x => {
        const time = at;
        at += x.min;
        return React.createElement("div", { className: "detail", key: x.service },
            React.createElement("div", null,
                React.createElement("strong", null, x.name),
                React.createElement("small", null,
                    clock(time),
                    " \u2013 ",
                    clock(at),
                    " \u00B7 ",
                    x.who)),
            React.createElement("b", null, cost(x.price)));
    }));
}
function Tabs({ list, value, select, counts = {} }) { return React.createElement("div", { className: "tabs" }, list.map(x => React.createElement("button", { key: x, className: value === x ? 'current' : '', "aria-pressed": x === value, onClick: () => select(x) },
    x,
    counts[x] > 0 && React.createElement("em", null, counts[x])))); }
function Empty({ children }) { return React.createElement("p", { className: "empty" }, children); }
// Shared, non-interactive summary: also safe inside the specialist selection button.
const vasRatingFields = [['punctuality', 'Пунктуальность'], ['politeness', 'Вежливость'], ['quality', 'Качество работы']];
const vasRatingScale = ['Плохо', 'Ниже среднего', 'Средне', 'Хорошо', 'Отлично'];
const vasRatingValue = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const vasRatingPlural = new Intl.PluralRules('ru-RU');
function VasRatingStar({ filled = false }) {
    return React.createElement("svg", { "aria-hidden": "true", focusable: "false", viewBox: "0 0 24 24", stroke: "currentColor", strokeWidth: "1.6", strokeLinejoin: "round", fill: filled ? 'currentColor' : 'none' },
        React.createElement("path", { d: "m12 2.8 2.86 5.84 6.46.95-4.66 4.55 1.1 6.43L12 17.54l-5.76 3.03 1.1-6.43-4.66-4.55 6.46-.95Z" }));
}
function RatingBadge({ rating, label, details = false }) {
    const n = Number(rating?.count) || 0;
    const has = n > 0 && Number.isFinite(rating?.average);
    const words = { one: 'оценка', few: 'оценки', many: 'оценок', other: 'оценок' };
    return React.createElement("span", { className: 'vas-rating' + (has ? '' : ' vas-rating--empty') },
        React.createElement("span", { className: "vas-rating__summary" },
            label && React.createElement("span", { className: "vas-rating__label" },
                label,
                ":"),
            has ? React.createElement(React.Fragment, null,
                React.createElement("span", { className: "vas-rating__value" },
                    React.createElement(VasRatingStar, { filled: true }),
                    vasRatingValue.format(rating.average),
                    React.createElement("span", { className: "vas-rating__sr" }, " \u0438\u0437 5")),
                React.createElement("span", { className: "vas-rating__count" },
                    n,
                    " ",
                    words[vasRatingPlural.select(n)])) : React.createElement("span", { className: "vas-rating__unrated" },
                React.createElement(VasRatingStar, null),
                "\u041D\u0435\u0442 \u043E\u0446\u0435\u043D\u043E\u043A")),
        details && has && React.createElement("span", { className: "vas-rating__details" }, vasRatingFields.filter(([id]) => Number.isFinite(rating[id])).map(([id, title]) => React.createElement("span", { key: id },
            title,
            ": ",
            React.createElement("b", null, vasRatingValue.format(rating[id]))))));
}
function RatingForm({ name, kind = 'master', onSubmit, close }) {
    const master = kind === 'master', criteria = master ? vasRatingFields : vasRatingFields.slice(0, 2);
    const [values, setValues] = useState({}), [error, setError] = useState(''), [busy, setBusy] = useState(false);
    const [comment, setComment] = useState('');
    const pending = useRef(false), uid = React.useId();
    const complete = criteria.every(([id]) => values[id] >= 1 && values[id] <= 5);
    async function send(e) {
        e.preventDefault();
        if (pending.current || !complete)
            return;
        pending.current = true;
        setBusy(true);
        setError('');
        try {
            await onSubmit({ ...values, ...(master && comment.trim() ? { comment: comment.trim() } : {}) });
            close();
        }
        catch (e) {
            setError(e?.message || 'Не удалось сохранить оценку. Попробуйте ещё раз.');
            pending.current = false;
            setBusy(false);
        }
    }
    return React.createElement(Modal, { title: master ? 'Оценить специалиста' : 'Оценить клиента', close: () => { if (!pending.current)
            close(); } },
        React.createElement("form", { className: "vas-rating-form", onSubmit: send, "aria-busy": busy },
            React.createElement("div", { className: "vas-rating-form__person" },
                React.createElement("span", { className: "vas-rating-form__avatar", "aria-hidden": "true" },
                    React.createElement(Icon, { name: "user", size: 19 })),
                React.createElement("span", null,
                    React.createElement("span", { className: "vas-rating-form__role" }, master ? 'Специалист' : 'Клиент'),
                    React.createElement("strong", null, name))),
            React.createElement("p", { className: "vas-rating-form__hint" }, "\u041E\u0446\u0435\u043D\u0438\u0442\u0435 \u043A\u0430\u0436\u0434\u044B\u0439 \u043F\u0443\u043D\u043A\u0442 \u043E\u0442 1 (\u043F\u043B\u043E\u0445\u043E) \u0434\u043E 5 (\u043E\u0442\u043B\u0438\u0447\u043D\u043E)."),
            criteria.map(([id, title]) => {
                const pick = values[id] || 0;
                return React.createElement("fieldset", { key: id, disabled: busy, className: "vas-rating-form__field" },
                    React.createElement("legend", null, title),
                    React.createElement("span", { className: "vas-rating-form__line" },
                        React.createElement("span", { className: "vas-rating-form__stars" }, vasRatingScale.map((word, i) => {
                            const number = i + 1;
                            return React.createElement("label", { key: number, className: "vas-rating-form__option", title: number + ' из 5: ' + word },
                                React.createElement("input", { type: "radio", name: uid + '-' + id, value: number, "aria-label": number + ' из 5: ' + word, required: true, checked: pick === number, onChange: () => setValues(prev => ({ ...prev, [id]: number })) }),
                                React.createElement("span", { className: 'vas-rating-form__star' + (pick >= number ? ' is-gold' : '') },
                                    React.createElement(VasRatingStar, { filled: pick >= number })));
                        })),
                        React.createElement("span", { className: 'vas-rating-form__number' + (pick ? ' is-picked' : ''), "aria-hidden": "true" }, pick ? pick + ' / 5' : '— / 5')));
            }),
            master && React.createElement("label", { className: "vas-portfolio-comment" },
                "\u041E\u0442\u0437\u044B\u0432 \u043E \u0440\u0430\u0431\u043E\u0442\u0435 ",
                React.createElement("small", null, "\u043D\u0435\u043E\u0431\u044F\u0437\u0430\u0442\u0435\u043B\u044C\u043D\u043E"),
                React.createElement("textarea", { maxLength: 500, rows: 3, disabled: busy, value: comment, onChange: e => setComment(e.target.value), placeholder: "\u0427\u0442\u043E \u043F\u043E\u043D\u0440\u0430\u0432\u0438\u043B\u043E\u0441\u044C \u0438\u043B\u0438 \u0447\u0442\u043E \u043C\u043E\u0436\u043D\u043E \u0443\u043B\u0443\u0447\u0448\u0438\u0442\u044C?" }),
                React.createElement("small", null, "\u041E\u0442\u0437\u044B\u0432 \u0431\u0443\u0434\u0435\u0442 \u0432\u0438\u0434\u0435\u043D \u0432 \u043F\u043E\u0440\u0442\u0444\u043E\u043B\u0438\u043E \u0431\u0435\u0437 \u0432\u0430\u0448\u0435\u0433\u043E \u0438\u043C\u0435\u043D\u0438. \u041D\u0435 \u0443\u043A\u0430\u0437\u044B\u0432\u0430\u0439\u0442\u0435 \u043B\u0438\u0447\u043D\u044B\u0435 \u0434\u0430\u043D\u043D\u044B\u0435.")),
            error && React.createElement("div", { role: "alert" }, error),
            React.createElement("button", { className: "primary vas-rating-form__submit", type: "submit", disabled: !complete || busy }, busy ? 'Сохраняем…' : 'Отправить оценку')));
}
// Portfolios are loaded for one master on demand, never with the booking catalogue.
function PortfolioLink({ master, branch, disabled = false }) {
    const [open, show] = useState(false), trigger = useRef(null);
    if (!master?.id || !branch)
        return null;
    const close = () => { show(false); requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true })); };
    return React.createElement(React.Fragment, null,
        React.createElement("button", { type: "button", ref: trigger, className: "vas-portfolio-link", disabled: disabled, "aria-label": 'Портфолио: ' + master.name, "aria-haspopup": "dialog", onClick: () => show(true) },
            React.createElement(Icon, { name: "eye", size: 16 }),
            "\u041F\u043E\u0440\u0442\u0444\u043E\u043B\u0438\u043E"),
        open && React.createElement(Modal, { wide: true, title: "\u041F\u043E\u0440\u0442\u0444\u043E\u043B\u0438\u043E \u043C\u0430\u0441\u0442\u0435\u0440\u0430", close: close },
            React.createElement(MasterPortfolio, { key: branch + ':' + master.id, master: master, branch: branch })));
}
function PortfolioEmpty({ title, children }) {
    return React.createElement("div", { className: "vas-portfolio-empty" },
        React.createElement("strong", null, title),
        children && React.createElement("p", null, children));
}
function PortfolioReviews({ reviews }) {
    if (!reviews.length)
        return React.createElement(PortfolioEmpty, { title: "\u041E\u0442\u0437\u044B\u0432\u043E\u0432 \u043F\u043E\u043A\u0430 \u043D\u0435\u0442" }, "\u0417\u0434\u0435\u0441\u044C \u043F\u043E\u044F\u0432\u044F\u0442\u0441\u044F \u043E\u0446\u0435\u043D\u043A\u0438 \u0438 \u043E\u0442\u0437\u044B\u0432\u044B \u043A\u043B\u0438\u0435\u043D\u0442\u043E\u0432.");
    return React.createElement("div", { className: "vas-portfolio-reviews" }, reviews.map(r => React.createElement("article", { key: r.id, className: "vas-portfolio-review" },
        React.createElement("strong", null, r.comment ? 'Отзыв клиента' : 'Оценка клиента'),
        r.comment && React.createElement("p", null, r.comment),
        React.createElement("dl", { className: "vas-portfolio-scores" }, vasRatingFields.filter(([id]) => Number.isFinite(r[id])).map(([id, label]) => React.createElement("div", { key: id },
            React.createElement("dt", null, label),
            React.createElement("dd", null,
                r[id],
                " / 5")))))));
}
// Rasterize locally to discard metadata, limit dimensions and keep each upload small.
async function portfolioPhoto(file) {
    if (!file || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type))
        throw Error('Выберите фото в формате JPG, PNG или WebP.');
    if (file.size > 12 * 1024 * 1024)
        throw Error('Исходное фото должно быть не больше 12 МБ.');
    const url = URL.createObjectURL(file);
    try {
        const img = new Image();
        const ready = new Promise((yes, no) => { img.onload = yes; img.onerror = () => no(Error('Не удалось открыть фото. Выберите другой файл.')); });
        img.src = url;
        await ready;
        const largest = Math.max(img.naturalWidth, img.naturalHeight);
        if (!largest)
            throw Error('Не удалось определить размер фотографии.');
        const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
        if (!ctx)
            throw Error('Не удалось обработать фото в этом браузере.');
        for (const maxEdge of [1400, 1050, 800, 550]) {
            const scale = Math.min(1, maxEdge / largest);
            canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
            canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
            ctx.fillStyle = '#fff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            for (const q of [.86, .71, .56]) {
                const data = canvas.toDataURL('image/jpeg', q);
                if (data.startsWith('data:image/jpeg;base64,') && (data.length - data.indexOf(',') - 1) * .75 <= 340 * 1024)
                    return data;
            }
        }
        throw Error('Фото слишком большое. Попробуйте уменьшить его.');
    }
    finally {
        URL.revokeObjectURL(url);
    }
}
function PortfolioEditor({ work, branch, onSaved, onCancel }) {
    const [title, setTitle] = useState(work?.title || ''), [desc, setDesc] = useState(work?.description || ''), [image, setImage] = useState(work?.image || '');
    const [loading, setLoading] = useState(false), [busy, wait] = useState(false), [error, warn] = useState(''), lock = useRef(false), imageToken = useRef(0);
    useEffect(() => () => { imageToken.current++; }, []);
    async function pick(e) {
        const file = e.target.files?.[0];
        if (!file)
            return;
        e.target.value = '';
        const token = ++imageToken.current;
        setLoading(true);
        warn('');
        try {
            const photo = await portfolioPhoto(file);
            if (imageToken.current === token)
                setImage(photo);
        }
        catch (e) {
            if (imageToken.current === token)
                warn(e.message || 'Не удалось обработать фото.');
        }
        finally {
            if (imageToken.current === token)
                setLoading(false);
        }
    }
    async function save(e) {
        e.preventDefault();
        if (loading || lock.current || !title.trim() || !image)
            return;
        warn('');
        wait(true);
        lock.current = true;
        try {
            const data = await request('portfolioSave', { slug: branch, ...(work?.id ? { id: work.id } : {}), title: title.trim(), description: desc.trim(), image });
            onSaved(data.works);
        }
        catch (e) {
            warn(e.message || 'Не удалось сохранить работу.');
            wait(false);
            lock.current = false;
        }
    }
    return React.createElement("form", { className: "vas-portfolio-editor", onSubmit: save, "aria-busy": loading || busy },
        React.createElement("h3", null, work?.id ? 'Редактировать работу' : 'Новая работа'),
        React.createElement("label", null,
            "\u0424\u043E\u0442\u043E\u0433\u0440\u0430\u0444\u0438\u044F",
            React.createElement("input", { type: "file", accept: "image/jpeg,image/png,image/webp", disabled: busy || loading, onChange: pick })),
        loading && React.createElement("p", { role: "status" }, "\u041F\u043E\u0434\u0433\u043E\u0442\u0430\u0432\u043B\u0438\u0432\u0430\u0435\u043C \u0444\u043E\u0442\u043E\u2026"),
        image && React.createElement("img", { className: "vas-portfolio-preview", src: image, alt: "\u041F\u0440\u0435\u0434\u043F\u0440\u043E\u0441\u043C\u043E\u0442\u0440 \u0440\u0430\u0431\u043E\u0442\u044B" }),
        React.createElement("label", null,
            "\u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u0440\u0430\u0431\u043E\u0442\u044B",
            React.createElement("input", { autoFocus: true, type: "text", maxLength: 80, required: true, value: title, disabled: busy, onChange: e => setTitle(e.target.value) })),
        React.createElement("label", null,
            "\u041E\u043F\u0438\u0441\u0430\u043D\u0438\u0435 ",
            React.createElement("small", null, "\u043D\u0435\u043E\u0431\u044F\u0437\u0430\u0442\u0435\u043B\u044C\u043D\u043E"),
            React.createElement("textarea", { maxLength: 500, rows: 3, value: desc, disabled: busy, onChange: e => setDesc(e.target.value) })),
        React.createElement("p", null, "\u041F\u0443\u0431\u043B\u0438\u043A\u0443\u0439\u0442\u0435 \u0442\u043E\u043B\u044C\u043A\u043E \u0444\u043E\u0442\u043E\u0433\u0440\u0430\u0444\u0438\u0438, \u043A\u043E\u0442\u043E\u0440\u044B\u0435 \u0440\u0430\u0437\u0440\u0435\u0448\u0435\u043D\u043E \u043F\u043E\u043A\u0430\u0437\u044B\u0432\u0430\u0442\u044C \u043A\u043B\u0438\u0435\u043D\u0442\u0430\u043C."),
        error && React.createElement("div", { role: "alert" }, error),
        React.createElement("div", { className: "vas-portfolio-actions" },
            React.createElement("button", { type: "submit", className: "primary", disabled: busy || loading || !image || !title.trim() }, busy ? 'Сохраняем…' : 'Сохранить работу'),
            React.createElement("button", { type: "button", className: "outline", disabled: busy, onClick: onCancel }, "\u041E\u0442\u043C\u0435\u043D\u0430")));
}
function MasterPortfolio({ master, branch, own = false }) {
    const [data, setData] = useState(null), [loadError, showLoadError] = useState(''), [revision, reload] = useState(0), [tab, showTab] = useState('works');
    const [edit, setEdit] = useState(null), [remove, setRemove] = useState(null), [busy, wait] = useState(false), [error, warn] = useState(''), [notice, say] = useState('');
    const [expanded, expand] = useState(null), lock = useRef(false), detailTrigger = useRef(null), backButton = useRef(null);
    useEffect(() => {
        let current = true;
        setData(null);
        showLoadError('');
        request('masterPortfolio', { slug: branch, master: master.id }).then(result => { if (current)
            setData(result); }).catch(e => { if (current)
            showLoadError(e.message || 'Не удалось загрузить портфолио.'); });
        return () => { current = false; };
    }, [branch, master.id, revision]);
    useEffect(() => { if (expanded)
        backButton.current?.focus({ preventScroll: true }); }, [expanded]);
    function switchTab(t) { showTab(t); setEdit(null); setRemove(null); expand(null); warn(''); say(''); }
    function saved(works) { setData(v => ({ ...v, works })); setEdit(null); setRemove(null); warn(''); say('Работа сохранена.'); }
    async function drop(id) {
        if (lock.current)
            return;
        lock.current = true;
        wait(true);
        warn('');
        say('');
        try {
            const d = await request('portfolioDelete', { slug: branch, id });
            setData(v => ({ ...v, works: d.works }));
            setRemove(null);
            say('Работа удалена.');
        }
        catch (e) {
            warn(e.message || 'Не удалось удалить работу.');
        }
        finally {
            lock.current = false;
            wait(false);
        }
    }
    const who = data?.master || master, works = data?.works || [], reviews = data?.reviews || [], large = works.find(w => w.id === expanded);
    function backToWorks() { expand(null); requestAnimationFrame(() => document.getElementById(detailTrigger.current)?.focus({ preventScroll: true })); }
    const rid = React.useId();
    return React.createElement("section", { className: 'vas-portfolio' + (own ? ' vas-portfolio-own' : ''), "aria-label": own ? 'Моё портфолио' : 'Работы и отзывы' },
        !own && React.createElement("div", { className: "vas-portfolio-identity" },
            React.createElement("span", { className: "vas-portfolio-initials", "aria-hidden": "true" }, who.name.split(/\s+/).slice(0, 2).map(s => s[0]).join('')),
            React.createElement("div", null,
                React.createElement("h3", null, who.name),
                React.createElement("p", null, who.job || 'Специалист салона'),
                React.createElement(RatingBadge, { rating: who.rating || master.rating }))),
        loadError ? React.createElement("div", { className: "vas-portfolio-state" },
            React.createElement("p", { role: "alert" }, loadError),
            React.createElement("button", { type: "button", className: "outline", onClick: () => reload(v => v + 1) }, "\u041F\u043E\u043F\u0440\u043E\u0431\u043E\u0432\u0430\u0442\u044C \u0435\u0449\u0451 \u0440\u0430\u0437")) :
            !data ? React.createElement("p", { role: "status", className: "vas-portfolio-state" }, "\u0417\u0430\u0433\u0440\u0443\u0436\u0430\u0435\u043C \u043F\u043E\u0440\u0442\u0444\u043E\u043B\u0438\u043E\u2026") : React.createElement(React.Fragment, null,
                React.createElement("nav", { className: "vas-portfolio-nav", "aria-label": "\u0420\u0430\u0437\u0434\u0435\u043B\u044B \u043F\u043E\u0440\u0442\u0444\u043E\u043B\u0438\u043E" }, [['works', 'Работы', works.length], ['reviews', 'Отзывы', reviews.length]].map(([key, title, n]) => React.createElement("button", { type: "button", key: key, disabled: busy, "aria-pressed": tab === key, onClick: () => switchTab(key) },
                    title,
                    " ",
                    React.createElement("span", null, n)))),
                notice && React.createElement("p", { role: "status", className: "notice" }, notice),
                error && React.createElement("p", { role: "alert" }, error),
                tab === 'reviews' ? React.createElement(PortfolioReviews, { reviews: reviews }) : edit && own ? React.createElement(PortfolioEditor, { key: edit.id || 'new', work: edit, branch: branch, onSaved: saved, onCancel: () => setEdit(null) }) : large ?
                    React.createElement("div", { className: "vas-portfolio-detail" },
                        React.createElement("button", { ref: backButton, type: "button", className: "outline", onClick: backToWorks },
                            React.createElement(Icon, { name: "back", size: 16 }),
                            "\u0412\u0441\u0435 \u0440\u0430\u0431\u043E\u0442\u044B"),
                        React.createElement("figure", null,
                            React.createElement("img", { className: "vas-portfolio-preview", src: large.image, alt: large.title }),
                            React.createElement("figcaption", null,
                                React.createElement("h4", null, large.title),
                                large.description && React.createElement("p", null, large.description)))) : React.createElement(React.Fragment, null,
                    own && React.createElement("div", { className: "vas-portfolio-toolbar" },
                        React.createElement("span", null,
                            works.length,
                            " \u0438\u0437 12 \u0440\u0430\u0431\u043E\u0442"),
                        React.createElement("button", { type: "button", className: "outline", disabled: works.length >= 12 || busy, onClick: () => { setEdit({}); setRemove(null); warn(''); say(''); } },
                            React.createElement(Icon, { name: "plus", size: 16 }),
                            "\u0414\u043E\u0431\u0430\u0432\u0438\u0442\u044C \u0440\u0430\u0431\u043E\u0442\u0443")),
                    !works.length ? React.createElement(PortfolioEmpty, { title: own ? 'Добавьте первую работу' : 'Мастер пока не добавил работы' }, own ? 'Загрузите фотографию и дайте ей название.' : '') :
                        React.createElement("div", { className: "vas-portfolio-grid" }, works.map(w => React.createElement("article", { className: "vas-portfolio-work", key: w.id },
                            React.createElement("button", { type: "button", id: rid + '-' + w.id, className: "vas-portfolio-image", "aria-label": 'Посмотреть работу: ' + w.title, onClick: e => { detailTrigger.current = e.currentTarget.id; expand(w.id); } },
                                React.createElement("img", { loading: "lazy", src: w.image, alt: w.title })),
                            React.createElement("div", { className: "vas-portfolio-caption" },
                                React.createElement("h4", null, w.title),
                                w.description && React.createElement("p", null, w.description)),
                            own && (remove === w.id ? React.createElement("div", { className: "vas-portfolio-confirm" },
                                React.createElement("p", null,
                                    "\u0423\u0434\u0430\u043B\u0438\u0442\u044C \u00AB",
                                    w.title,
                                    "\u00BB \u0438\u0437 \u043F\u043E\u0440\u0442\u0444\u043E\u043B\u0438\u043E?"),
                                React.createElement("div", { className: "vas-portfolio-actions" },
                                    React.createElement("button", { type: "button", className: "outline", disabled: busy, onClick: () => setRemove(null) }, "\u041E\u0441\u0442\u0430\u0432\u0438\u0442\u044C"),
                                    React.createElement("button", { type: "button", className: "outline", disabled: busy, onClick: () => drop(w.id) }, "\u0414\u0430, \u0443\u0434\u0430\u043B\u0438\u0442\u044C"))) :
                                React.createElement("div", { className: "vas-portfolio-actions" },
                                    React.createElement("button", { type: "button", className: "outline", disabled: busy, onClick: () => { setEdit(w); setRemove(null); say(''); warn(''); } }, "\u0418\u0437\u043C\u0435\u043D\u0438\u0442\u044C"),
                                    React.createElement("button", { type: "button", className: "outline", disabled: busy, onClick: () => { setRemove(w.id); say(''); warn(''); } }, "\u0423\u0434\u0430\u043B\u0438\u0442\u044C")))))))));
}
// Only renders the control and confirmation. Authorization and archive checks belong to the server.
const vasDeleteTypes = {
    salon: { object: 'салон', label: 'Салон', action: 'Салон исчезнет из онлайн-записи. Его хосты, сотрудники и мастера больше не смогут войти в свои кабинеты.', kept: 'История визитов, оценки и аккаунты клиентов сохранятся.', block: 'Удаление недоступно, пока в салоне есть будущие записи или идёт визит.' },
    host: { object: 'хоста', label: 'Хост салона', action: 'Хост потеряет доступ к управлению своим салоном. Сам салон продолжит работу.', kept: 'Сотрудники, специалисты, записи и оценки сохранятся.' },
    service: { object: 'услугу', label: 'Услуга салона', action: 'Услуга исчезнет из каталога, выбрать её для новой записи будет нельзя.', kept: 'В прежних визитах название и стоимость услуги сохранятся.', block: 'Удаление недоступно, пока у услуги есть будущие записи или идёт визит.' },
    master: { object: 'мастера', label: 'Профиль мастера', action: 'Специалист исчезнет из каталога, и вход в его кабинет будет закрыт.', kept: 'Прежние визиты и оценки сохранятся.', block: 'Удаление недоступно, пока у мастера есть будущие записи или идёт визит.' },
    employee: { object: 'сотрудника', label: 'Сотрудник', action: 'Сотрудник потеряет доступ к кабинету салона. Расписание и доступ остальных сотрудников не изменятся.', kept: 'История визитов и оценки сохранятся.' },
    client: { object: 'клиента', label: 'Клиент', action: 'Клиент больше не сможет войти в этот аккаунт.', kept: 'История визитов и оценки сохранятся.', block: 'Удаление недоступно, пока у клиента есть будущие записи или идёт визит.' },
    masterAccount: { object: 'аккаунт мастера', label: 'Аккаунт мастера', action: 'Вход по этому аккаунту будет закрыт. Профиль мастера останется в салоне. Это не меняет доступность записи к мастеру.', kept: 'Назначенные процедуры, история визитов и оценки сохранятся.' }
};
function DeleteAction({ type, name, onClick }) {
    const meta = vasDeleteTypes[type];
    if (!meta)
        return null;
    const title = 'Удалить ' + meta.object + ': ' + name;
    return React.createElement("button", { type: "button", className: "vas-delete-action", "aria-label": title, title: title, onClick: onClick },
        React.createElement(Icon, { name: "bin", size: 18 }));
}
function DeleteConfirm({ type, name, detail, close, onConfirm }) {
    const meta = vasDeleteTypes[type], id = React.useId(), modal = useRef(null), cancel = useRef(null), pending = useRef(false);
    const [busy, wait] = useState(false), [error, warn] = useState('');
    useEffect(() => {
        const node = modal.current, trigger = document.activeElement;
        if (!node)
            return;
        node.showModal();
        cancel.current?.focus();
        return () => {
            node.close();
            queueMicrotask(() => {
                if (trigger?.isConnected) {
                    trigger.focus();
                    return;
                }
                // When the deleted row disappears, return keyboard users to the active list tab.
                if (!document.activeElement || document.activeElement === document.body)
                    document.querySelector?.('.dashboard .tabs .current')?.focus();
            });
        };
    }, []);
    if (!meta)
        return null;
    function dismiss() { if (!pending.current)
        close(); }
    async function submit() {
        if (pending.current)
            return;
        pending.current = true;
        wait(true);
        warn('');
        try {
            await onConfirm();
            close();
        }
        catch (e) {
            pending.current = false;
            wait(false);
            warn(e?.message || 'Не удалось удалить. Попробуйте ещё раз.');
        }
    }
    return React.createElement("dialog", { ref: modal, className: "vas-delete-dialog", "aria-labelledby": id + '-title', "aria-describedby": id + '-record ' + id + '-effect ' + id + '-kept' + (meta.block ? ' ' + id + '-block' : ''), onCancel: e => { e.preventDefault(); dismiss(); }, onClick: e => { if (e.target === modal.current)
            dismiss(); } },
        React.createElement("div", { className: "sheet" },
            React.createElement("div", { className: "headline" },
                React.createElement("h2", { id: id + '-title' },
                    "\u0423\u0434\u0430\u043B\u0438\u0442\u044C ",
                    meta.object,
                    "?"),
                React.createElement("button", { type: "button", className: "tool", "aria-label": "\u0417\u0430\u043A\u0440\u044B\u0442\u044C", disabled: busy, onClick: dismiss },
                    React.createElement(Icon, { name: "close", size: 19 }))),
            React.createElement("div", { id: id + '-record', className: "vas-delete-record" },
                React.createElement("span", { className: "vas-delete-icon", "aria-hidden": "true" },
                    React.createElement(Icon, { name: "bin", size: 20 })),
                React.createElement("div", null,
                    React.createElement("span", { className: "vas-delete-label" }, meta.label),
                    React.createElement("strong", null, name),
                    detail && detail !== name && React.createElement("small", null, detail))),
            React.createElement("p", { className: "vas-delete-text", id: id + '-effect' }, meta.action),
            React.createElement("p", { className: "vas-delete-kept", id: id + '-kept' }, meta.kept),
            meta.block && React.createElement("p", { className: "vas-delete-limit", id: id + '-block' }, meta.block),
            error && React.createElement("div", { role: "alert", className: "vas-delete-error" }, error),
            React.createElement("div", { className: "vas-delete-actions", "aria-busy": busy },
                React.createElement("button", { type: "button", ref: cancel, className: "outline", disabled: busy, onClick: dismiss }, "\u041E\u0442\u043C\u0435\u043D\u0430"),
                React.createElement("button", { type: "button", className: "vas-delete-submit", disabled: busy, onClick: submit }, busy ? 'Удаляем…' : 'Удалить'))));
}
/** A previous visit is only a shortcut to selection, never an appointment. */
function repeatableSelection(data) {
    const suggestion = data.repeatSuggestion;
    if (data.user?.role !== 'client' || !suggestion?.items?.length)
        return null;
    const lines = suggestion.items.map(({ service, master }) => {
        const currentService = byId(data.services, service);
        const currentMaster = byId(data.masters, master);
        const rate = currentMaster?.rates?.[service];
        if (!currentService || !currentMaster || !rate || !Number.isFinite(rate.price) || !(rate.min > 0))
            return null;
        return { service, master, name: currentService.name, who: currentMaster.name, price: rate.price, min: rate.min };
    });
    return lines.every(Boolean) ? lines : null;
}
function RepeatVisitCard({ data, onPick }) {
    const lines = repeatableSelection(data);
    if (!lines || typeof onPick !== 'function')
        return null;
    const names = unique(lines.map(x => x.who)).join(', ');
    return React.createElement("section", { className: "vas-repeat-card", "aria-label": "\u041F\u043E\u0432\u0442\u043E\u0440\u043D\u0430\u044F \u0437\u0430\u043F\u0438\u0441\u044C" },
        React.createElement("div", { className: "vas-repeat-card__main" },
            React.createElement("small", null, "\u0412\u0430\u0448 \u043F\u0440\u043E\u0448\u043B\u044B\u0439 \u0432\u0438\u0437\u0438\u0442"),
            React.createElement("strong", null, lines.map(x => x.name).join(' + ')),
            React.createElement("span", null,
                names,
                " \u00B7 ",
                cost(sum(lines, 'price')),
                " \u00B7 ",
                duration(sum(lines, 'min')))),
        React.createElement("button", { type: "button", className: "vas-repeat-action", onClick: () => onPick(lines) },
            "\u041F\u043E\u0432\u0442\u043E\u0440\u0438\u0442\u044C \u0437\u0430\u043F\u0438\u0441\u044C ",
            React.createElement(Icon, { name: "next", size: 15 })));
}
function isExtraTime(rows, day, start) {
    return Array.isArray(rows) && rows.some(slot => slot.day === day && slot.start === start);
}
function ExtraTimeNote({ group = false }) {
    return React.createElement("p", { className: "vas-extra-note" },
        React.createElement(Icon, { name: "clock", size: 16 }),
        React.createElement("span", null,
            React.createElement("b", null, "\u0414\u043E\u043F\u043E\u043B\u043D\u0438\u0442\u0435\u043B\u044C\u043D\u043E\u0435 \u0432\u0440\u0435\u043C\u044F."),
            " ",
            group ? 'Вариант включает приём за пределами обычной смены.' : 'Мастер открыл время за пределами обычной смены.'));
}
/** Extra hours are a one-date opt-in; regular weekly shifts remain unchanged. */
function upcomingOvertime(windows, today) {
    const lastDay = addDays(today.date, 34);
    return windows.filter(w => w && typeof w.day === 'string' && w.day >= today.date && w.day <= lastDay &&
        Number.isInteger(w.start) && Number.isInteger(w.end) && w.start >= 0 && w.end <= 1440 && w.start < w.end &&
        (w.day !== today.date || w.end > today.minute)).sort((a, b) => a.day.localeCompare(b.day));
}
function OvertimeControl({ master, salon, today, refresh }) {
    const [opened, open] = useState(false), [notice, say] = useState('');
    if (!master || !salon || !today?.date || master.active === false || !Array.isArray(master.overtime))
        return null;
    const windows = upcomingOvertime(master.overtime, today);
    return React.createElement("div", { className: "vas-extra-control" },
        React.createElement("button", { type: "button", className: "vas-extra-trigger", "aria-haspopup": "dialog", "aria-label": 'Дополнительные часы: ' + master.name, onClick: () => { say(''); open(true); } },
            React.createElement(Icon, { name: "clock", size: 16 }),
            "\u0414\u043E\u043F\u043E\u043B\u043D\u0438\u0442\u0435\u043B\u044C\u043D\u044B\u0435 \u0447\u0430\u0441\u044B",
            windows.length > 0 && React.createElement("b", null, windows.length)),
        notice && React.createElement("p", { role: "status" }, notice),
        opened && React.createElement(OvertimeEditor, { windows: windows, master: master, salon: salon, today: today, refresh: refresh, close: () => open(false), saved: msg => { open(false); say(msg); } }));
}
function OvertimeEditor({ windows, master, salon, today, refresh, close, saved }) {
    const regular = uiWeek(master, salon);
    function shiftEnd(day) {
        const shift = regular.find(s => s.weekday === dayOf(day) && s.work);
        return shift ? Math.min(shift.end, salon.close ?? shift.end) : null;
    }
    function lengths(day) {
        const start = shiftEnd(day);
        return start === null ? [] : [15, 30, 45, 60, 75, 90, 105, 120].filter(n => start + n <= 1440 && (day !== today.date || start + n > today.minute));
    }
    const dates = Array.from({ length: 35 }, (_, i) => addDays(today.date, i)).filter(d => lengths(d).length || windows.some(w => w.day === d));
    const [day, changeDay] = useState(dates[0] || ''), [edited, changeMinutes] = useState(null);
    const [busy, wait] = useState(false), [error, warn] = useState(''), lock = useRef(false);
    const exists = windows.find(w => w.day === day), start = shiftEnd(day), choices = lengths(day);
    const desired = edited ?? (exists ? exists.end - exists.start : (choices.includes(60) ? 60 : choices[0]));
    function pick(value) { changeDay(value); changeMinutes(null); warn(''); }
    async function save(n) {
        if (lock.current || !day || (n === 0 ? !exists : !choices.includes(n)))
            return;
        lock.current = true;
        wait(true);
        warn('');
        try {
            const latest = await request('overtime', { slug: salon.id, master: master.id, day, extraMinutes: n });
            refresh(latest);
            saved(n ? 'Открыто для записи: ' + prettyDate(day) + ' · ' + clock(start) + '–' + clock(start + n) + '.' : 'Дополнительные часы на ' + prettyDate(day) + ' закрыты.');
        }
        catch (e) {
            warn(e.message || 'Не удалось изменить часы. Попробуйте ещё раз.');
        }
        finally {
            lock.current = false;
            wait(false);
        }
    }
    return React.createElement(Modal, { title: "\u0414\u043E\u043F\u043E\u043B\u043D\u0438\u0442\u0435\u043B\u044C\u043D\u044B\u0435 \u0447\u0430\u0441\u044B", close: () => !lock.current && close() },
        React.createElement("section", { className: "vas-extra-editor", "aria-busy": busy },
            React.createElement("p", { className: "vas-extra-intro" },
                React.createElement("strong", null, master.name),
                " \u00B7 ",
                salon.name),
            React.createElement("p", null, "\u041E\u0442\u043A\u0440\u043E\u0439\u0442\u0435 \u043F\u0440\u0438\u0451\u043C \u043F\u043E\u0441\u043B\u0435 \u0441\u043C\u0435\u043D\u044B \u043D\u0430 \u0432\u044B\u0431\u0440\u0430\u043D\u043D\u0443\u044E \u0434\u0430\u0442\u0443. \u041D\u0435\u0434\u0435\u043B\u044C\u043D\u044B\u0439 \u0433\u0440\u0430\u0444\u0438\u043A \u043D\u0435 \u0438\u0437\u043C\u0435\u043D\u0438\u0442\u0441\u044F."),
            windows.length > 0 && React.createElement("div", { className: "vas-extra-published" },
                React.createElement("b", null, "\u0423\u0436\u0435 \u043E\u0442\u043A\u0440\u044B\u0442\u043E"),
                React.createElement("div", null, windows.map(w => React.createElement("button", { type: "button", key: w.day, disabled: busy, onClick: () => pick(w.day), "aria-pressed": day === w.day },
                    prettyDate(w.day, { day: 'numeric', month: 'short' }),
                    " \u00B7 ",
                    clock(w.start),
                    "\u2013",
                    clock(w.end))))),
            dates.length > 0 ? React.createElement("form", { className: "form", onSubmit: e => { e.preventDefault(); save(desired); } },
                React.createElement("div", { className: "vas-extra-fields" },
                    React.createElement("label", null,
                        "\u0420\u0430\u0431\u043E\u0447\u0438\u0439 \u0434\u0435\u043D\u044C",
                        React.createElement("select", { "aria-label": "\u0420\u0430\u0431\u043E\u0447\u0438\u0439 \u0434\u0435\u043D\u044C", value: day, disabled: busy, onChange: e => pick(e.target.value) }, dates.map(d => React.createElement("option", { key: d, value: d }, prettyDate(d))))),
                    React.createElement("label", null,
                        "\u041F\u043E\u0441\u043B\u0435 \u0441\u043C\u0435\u043D\u044B",
                        React.createElement("select", { "aria-label": "\u0414\u043B\u0438\u0442\u0435\u043B\u044C\u043D\u043E\u0441\u0442\u044C \u0434\u043E\u043F\u043E\u043B\u043D\u0438\u0442\u0435\u043B\u044C\u043D\u043E\u0433\u043E \u043F\u0440\u0438\u0451\u043C\u0430", value: desired ?? '', disabled: busy || !choices.length, onChange: e => { changeMinutes(Number(e.target.value)); warn(''); } }, choices.map(n => React.createElement("option", { key: n, value: n }, duration(n)))))),
                Number.isInteger(start) && choices.includes(desired) && React.createElement("div", { className: "vas-extra-preview" },
                    React.createElement(Icon, { name: "clock", size: 17 }),
                    React.createElement("span", null,
                        "\u0412\u0440\u0435\u043C\u044F \u0434\u043B\u044F \u0437\u0430\u043F\u0438\u0441\u0438 ",
                        React.createElement("strong", null,
                            clock(start),
                            "\u2013",
                            clock(start + desired),
                            " \u041C\u0421\u041A"))),
                error && React.createElement("div", { role: "alert" }, error),
                React.createElement("div", { className: "vas-extra-editor-actions" },
                    React.createElement("button", { type: "submit", className: "primary", disabled: busy || !choices.includes(desired) || (exists?.end - exists?.start === desired) }, busy ? 'Сохраняем…' : exists ? 'Изменить время' : 'Открыть для записи'),
                    exists && React.createElement("button", { type: "button", className: "outline", disabled: busy, onClick: () => save(0) }, "\u0417\u0430\u043A\u0440\u044B\u0442\u044C \u044D\u0442\u0438 \u0447\u0430\u0441\u044B"))) : React.createElement("p", { className: "notice" }, "\u0412 \u0431\u043B\u0438\u0436\u0430\u0439\u0448\u0438\u0435 35 \u0434\u043D\u0435\u0439 \u043D\u0435\u0442 \u0441\u043C\u0435\u043D, \u043F\u043E\u0441\u043B\u0435 \u043A\u043E\u0442\u043E\u0440\u044B\u0445 \u043C\u043E\u0436\u043D\u043E \u043E\u0442\u043A\u0440\u044B\u0442\u044C \u0434\u043E\u043F\u043E\u043B\u043D\u0438\u0442\u0435\u043B\u044C\u043D\u043E\u0435 \u0432\u0440\u0435\u043C\u044F.")));
}
const masterSortOptions = [
    { value: 'price', label: 'По цене' },
    { value: 'average', label: 'По рейтингу' },
    { value: 'punctuality', label: 'По пунктуальности' },
    { value: 'politeness', label: 'По вежливости' },
    { value: 'quality', label: 'По качеству работы' }
];
function choices(item, masters, sort = 'price') {
    const byPrice = (a, b) => a.rates[item.id].price - b.rates[item.id].price || a.rates[item.id].min - b.rates[item.id].min;
    return masters.filter(m => m.rates[item.id]).sort((a, b) => {
        if (sort !== 'price') {
            const av = a.rating?.[sort], bv = b.rating?.[sort];
            const ar = Number.isFinite(av) && a.rating.count > 0, br = Number.isFinite(bv) && b.rating.count > 0;
            if (ar !== br)
                return ar ? -1 : 1;
            if (ar && av !== bv)
                return bv - av;
        }
        return byPrice(a, b);
    });
}
function Services({ data, items, update, cat, setCat, onRepeat }) {
    const [query, search] = useState(null);
    const { services, masters } = data;
    const cats = unique(services.map(s => s.category));
    const current = cats.includes(cat) ? cat : cats[0];
    const found = services.filter(s => query === null ? s.category === current : (s.name + ' ' + s.category).toLowerCase().includes(query.trim().toLowerCase()));
    return React.createElement(React.Fragment, null,
        React.createElement("div", { className: "headline" }, query === null ? React.createElement(React.Fragment, null,
            React.createElement("h1", null, "\u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u0443\u0441\u043B\u0443\u0433\u0438"),
            React.createElement(Tool, { name: "search", label: "\u041F\u043E\u0438\u0441\u043A \u0443\u0441\u043B\u0443\u0433", size: 23, onClick: () => search('') })) : React.createElement(React.Fragment, null,
            React.createElement("input", { autoFocus: true, className: "searchInput", "aria-label": "\u041F\u043E\u0438\u0441\u043A \u0443\u0441\u043B\u0443\u0433", placeholder: "\u041F\u043E\u0438\u0441\u043A \u043F\u043E \u0432\u0441\u0435\u043C \u0443\u0441\u043B\u0443\u0433\u0430\u043C", value: query, onChange: e => search(e.target.value), onKeyDown: e => e.key === 'Escape' && search(null) }),
            React.createElement(Tool, { name: "close", label: "\u0417\u0430\u043A\u0440\u044B\u0442\u044C \u043F\u043E\u0438\u0441\u043A", onClick: () => search(null) }))),
        query === null && React.createElement(Tabs, { list: cats, value: current, select: setCat, counts: Object.fromEntries(cats.map(c => [c, items.filter(x => byId(services, x.service)?.category === c).length])) }),
        React.createElement("div", { className: "list scroll", key: current },
            !items.length && query === null && React.createElement(RepeatVisitCard, { data: data, onPick: onRepeat }),
            found.map(s => {
                const pool = choices(s, masters), chosen = items.find(i => i.service === s.id), first = pool[0];
                if (!first)
                    return null;
                const base = chosen || first.rates[s.id];
                const variable = !chosen && pool.some(m => m.rates[s.id].price !== base.price);
                const times = chosen ? [chosen.min] : pool.map(m => m.rates[s.id].min), min = Math.min(...times);
                return React.createElement("button", { className: cx('service', chosen && 'selected'), "aria-pressed": !!chosen, key: s.id, onClick: () => update(chosen ? items.filter(i => i !== chosen) : [...items, { service: s.id, master: first.id, ...base }]) },
                    React.createElement(ServiceIcon, { item: s }),
                    React.createElement("span", { className: "name" },
                        s.name,
                        React.createElement("small", null,
                            Math.max(...times) !== min ? 'от ' : '',
                            duration(min))),
                    React.createElement("span", { className: "price" },
                        variable ? 'от ' : '',
                        cost(base.price)),
                    React.createElement("span", { className: "add" },
                        React.createElement(Icon, { name: chosen ? 'check' : 'plus', size: 18 })));
            }),
            !found.length && React.createElement(Empty, null, query !== null ? 'Услуги не найдены' : 'В этом салоне пока нет доступных услуг.')));
}
function Masters({ items, data, update }) {
    const [opened, open] = useState(0), [sort, setSort] = useState('price');
    const remembered = repeatableSelection(data) || [];
    const criterion = vasRatingFields.find(([key]) => key === sort);
    function shift(i, j) {
        const next = [...items];
        [next[i], next[j]] = [next[j], next[i]];
        update(next);
        open(j);
    }
    return React.createElement(React.Fragment, null,
        React.createElement("div", { className: "vas-master-sorthead" },
            React.createElement("h1", null, "\u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u043C\u0430\u0441\u0442\u0435\u0440\u0430"),
            React.createElement("div", { className: "vas-master-sort" },
                React.createElement(FamilySelect, { label: "\u0421\u043E\u0440\u0442\u0438\u0440\u043E\u0432\u043A\u0430", ariaLabel: "\u0421\u043E\u0440\u0442\u0438\u0440\u043E\u0432\u043A\u0430 \u043C\u0430\u0441\u0442\u0435\u0440\u043E\u0432", value: sort, options: masterSortOptions, onChange: setSort }))),
        items.length > 1 && React.createElement("p", { className: "hint" }, "\u0423\u0441\u043B\u0443\u0433\u0438 \u0438\u0434\u0443\u0442 \u043F\u043E\u0434\u0440\u044F\u0434. \u041C\u043E\u0436\u043D\u043E \u043C\u0435\u043D\u044F\u0442\u044C \u043F\u043E\u0440\u044F\u0434\u043E\u043A \u0438 \u0432\u044B\u0431\u0438\u0440\u0430\u0442\u044C \u0440\u0430\u0437\u043D\u044B\u0445 \u043C\u0430\u0441\u0442\u0435\u0440\u043E\u0432."),
        React.createElement("div", { className: "scroll masters" }, items.map((item, i) => {
            const svc = byId(data.services, item.service);
            const master = byId(data.masters, item.master);
            const expanded = opened === i || items.length === 1;
            const defaultMasters = choices(svc, data.masters), ordered = sort === 'price' ? defaultMasters : choices(svc, data.masters, sort);
            return React.createElement("section", { key: item.service, className: "choice" },
                React.createElement("div", { className: "choiceHead" },
                    React.createElement("button", { "aria-expanded": expanded, onClick: () => open(expanded ? -1 : i) },
                        React.createElement("strong", null, svc.name),
                        !expanded && React.createElement("small", null,
                            master.name,
                            " \u00B7 ",
                            duration(item.min),
                            " \u00B7 ",
                            cost(item.price))),
                    items.length > 1 && React.createElement(React.Fragment, null,
                        React.createElement(Tool, { name: "up", label: "\u041F\u0435\u0440\u0435\u043C\u0435\u0441\u0442\u0438\u0442\u044C \u0432\u044B\u0448\u0435", onClick: () => shift(i, i - 1), disabled: !i }),
                        React.createElement(Tool, { name: "down", label: "\u041F\u0435\u0440\u0435\u043C\u0435\u0441\u0442\u0438\u0442\u044C \u043D\u0438\u0436\u0435", onClick: () => shift(i, i + 1), disabled: i === items.length - 1 }))),
                expanded && ordered.map(m => {
                    const rate = m.rates[svc.id], n = defaultMasters.findIndex(x => x.id === m.id);
                    return React.createElement("div", { key: m.id, className: "vas-master-choice-row" },
                        React.createElement("button", { type: "button", className: cx('master', master.id === m.id && 'picked'), "aria-pressed": master.id === m.id, onClick: () => {
                                update(items.map(x => x === item ? { ...x, master: m.id, ...rate } : x));
                                if (i < items.length - 1)
                                    open(i + 1);
                            } },
                            React.createElement("span", { className: 'avatar a' + n }, m.name.split(' ').slice(0, 2).map(s => s[0]).join('')),
                            React.createElement("span", { className: "name" },
                                m.name,
                                React.createElement("small", null, m.job),
                                remembered.some(x => x.service === svc.id && x.master === m.id) && React.createElement("small", { className: "vas-known-master" },
                                    React.createElement(Icon, { name: "check", size: 13 }),
                                    "\u0412\u044B \u0443\u0436\u0435 \u0431\u044B\u043B\u0438 \u0443 \u044D\u0442\u043E\u0433\u043E \u043C\u0430\u0441\u0442\u0435\u0440\u0430"),
                                React.createElement(RatingBadge, { rating: m.rating, label: "\u0420\u0435\u0439\u0442\u0438\u043D\u0433 \u0441\u043F\u0435\u0446\u0438\u0430\u043B\u0438\u0441\u0442\u0430", details: master.id === m.id }),
                                criterion && master.id !== m.id && React.createElement("small", { className: "vas-sort-score" },
                                    criterion[1],
                                    ": ",
                                    React.createElement("b", null, Number.isFinite(m.rating?.[sort]) && m.rating.count > 0 ? vasRatingValue.format(m.rating[sort]) : 'Нет оценки'))),
                            React.createElement("span", { className: "price" },
                                cost(rate.price),
                                React.createElement("small", null, duration(rate.min))),
                            React.createElement("i", { className: "radio" })),
                        React.createElement(PortfolioLink, { branch: data.salon.id, master: m }));
                }));
        })));
}
function Times({ slots, day, setDay, start, setStart, priority = [], overtimeSlots = [] }) {
    const dates = Object.keys(slots);
    const [week, move] = useState(Math.max(0, Math.floor(dates.indexOf(day) / 7)));
    const seven = dates.slice(week * 7, week * 7 + 7);
    const visible = seven.includes(day) ? day : seven.find(d => slots[d].length) || seven[0];
    const asExtra = n => isExtraTime(overtimeSlots, visible, n);
    const extra = (slots[visible] || []).filter(asExtra);
    function jump(w) {
        move(w);
        const days = dates.slice(w * 7, w * 7 + 7);
        setDay(days.find(d => slots[d].length) || days[0]);
        setStart(null);
    }
    function pickReleased(d, n) {
        const i = dates.indexOf(d);
        if (i < 0 || !slots[d]?.includes(n))
            return;
        move(Math.floor(i / 7));
        setDay(d);
        setStart(n);
    }
    return React.createElement(React.Fragment, null,
        React.createElement("h1", null, "\u0414\u0430\u0442\u0430 \u0438 \u0432\u0440\u0435\u043C\u044F"),
        React.createElement(ReleasedWindows, { windows: priority, overtimeSlots: overtimeSlots, onPick: pickReleased }),
        React.createElement("div", { className: "calendarHead" },
            React.createElement("b", null, prettyDate(visible, { month: 'long', year: 'numeric' })),
            React.createElement("span", null, "\u041C\u0421\u041A"),
            React.createElement(Tool, { name: "back", label: "\u041F\u0440\u0435\u0434\u044B\u0434\u0443\u0449\u0430\u044F \u043D\u0435\u0434\u0435\u043B\u044F", disabled: !week, onClick: () => jump(week - 1) }),
            React.createElement(Tool, { name: "next", label: "\u0421\u043B\u0435\u0434\u0443\u044E\u0449\u0430\u044F \u043D\u0435\u0434\u0435\u043B\u044F", disabled: week >= 4, onClick: () => jump(week + 1) })),
        React.createElement("div", { className: "days" }, seven.map(d => React.createElement("button", { key: d, title: prettyDate(d), disabled: !slots[d].length, className: d === visible ? 'current' : '', "aria-pressed": d === visible, onClick: () => { setDay(d); setStart(null); } },
            prettyDate(d, { weekday: 'short' }),
            React.createElement("b", null, Number(d.slice(-2)))))),
        React.createElement("div", { className: "scroll times", key: visible },
            [[0, 720, 'Утро'], [720, 1080, 'День'], [1080, 1440, 'Вечер']].map(([from, to, label]) => {
                const list = (slots[visible] || []).filter(x => x >= from && x < to && !asExtra(x));
                return list.length ? React.createElement("div", { key: label },
                    React.createElement("strong", null, label),
                    React.createElement("div", { className: "hours" }, list.map(n => React.createElement("button", { className: start === n ? 'current' : '', key: n, "aria-pressed": start === n, onClick: () => { setDay(visible); setStart(n); } }, clock(n))))) : null;
            }),
            extra.length > 0 && React.createElement("div", { className: "vas-extra-times" },
                React.createElement("strong", null, "\u0414\u043E\u043F\u043E\u043B\u043D\u0438\u0442\u0435\u043B\u044C\u043D\u043E\u0435 \u0432\u0440\u0435\u043C\u044F"),
                React.createElement("p", null, "\u041C\u0430\u0441\u0442\u0435\u0440 \u043E\u0442\u043A\u0440\u044B\u043B \u044D\u0442\u0438 \u0447\u0430\u0441\u044B \u043F\u043E\u0441\u043B\u0435 \u043E\u0431\u044B\u0447\u043D\u043E\u0439 \u0441\u043C\u0435\u043D\u044B."),
                React.createElement("div", { className: "hours" }, extra.map(n => React.createElement("button", { type: "button", key: n, className: start === n ? 'current' : '', "aria-label": clock(n) + ' · дополнительное время', "aria-pressed": start === n, onClick: () => { setDay(visible); setStart(n); } }, clock(n))))),
            !slots[visible]?.length && React.createElement(Empty, null, Object.values(slots).some(a => a.length) ? 'На этой неделе свободного времени нет. Выберите другую неделю.' : 'Нет общего времени на ближайшие 35 дней. Измените порядок услуг или выберите других мастеров.')));
}
function Visit({ v, actions, children }) {
    return React.createElement("article", { className: "visit" },
        React.createElement("strong", null,
            prettyDate(v.day),
            " \u00B7 ",
            intervals(v)),
        React.createElement("small", null,
            v.location.name,
            " \u00B7 ",
            v.location.address,
            v.upcoming && v.status ? ' · ' + v.status : ''),
        React.createElement(FamilyVisitNote, { v: v }),
        v.contact && React.createElement("p", null, v.contact),
        React.createElement(Details, { items: v.items, start: v.start }),
        React.createElement("div", { className: "flex" },
            React.createElement("b", null,
                cost(v.total),
                " \u00B7 ",
                duration(v.end - v.start)),
            v.cancelled ? (v.status || 'Отменена') : actions),
        children);
}
function History({ data, refresh, move, moveGroup, staff = false }) {
    const [tab, set] = useState('Предстоящие'), [cancel, pick] = useState(null), [error, warn] = useState('');
    const [finish, setFinish] = useState(null), [review, setReview] = useState(null), [busy, wait] = useState(false), [notice, say] = useState('');
    const [cancelGroup, askGroup] = useState(null);
    const entries = data.visits.filter(v => tab === 'Предстоящие' ? v.upcoming : !v.upcoming);
    if (tab !== 'Предстоящие')
        entries.reverse();
    function changeTab(next) { set(next); say(''); }
    function select(setter, value) { warn(''); say(''); setter(value); }
    async function change(action, v, close) {
        wait(true);
        warn('');
        try {
            refresh(await request(action, { id: v.id }));
            close(null);
            say(action === 'complete' ? 'Визит завершён. Теперь можно поставить оценки.' : action === 'groupCancel' ? 'Записи группы отменены.' : 'Запись отменена.');
        }
        catch (e) {
            warn(e.message);
        }
        finally {
            wait(false);
        }
    }
    async function submitReview(scores) {
        refresh(await request('review', { id: review.visit, master: review.master, ...scores }));
        say('Оценка сохранена.');
    }
    function status(v) {
        if (v.upcoming && v.group) {
            const inGroup = data.visits.filter(x => x.group?.id === v.group.id);
            const active = inGroup.filter(x => x.upcoming && !x.cancelled).sort((a, b) => a.group.index - b.group.index);
            // Only the owner sees group actions; each professional acts on their own visit.
            const ownerHere = data.user?.role === 'client' && active[0]?.id === v.id;
            const whole = active.length === v.group.count && inGroup.length === v.group.count;
            return React.createElement("span", { className: "actions vas-family-history-actions" },
                React.createElement("button", { type: "button", className: "link", onClick: () => select(pick, v) }, "\u041E\u0442\u043C\u0435\u043D\u0438\u0442\u044C \u044D\u0442\u0443 \u0437\u0430\u043F\u0438\u0441\u044C"),
                ownerHere && whole && moveGroup && React.createElement("button", { type: "button", className: "link", onClick: () => moveGroup(v) }, "\u041F\u0435\u0440\u0435\u043D\u0435\u0441\u0442\u0438 \u0433\u0440\u0443\u043F\u043F\u0443"),
                ownerHere && active.length > 1 && React.createElement("button", { type: "button", className: "link", onClick: () => select(askGroup, { ...v, activeCount: active.length }) }, "\u041E\u0442\u043C\u0435\u043D\u0438\u0442\u044C \u0432\u0441\u044E \u0433\u0440\u0443\u043F\u043F\u0443"));
        }
        if (v.upcoming)
            return React.createElement("span", { className: "actions" },
                (!staff || data.user?.role === 'host') && typeof move === 'function' && React.createElement("button", { className: "link", onClick: () => move(v) }, "\u041F\u0435\u0440\u0435\u043D\u0435\u0441\u0442\u0438"),
                React.createElement("button", { className: "link", onClick: () => select(pick, v) }, "\u041E\u0442\u043C\u0435\u043D\u0438\u0442\u044C"));
        if (v.canComplete && staff)
            return React.createElement("button", { className: "outline", onClick: () => select(setFinish, v) }, "\u0417\u0430\u0432\u0435\u0440\u0448\u0438\u0442\u044C \u0432\u0438\u0437\u0438\u0442");
        if (v.completed)
            return React.createElement("span", { className: "vasVisitStatus" }, "\u0412\u0438\u0437\u0438\u0442 \u0437\u0430\u0432\u0435\u0440\u0448\u0451\u043D");
        if (v.day === data.today?.date && v.end > data.today.minute)
            return React.createElement("span", { className: "vasVisitStatus" }, "\u0418\u0434\u0451\u0442 \u0432\u0438\u0437\u0438\u0442");
        return React.createElement("span", { className: "vasVisitStatus" }, "\u0421\u0430\u043B\u043E\u043D \u0435\u0449\u0451 \u043D\u0435 \u043F\u043E\u0434\u0442\u0432\u0435\u0440\u0434\u0438\u043B \u0432\u0438\u0437\u0438\u0442");
    }
    return React.createElement(React.Fragment, null,
        React.createElement(Tabs, { list: ['Предстоящие', 'История'], value: tab, select: changeTab }),
        notice && React.createElement("p", { className: "notice", role: "status" }, notice),
        React.createElement("div", { className: "scroll history" },
            !entries.length && React.createElement(Empty, null, tab === 'Предстоящие' ? 'Нет предстоящих записей' : 'Здесь появятся прошедшие и отменённые записи.'),
            entries.map(v => React.createElement(Visit, { v: v, key: v.id, actions: status(v) },
                staff && v.clientRating && React.createElement(RatingBadge, { rating: v.clientRating, label: "\u0420\u0435\u0439\u0442\u0438\u043D\u0433 \u043A\u043B\u0438\u0435\u043D\u0442\u0430 \u0432 \u044D\u0442\u043E\u043C \u0441\u0430\u043B\u043E\u043D\u0435", details: true }),
                v.completed && !v.cancelled && Boolean(v.reviewTargets?.length) && React.createElement("div", { className: "vasVisitReviews" }, v.reviewTargets.map(t => React.createElement("div", { key: t.master, className: "vasVisitReview" },
                    React.createElement("span", null,
                        staff ? 'От мастера: ' : '',
                        t.name),
                    t.reviewed ? React.createElement("small", null, "\u041E\u0446\u0435\u043D\u043A\u0430 \u043E\u0441\u0442\u0430\u0432\u043B\u0435\u043D\u0430") : t.canReview && React.createElement("button", { type: "button", className: "outline", "aria-label": staff ? 'Оценить клиента от мастера ' + t.name : 'Оценить мастера ' + t.name, onClick: () => select(setReview, { visit: v.id, master: t.master, name: staff ? (v.clientName || 'Клиент') : t.name }) }, staff ? 'Оценить клиента' : 'Оценить мастера'))))))),
        cancelGroup && React.createElement(Modal, { title: "\u041E\u0442\u043C\u0435\u043D\u0438\u0442\u044C \u0432\u0441\u0435 \u0437\u0430\u043F\u0438\u0441\u0438 \u0433\u0440\u0443\u043F\u043F\u044B?", close: () => !busy && askGroup(null) },
            React.createElement("p", null,
                prettyDate(cancelGroup.day),
                " \u00B7 ",
                cancelGroup.location.name,
                ". \u041F\u0440\u0435\u0434\u0441\u0442\u043E\u044F\u0449\u0438\u0445 \u0437\u0430\u043F\u0438\u0441\u0435\u0439 \u043A \u043E\u0442\u043C\u0435\u043D\u0435: ",
                cancelGroup.activeCount,
                "."),
            error && React.createElement("div", { role: "alert" }, error),
            React.createElement("div", { className: "actions" },
                React.createElement("button", { type: "button", className: "outline", disabled: busy, onClick: () => askGroup(null) }, "\u041E\u0441\u0442\u0430\u0432\u0438\u0442\u044C \u0437\u0430\u043F\u0438\u0441\u0438"),
                React.createElement("button", { type: "button", className: "primary", disabled: busy, onClick: () => change('groupCancel', { id: cancelGroup.group.id }, askGroup) }, "\u0414\u0430, \u043E\u0442\u043C\u0435\u043D\u0438\u0442\u044C \u0432\u0441\u044E \u0433\u0440\u0443\u043F\u043F\u0443"))),
        cancel && React.createElement(Modal, { title: "\u041E\u0442\u043C\u0435\u043D\u0438\u0442\u044C \u0437\u0430\u043F\u0438\u0441\u044C?", close: () => !busy && pick(null) },
            React.createElement("p", null,
                prettyDate(cancel.day),
                " \u00B7 ",
                intervals(cancel),
                " \u00B7 ",
                cancel.location.name),
            cancel.group && React.createElement("p", null,
                "\u0411\u0443\u0434\u0435\u0442 \u043E\u0442\u043C\u0435\u043D\u0435\u043D\u0430 \u0442\u043E\u043B\u044C\u043A\u043E \u0437\u0430\u043F\u0438\u0441\u044C \u0443\u0447\u0430\u0441\u0442\u043D\u0438\u043A\u0430 \u00AB",
                cancel.group.label,
                "\u00BB. \u041E\u0441\u0442\u0430\u043B\u044C\u043D\u044B\u0435 \u0437\u0430\u043F\u0438\u0441\u0438 \u0433\u0440\u0443\u043F\u043F\u044B \u0441\u043E\u0445\u0440\u0430\u043D\u044F\u0442\u0441\u044F."),
            error && React.createElement("div", { role: "alert" }, error),
            React.createElement("div", { className: "actions" },
                React.createElement("button", { className: "outline", disabled: busy, onClick: () => pick(null) }, "\u041E\u0441\u0442\u0430\u0432\u0438\u0442\u044C"),
                React.createElement("button", { className: "primary", disabled: busy, onClick: () => change('cancel', cancel, pick) }, "\u0414\u0430, \u043E\u0442\u043C\u0435\u043D\u0438\u0442\u044C"))),
        finish && React.createElement(Modal, { title: "\u0417\u0430\u0432\u0435\u0440\u0448\u0438\u0442\u044C \u0432\u0438\u0437\u0438\u0442?", close: () => !busy && setFinish(null) },
            React.createElement("p", null,
                prettyDate(finish.day),
                " \u00B7 ",
                intervals(finish),
                " \u00B7 ",
                finish.clientName || 'Клиент'),
            React.createElement("p", null, "\u041F\u043E\u0434\u0442\u0432\u0435\u0440\u0434\u0438\u0442\u0435, \u0447\u0442\u043E \u0432\u0438\u0437\u0438\u0442 \u0441\u043E\u0441\u0442\u043E\u044F\u043B\u0441\u044F. \u041F\u043E\u0441\u043B\u0435 \u044D\u0442\u043E\u0433\u043E \u043A\u043B\u0438\u0435\u043D\u0442 \u0438 \u0441\u043F\u0435\u0446\u0438\u0430\u043B\u0438\u0441\u0442\u044B \u0441\u043C\u043E\u0433\u0443\u0442 \u043E\u0446\u0435\u043D\u0438\u0442\u044C \u0434\u0440\u0443\u0433 \u0434\u0440\u0443\u0433\u0430."),
            error && React.createElement("div", { role: "alert" }, error),
            React.createElement("div", { className: "actions" },
                React.createElement("button", { className: "outline", disabled: busy, onClick: () => setFinish(null) }, "\u041D\u0430\u0437\u0430\u0434"),
                React.createElement("button", { className: "primary", disabled: busy, onClick: () => change('complete', finish, setFinish) }, "\u041F\u043E\u0434\u0442\u0432\u0435\u0440\u0434\u0438\u0442\u044C"))),
        review && React.createElement(RatingForm, { kind: staff ? 'client' : 'master', name: review.name, close: () => setReview(null), onSubmit: submitReview }));
}
const familyModes = [['solo', 'Один'], ['family', 'Вместе'], ['child', 'С ребёнком']];
const personLabel = (mode, i) => mode === 'child' ? (i === 0 ? 'Родитель' : i === 1 ? 'Ребёнок' : 'Ребёнок ' + i) : (i === 0 ? 'Вы' : 'Участник ' + (i + 1));
const blankMember = () => ({ service: '', master: null });
function FamilyModes({ mode, onChange, disabled = false }) {
    return React.createElement("div", { className: "vas-family-modes", role: "group", "aria-label": "\u0424\u043E\u0440\u043C\u0430\u0442 \u0437\u0430\u043F\u0438\u0441\u0438" }, familyModes.map(([id, title]) => React.createElement("button", { type: "button", key: id, disabled: disabled, "aria-pressed": mode === id, className: id === mode ? 'selected' : '', onClick: () => onChange(id) }, title)));
}
function ReleasedWindows({ windows, onPick, overtimeSlots = [] }) {
    if (!windows?.length)
        return null;
    return React.createElement("div", { className: "vas-released" },
        React.createElement("strong", null, "\u041D\u0435\u0434\u0430\u0432\u043D\u043E \u043E\u0441\u0432\u043E\u0431\u043E\u0434\u0438\u043B\u043E\u0441\u044C"),
        React.createElement("div", null, windows.slice(0, 3).map(w => React.createElement("button", { type: "button", key: w.day + '-' + w.start, onClick: () => onPick(w.day, w.start) },
            prettyDate(w.day, { day: 'numeric', month: 'short' }),
            " \u00B7 ",
            clock(w.start),
            isExtraTime(overtimeSlots, w.day, w.start) && ' · после смены'))));
}
function FamilyTimeOptions({ options, start, onPick, extra = false }) {
    if (!options.length)
        return null;
    return React.createElement("div", { role: "group", "aria-label": extra ? 'Дополнительное время' : 'Время начала', className: "vas-family-times" }, options.map(o => React.createElement("button", { type: "button", key: o.start, "aria-pressed": start === o.start, "aria-label": extra ? clock(o.start) + ' · дополнительное время' : undefined, className: start === o.start ? 'current' : '', title: o.priority ? 'Недавно освободилось' : undefined, onClick: () => onPick(o.start) },
        clock(o.start),
        o.priority && React.createElement("i", { "aria-hidden": "true" }))));
}
function FamilyVisitNote({ v }) {
    return v.group ? React.createElement("small", { className: "vas-family-note" },
        React.createElement("b", null, v.group.mode === 'child' ? 'С ребёнком' : 'Семейная запись'),
        " \u00B7 ",
        v.group.label || personLabel(v.group.mode, v.group.index),
        " \u00B7 ",
        Number(v.group.index) + 1,
        " \u0438\u0437 ",
        v.group.count,
        v.ownerName ? ' · Владелец: ' + v.ownerName : '') : null;
}
function FamilyPlan({ option, mode, branch }) {
    return React.createElement("div", { className: "vas-family-plan" }, option.members.map((m, i) => React.createElement("div", { key: i },
        React.createElement("div", { className: "vas-family-plan-main" },
            React.createElement("div", { className: "vas-family-plan-title" },
                React.createElement("span", null, personLabel(mode, i)),
                React.createElement("b", null, m.name)),
            React.createElement("small", null, m.who),
            branch && React.createElement(PortfolioLink, { branch: branch, master: { id: m.master, name: m.who } })),
        React.createElement("div", { className: "vas-family-plan-meta" },
            React.createElement("b", null,
                clock(m.from),
                "\u2013",
                clock(m.to)),
            React.createElement("small", null, cost(m.price))))));
}
// Accessible, styled selection used only in the family flow; no changes to booking data.
function FamilySelect({ label, ariaLabel, value, options, onChange, disabled = false, placeholder }) {
    const id = React.useId(), trigger = useRef(null), menu = useRef(null), typed = useRef({ text: '', at: 0 });
    const [open, show] = useState(false), [active, focusOption] = useState(0), [position, place] = useState(null);
    const selected = options.findIndex(o => o.value === value), choice = options[selected];
    function close() { show(false); place(null); typed.current = { text: '', at: 0 }; }
    function start(index = selected >= 0 ? selected : 0) { if (!disabled && options.length) {
        focusOption(index);
        show(true);
    } }
    function choose(index) { const option = options[index]; if (option) {
        onChange(option.value);
        close();
        trigger.current?.focus({ preventScroll: true });
    } }
    function layout() {
        const r = trigger.current?.getBoundingClientRect();
        if (!r)
            return;
        const vw = window.innerWidth, vh = window.innerHeight, gap = 7, pad = 10;
        const availableBelow = vh - r.bottom - gap - pad, availableAbove = r.top - gap - pad;
        const maxWanted = Math.min(300, options.length * 43 + 12);
        const upward = availableBelow < Math.min(190, maxWanted) && availableAbove > availableBelow;
        const maxHeight = Math.max(55, Math.min(maxWanted, upward ? availableAbove : availableBelow));
        const width = Math.min(Math.max(r.width, Math.min(235, vw - 2 * pad)), vw - 2 * pad);
        place({ left: Math.max(pad, Math.min(r.left, vw - pad - width)), width, maxHeight, ...(upward ? { bottom: vh - r.top + gap } : { top: r.bottom + gap }) });
    }
    React.useLayoutEffect(() => {
        if (!open)
            return;
        if (disabled) {
            close();
            return;
        }
        const el = menu.current;
        layout();
        if (typeof el?.showPopover === 'function')
            try {
                el.showPopover();
            }
            catch { }
        const outside = e => { if (!trigger.current?.contains(e.target) && !menu.current?.contains(e.target))
            close(); };
        const scroll = e => { if (!menu.current?.contains(e.target)) {
            const r = trigger.current?.getBoundingClientRect();
            if (!r || r.bottom <= 0 || r.top >= window.innerHeight)
                close();
            else
                layout();
        } };
        document.addEventListener('pointerdown', outside, true);
        window.addEventListener('resize', layout);
        window.addEventListener('scroll', scroll, true);
        return () => { document.removeEventListener('pointerdown', outside, true); window.removeEventListener('resize', layout); window.removeEventListener('scroll', scroll, true); if (typeof el?.hidePopover === 'function')
            try {
                el.hidePopover();
            }
            catch { } };
    }, [open, disabled, options.length]);
    useEffect(() => { if (open && menu.current) {
        const box = menu.current, el = box.querySelector('[data-index="' + active + '"]');
        if (el) {
            const b = box.getBoundingClientRect(), r = el.getBoundingClientRect();
            if (r.top < b.top + 4)
                box.scrollTop -= b.top + 4 - r.top;
            else if (r.bottom > b.bottom - 4)
                box.scrollTop += r.bottom - (b.bottom - 4);
        }
    } }, [open, active]);
    function key(e) {
        const k = e.key;
        if (k === 'Tab') {
            if (open)
                close();
            return;
        }
        if (k === 'Escape' && open) {
            e.preventDefault();
            e.stopPropagation();
            close();
            return;
        }
        if (k === 'ArrowDown' || k === 'ArrowUp' || k === 'Home' || k === 'End') {
            e.preventDefault();
            const count = options.length;
            if (!count)
                return;
            if (!open) {
                start(k === 'Home' ? 0 : k === 'End' ? count - 1 : selected >= 0 ? selected : k === 'ArrowUp' ? count - 1 : 0);
                return;
            }
            focusOption(i => k === 'Home' ? 0 : k === 'End' ? count - 1 : Math.max(0, Math.min(count - 1, i + (k === 'ArrowDown' ? 1 : -1))));
            return;
        }
        if (k === 'Enter' || k === ' ') {
            e.preventDefault();
            if (open)
                choose(active);
            else
                start();
            return;
        }
        if (k.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && options.length) {
            const now = Date.now(), prefix = (now - typed.current.at > 850 ? '' : typed.current.text) + k.toLocaleLowerCase('ru');
            typed.current = { at: now, text: prefix };
            const match = options.findIndex(o => o.label.toLocaleLowerCase('ru').startsWith(prefix));
            if (match >= 0) {
                e.preventDefault();
                if (!open)
                    start(match);
                else
                    focusOption(match);
            }
        }
    }
    return React.createElement("div", { className: "vas-family-select-field" },
        React.createElement("span", { className: "vas-family-select-label" }, label),
        React.createElement("button", { ref: trigger, type: "button", role: "combobox", "aria-label": ariaLabel, "aria-haspopup": "listbox", "aria-expanded": open, "aria-controls": open ? id + '-list' : undefined, "aria-activedescendant": open ? id + '-option-' + active : undefined, disabled: disabled || !options.length, onClick: () => open ? close() : start(), onKeyDown: key, className: 'vas-family-select-trigger' + (choice ? '' : ' is-placeholder') + (open ? ' is-open' : '') },
            React.createElement("span", null, choice?.label || placeholder),
            React.createElement(Icon, { name: "down", size: 15 })),
        open && React.createElement("div", { ref: menu, id: id + '-list', role: "listbox", "aria-label": ariaLabel, popover: "manual", className: "vas-family-select-menu", style: position || { visibility: 'hidden' } }, options.map((option, i) => React.createElement("div", { key: option.value, id: id + '-option-' + i, role: "option", "aria-selected": value === option.value, "data-index": i, "data-value": option.value, className: 'vas-family-select-option' + (active === i ? ' is-active' : '') + (value === option.value ? ' is-selected' : ''), onMouseEnter: () => focusOption(i), onMouseDown: e => e.preventDefault(), onClick: () => choose(i) },
            React.createElement("div", null,
                React.createElement("span", null, option.label),
                option.detail && React.createElement("small", null, option.detail)),
            value === option.value && React.createElement(Icon, { name: "check", size: 16 })))));
}
function FamilyBooking({ mode, changeMode, data, refresh, history, back, existing, draft, message }) {
    const child = mode === 'child', initialVisits = existing?.visits, editing = !!initialVisits;
    const salon = editing ? existing.catalog.salon : data.salon;
    const catalog = editing ? existing.catalog : data;
    const initialDraft = !editing && draft?.mode === mode ? draft : null;
    const [members, assign] = useState(() => {
        if (editing)
            return initialVisits.map(v => ({ service: v.items[0].service, master: v.items[0].master }));
        if (!initialDraft)
            return Array.from({ length: 2 }, blankMember);
        return initialDraft.members.map((row, i) => {
            const svc = byId(catalog.services, row.service);
            if (!svc || (child && !!svc.childEligible !== (i > 0)) || !catalog.masters.some(m => m.rates[svc.id]))
                return blankMember();
            return { service: svc.id, master: byId(catalog.masters, row.master)?.rates[svc.id] ? row.master : null };
        });
    });
    const [together, parallel] = useState(editing ? initialVisits[0].group.together : initialDraft?.together ?? true);
    const [stage, go] = useState(1), [result, store] = useState(null), [day, chooseDay] = useState(''), [start, chooseStart] = useState(null);
    const [auth, show] = useState(null), [after, setAfter] = useState(false), [busy, wait] = useState(false), [error, warn] = useState('');
    const [confirmed, finish] = useState([]), pending = useRef(false);
    const eligible = (i) => catalog.services.filter(s => (!child || (i > 0 ? !!s.childEligible : !s.childEligible)) && catalog.masters.some(m => m.rates[s.id]));
    const masterList = (svc) => catalog.masters.filter(m => m.rates[svc]);
    const ready = members.every((m, i) => eligible(i).some(s => s.id === m.service) && (!m.master || masterList(m.service).some(x => x.id === m.master)));
    const repeated = together && members.some((m, i) => m.master && members.slice(0, i).some(other => other.master === m.master));
    const selected = result?.options?.[day]?.find(o => o.start === start);
    const optionsToday = result?.options?.[day] || [];
    const extraOption = o => o?.overtime === true || isExtraTime(result?.overtimeSlots, day, o?.start);
    const regularOptions = optionsToday.filter(o => !extraOption(o)), extraOptions = optionsToday.filter(extraOption);
    const days = Object.keys(result?.options || {}).filter(d => result.options[d].length).sort();
    const scope = { slug: salon.id, mode, together, members, ...(editing ? { id: initialVisits[0].group.id } : {}) };
    function pick(d, n) { chooseDay(d); chooseStart(n); }
    function setMember(i, patch) { warn(''); assign(list => list.map((m, j) => j === i ? { ...m, ...patch } : m)); }
    function resize(n) { warn(''); assign(list => Array.from({ length: n }, (_, i) => list[i] || blankMember())); }
    async function fetchOptions(message = '', desired = null, review = false) {
        const d = await request('groupSlots', scope);
        const exact = desired && d.options?.[desired.day]?.find(o => o.start === desired.start);
        const sameDay = desired && d.options?.[desired.day]?.[0];
        const preferred = exact ? desired : sameDay ? { day: desired.day, start: sameDay.start } : d.prioritySlots?.[0] || d.nearest;
        store(d);
        pick(preferred?.day || '', preferred?.start ?? null);
        go(review && exact ? 3 : 2);
        warn(desired && desired.start !== null && !exact ? 'Выбранное время больше недоступно. Проверьте новые варианты.' : message);
    }
    useEffect(() => {
        if (!initialDraft || initialDraft.step !== 2)
            return;
        if (!ready || repeated) {
            warn('Состав услуг изменился. Проверьте выбор участников.');
            return;
        }
        pending.current = true;
        wait(true);
        fetchOptions('', initialDraft, true).catch(e => warn(e.message)).finally(() => { pending.current = false; wait(false); });
    }, []);
    function rememberDraft() {
        if (!editing)
            saveActivationDraft(salon.id, { mode, members, together, step: stage, day, start });
    }
    async function logged(d) {
        show(null);
        refresh(d);
        if (after && d.user?.role === 'client') {
            pending.current = true;
            wait(true);
            try {
                await fetchOptions('', { day, start }, true);
            }
            catch (e) {
                go(1);
                warn(e.message);
            }
            finally {
                pending.current = false;
                wait(false);
            }
        }
    }
    async function search() {
        if (pending.current || !ready || repeated)
            return;
        pending.current = true;
        wait(true);
        warn('');
        try {
            await fetchOptions();
        }
        catch (e) {
            warn(e.message);
        }
        finally {
            pending.current = false;
            wait(false);
        }
    }
    async function book() {
        if (pending.current || !selected)
            return;
        pending.current = true;
        wait(true);
        warn('');
        try {
            const latest = await request('groupBook', { ...scope, day, start, selection: selected.members });
            const visits = latest.confirmedVisits.map(id => byId(latest.visits, id)).filter(Boolean);
            popActivationDraft(salon.id);
            finish(visits);
            refresh(latest);
            go(4);
        }
        catch (e) {
            if (e.status === 409) {
                try {
                    await fetchOptions('Этот вариант изменился. Выберите другое свободное время.');
                }
                catch (next) {
                    go(1);
                    warn(next.message);
                }
            }
            else if (e.status === 401) {
                show('login');
                setAfter(true);
                warn('Войдите снова, чтобы подтвердить запись.');
            }
            else
                warn(e.message);
        }
        finally {
            pending.current = false;
            wait(false);
        }
    }
    function pageBack() {
        warn('');
        if (stage === 2) {
            editing ? back() : go(1);
        }
        else if (stage === 3)
            go(2);
        else
            back();
    }
    function login(advance) { setAfter(advance); show('login'); }
    function review() { data.user ? go(3) : login(true); }
    const account = React.createElement("button", { className: "account", disabled: busy, onClick: () => data.user ? history() : login(false) },
        React.createElement(Icon, { name: data.user ? 'calendar' : 'user', size: 18 }),
        data.user ? 'Мои записи' : 'Войти');
    return React.createElement("main", { className: "booking vas-family-book" },
        React.createElement(Brand, { salon: salon, account: account }),
        React.createElement("div", { className: "panel" },
            React.createElement("div", { className: "top" },
                React.createElement("div", { className: "progress" },
                    stage < 4 && React.createElement(Tool, { name: "back", label: "\u041D\u0430\u0437\u0430\u0434", onClick: pageBack, disabled: busy }),
                    React.createElement("span", null, stage === 4 ? 'Готово' : (editing ? 'Перенос' : 'Шаг') + ' ' + stage + ' из 3')),
                stage !== 4 && account),
            message && stage < 4 && React.createElement("p", { className: "vas-activation-message", role: "status" }, message),
            stage === 1 && !editing && React.createElement(FamilyModes, { mode: mode, onChange: changeMode, disabled: busy }),
            stage === 1 && React.createElement(React.Fragment, null,
                React.createElement("div", { className: "vas-family-heading" },
                    React.createElement("h1", null, editing ? 'Перенести группу' : child ? 'Запись с ребёнком' : 'Запись вместе'),
                    React.createElement("p", null, editing ? 'Участники и услуги не изменятся.' : child ? 'Подберём разных мастеров на одно время.' : 'Один аккаунт, до пяти человек.')),
                React.createElement("div", { className: "scroll vas-family-form" },
                    !child && !editing && React.createElement("div", { className: "vas-family-controls" },
                        React.createElement("label", { className: "vas-family-count vas-family-slider" },
                            React.createElement("span", { className: "vas-family-count-label" },
                                "\u0427\u0435\u043B\u043E\u0432\u0435\u043A ",
                                React.createElement("strong", { "aria-hidden": "true" }, members.length)),
                            React.createElement("input", { type: "range", min: "2", max: "5", step: "1", disabled: busy, "aria-label": "\u041A\u043E\u043B\u0438\u0447\u0435\u0441\u0442\u0432\u043E \u0443\u0447\u0430\u0441\u0442\u043D\u0438\u043A\u043E\u0432", "aria-valuetext": members.length + (members.length === 5 ? ' человек' : ' человека'), value: members.length, style: { '--count-progress': ((members.length - 2) / 3 * 100) + '%' }, onChange: e => resize(Number(e.target.value)) }),
                            React.createElement("span", { className: "vas-family-range-labels", "aria-hidden": "true" }, [2, 3, 4, 5].map(n => React.createElement("span", { key: n, className: n === members.length ? 'current' : '' }, n)))),
                        React.createElement("label", { className: "vas-family-together" },
                            React.createElement("span", null,
                                "\u0412 \u043E\u0434\u043D\u043E \u0432\u0440\u0435\u043C\u044F",
                                React.createElement("small", null, together ? 'Разные мастера' : 'По очереди в один день')),
                            React.createElement("input", { type: "checkbox", disabled: busy, checked: together, onChange: e => { parallel(e.target.checked); warn(''); } }))),
                    React.createElement("div", { className: "vas-family-members" }, members.map((m, i) => React.createElement("fieldset", { key: i, className: "vas-family-member", disabled: busy || editing },
                        React.createElement("legend", null, personLabel(mode, i)),
                        React.createElement(FamilySelect, { label: "\u0423\u0441\u043B\u0443\u0433\u0430", ariaLabel: 'Услуга: ' + personLabel(mode, i), value: m.service, disabled: busy || editing, placeholder: "\u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u0443\u0441\u043B\u0443\u0433\u0443", options: eligible(i).map(s => ({ value: s.id, label: s.name, detail: s.category })), onChange: v => setMember(i, { service: v, master: null }) }),
                        React.createElement(FamilySelect, { label: "\u041C\u0430\u0441\u0442\u0435\u0440", ariaLabel: 'Мастер: ' + personLabel(mode, i), value: m.master || '', disabled: busy || editing || !m.service, placeholder: "\u041F\u043E\u0434\u043E\u0431\u0440\u0430\u0442\u044C \u0430\u0432\u0442\u043E\u043C\u0430\u0442\u0438\u0447\u0435\u0441\u043A\u0438", options: [{ value: '', label: 'Подобрать автоматически', detail: 'Выберем свободного мастера' }, ...masterList(m.service).map(p => ({ value: p.id, label: p.name, detail: cost(p.rates[m.service].price) + ' · ' + duration(p.rates[m.service].min) }))], onChange: v => setMember(i, { master: v || null }) }),
                        m.master && !editing && React.createElement("div", { className: "vas-family-portfolio" },
                            React.createElement(PortfolioLink, { branch: salon.id, master: byId(catalog.masters, m.master), disabled: busy })),
                        child && i > 0 && !eligible(i).length && React.createElement("p", { className: "vas-family-explain" }, "\u0421\u0435\u0439\u0447\u0430\u0441 \u0432 \u044D\u0442\u043E\u043C \u0444\u0438\u043B\u0438\u0430\u043B\u0435 \u043D\u0435\u0442 \u0434\u0435\u0442\u0441\u043A\u043E\u0439 \u0443\u0441\u043B\u0443\u0433\u0438 \u0434\u043B\u044F \u043E\u043D\u043B\u0430\u0439\u043D-\u0437\u0430\u043F\u0438\u0441\u0438.")))),
                    child && !editing && React.createElement("div", { className: "vas-family-kids-actions" },
                        React.createElement("button", { type: "button", className: "vas-family-add-child", disabled: busy || members.length >= 5, onClick: () => resize(members.length + 1) },
                            React.createElement(Icon, { name: "plus", size: 17 }),
                            "\u0414\u043E\u0431\u0430\u0432\u0438\u0442\u044C \u0440\u0435\u0431\u0451\u043D\u043A\u0430"),
                        members.length > 2 && React.createElement("button", { type: "button", className: "vas-family-remove-child", disabled: busy, onClick: () => resize(members.length - 1) }, "\u0423\u0431\u0440\u0430\u0442\u044C \u043F\u043E\u0441\u043B\u0435\u0434\u043D\u0435\u0433\u043E")),
                    editing && !ready && React.createElement("p", { className: "notice" }, "\u0423\u0441\u043B\u0443\u0433\u0430 \u0438\u043B\u0438 \u043C\u0430\u0441\u0442\u0435\u0440 \u0438\u0437 \u044D\u0442\u043E\u0439 \u0433\u0440\u0443\u043F\u043F\u044B \u0431\u043E\u043B\u044C\u0448\u0435 \u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u043D\u044B. \u041F\u0435\u0440\u0435\u043D\u0435\u0441\u0442\u0438 \u0432\u0441\u0435 \u0437\u0430\u043F\u0438\u0441\u0438 \u0432\u043C\u0435\u0441\u0442\u0435 \u043D\u0435 \u043F\u043E\u043B\u0443\u0447\u0438\u0442\u0441\u044F."),
                    repeated && React.createElement("p", { className: "notice", role: "status" }, "\u0414\u043B\u044F \u043E\u0434\u043D\u043E\u0432\u0440\u0435\u043C\u0435\u043D\u043D\u043E\u0433\u043E \u043D\u0430\u0447\u0430\u043B\u0430 \u043D\u0443\u0436\u043D\u044B \u0440\u0430\u0437\u043D\u044B\u0435 \u043C\u0430\u0441\u0442\u0435\u0440\u0430. \u0418\u0437\u043C\u0435\u043D\u0438\u0442\u0435 \u0432\u044B\u0431\u043E\u0440 \u0438\u043B\u0438 \u0432\u043A\u043B\u044E\u0447\u0438\u0442\u0435 \u0430\u0432\u0442\u043E\u043F\u043E\u0434\u0431\u043E\u0440."))),
            stage === 2 && React.createElement(React.Fragment, null,
                React.createElement("div", { className: "vas-family-heading" },
                    React.createElement("h1", null, "\u0421\u0432\u043E\u0431\u043E\u0434\u043D\u043E\u0435 \u0432\u0440\u0435\u043C\u044F \u0434\u043B\u044F \u0432\u0441\u0435\u0445"),
                    React.createElement("p", null, together ? 'Все участники начнут одновременно.' : 'Услуги пройдут по очереди.')),
                React.createElement("div", { className: "scroll vas-family-results" }, !days.length ? React.createElement(Empty, null,
                    together ? 'Общего свободного времени на ближайшие 35 дней нет.' : 'За ближайшие 35 дней не удалось найти время для всех в один день.',
                    " ",
                    editing ? 'Попробуйте позже.' : 'Вернитесь и измените состав услуг или выбор мастеров.') : React.createElement(React.Fragment, null,
                    React.createElement(ReleasedWindows, { windows: result.prioritySlots, overtimeSlots: result.overtimeSlots, onPick: pick }),
                    React.createElement("div", { className: "vas-family-date-row" },
                        React.createElement("label", { className: "vas-family-day" },
                            "\u0414\u0435\u043D\u044C \u0432\u0438\u0437\u0438\u0442\u0430",
                            React.createElement("select", { "aria-label": "\u0414\u0435\u043D\u044C \u0432\u0438\u0437\u0438\u0442\u0430", value: day, onChange: e => pick(e.target.value, result.options[e.target.value][0].start) }, days.map(d => React.createElement("option", { key: d, value: d }, prettyDate(d))))),
                        result.nearest && React.createElement("button", { type: "button", className: "vas-family-nearest", onClick: () => pick(result.nearest.day, result.nearest.start) },
                            React.createElement("span", null, "\u0411\u043B\u0438\u0436\u0430\u0439\u0448\u0435\u0435 \u0432\u0440\u0435\u043C\u044F"),
                            React.createElement("b", null,
                                prettyDate(result.nearest.day, { day: 'numeric', month: 'short' }),
                                " \u00B7 ",
                                clock(result.nearest.start),
                                isExtraTime(result.overtimeSlots, result.nearest.day, result.nearest.start) && ' · после смены'))),
                    React.createElement(FamilyTimeOptions, { options: regularOptions, start: start, onPick: chooseStart }),
                    extraOptions.length > 0 && React.createElement("div", { className: "vas-extra-times" },
                        React.createElement("strong", null, "\u0414\u043E\u043F\u043E\u043B\u043D\u0438\u0442\u0435\u043B\u044C\u043D\u043E\u0435 \u0432\u0440\u0435\u043C\u044F"),
                        React.createElement("p", null, "\u041E\u0434\u0438\u043D \u0438\u043B\u0438 \u043D\u0435\u0441\u043A\u043E\u043B\u044C\u043A\u043E \u043C\u0430\u0441\u0442\u0435\u0440\u043E\u0432 \u043E\u0442\u043A\u0440\u044B\u043B\u0438 \u043F\u0440\u0438\u0451\u043C \u043F\u043E\u0441\u043B\u0435 \u0441\u043C\u0435\u043D\u044B."),
                        React.createElement(FamilyTimeOptions, { options: extraOptions, start: start, onPick: chooseStart, extra: true })),
                    selected && React.createElement("section", { className: "vas-family-summary" },
                        React.createElement("h2", { className: "vas-family-subhead" }, "\u0412\u0430\u0448\u0438 \u043C\u0430\u0441\u0442\u0435\u0440\u0430"),
                        React.createElement(FamilyPlan, { option: selected, mode: mode, branch: salon.id }))))),
            stage === 3 && selected && React.createElement(React.Fragment, null,
                React.createElement("div", { className: "vas-family-heading" },
                    React.createElement("h1", null, editing ? 'Проверьте перенос' : 'Проверьте записи'),
                    React.createElement("p", null,
                        members.length,
                        " \u0447\u0435\u043B. \u00B7 ",
                        together ? 'Одно время' : 'По очереди')),
                React.createElement("div", { className: "scroll vas-family-review" },
                    React.createElement("div", { className: "vas-family-review-date" },
                        React.createElement(Icon, { name: "calendar", size: 20 }),
                        React.createElement("div", null,
                            React.createElement("b", null,
                                prettyDate(day),
                                " \u00B7 ",
                                clock(selected.start),
                                " \u041C\u0421\u041A"),
                            React.createElement("small", null,
                                salon.name,
                                " \u00B7 ",
                                salon.address))),
                    React.createElement(FamilyPlan, { option: selected, mode: mode, branch: salon.id }),
                    extraOption(selected) && React.createElement(ExtraTimeNote, { group: true }),
                    React.createElement("p", { className: "hint" },
                        "\u0412\u0441\u0435 \u0437\u0430\u043F\u0438\u0441\u0438 ",
                        editing ? 'переносятся' : 'подтверждаются',
                        " \u0432\u043C\u0435\u0441\u0442\u0435."))),
            stage === 4 && React.createElement("div", { className: "scroll success vas-family-success" },
                React.createElement("span", { className: "tick" },
                    React.createElement(Icon, { name: "check", size: 30 })),
                React.createElement("h1", null, editing ? 'Записи перенесены' : 'Все записаны'),
                React.createElement("p", null,
                    "\u0423\u0447\u0430\u0441\u0442\u043D\u0438\u043A\u043E\u0432: ",
                    confirmed.length,
                    " \u00B7 ",
                    salon.name),
                confirmed.map(v => React.createElement(Visit, { v: v, key: v.id })),
                React.createElement(BookingEmailReceipt, { queued: data.emailQueued }),
                React.createElement("button", { type: "button", className: "primary", onClick: history }, "\u041F\u043E\u0441\u043C\u043E\u0442\u0440\u0435\u0442\u044C \u043C\u043E\u0438 \u0437\u0430\u043F\u0438\u0441\u0438")),
            error && React.createElement("div", { role: "alert" }, error),
            stage < 4 && React.createElement("footer", null,
                React.createElement("div", { className: "totals" },
                    React.createElement("div", null,
                        React.createElement("b", null, stage === 1 ? members.length + ' чел.' : selected ? cost(sum(selected.members, 'price')) : '—')),
                    stage > 1 && selected && React.createElement("small", null, "\u0418\u0442\u043E\u0433\u043E \u0437\u0430 \u0432\u0441\u0435\u0445")),
                React.createElement("button", { type: "button", className: "primary", disabled: busy || (stage === 1 ? (!ready || repeated) : !selected), onClick: stage === 1 ? search : stage === 2 ? review : book }, busy ? 'Подождите…' : stage === 1 ? 'Найти свободное время' : stage === 2 ? 'Выбрать это время' : editing ? 'Подтвердить перенос' : 'Подтвердить записи'))),
        auth && React.createElement(Auth, { mode: auth, set: show, close: () => show(null), done: logged, onPending: rememberDraft, setup: data.setup, after: after }));
}
const vasDayLabels = ['Воскресенье', 'Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота'];
const vasDayShort = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
const vasWorkingWeek = [1, 2, 3, 4, 5, 6, 0];
function uiWeek(profile = {}, salon = {}) {
    return vasWorkingWeek.map(weekday => {
        const row = profile.shifts?.find(x => x.weekday === weekday);
        return { weekday, work: row ? row.work : Array.isArray(profile.days) ? profile.days.includes(weekday) : weekday >= 1 && weekday <= 5,
            start: row?.start ?? profile.start ?? salon.open ?? 540, end: row?.end ?? profile.end ?? salon.close ?? 1260 };
    });
}
function validSpan(r) { return Number.isInteger(r.start) && Number.isInteger(r.end) && r.start >= 0 && r.end <= 1439 && r.start < r.end; }
function WeekEditor({ rows, onChange, salon }) {
    const [copyDay, choose] = useState(1), [notice, say] = useState('');
    const active = rows.filter(x => x.work), source = active.find(x => x.weekday === copyDay) || active[0];
    function patch(day, values) {
        say('');
        onChange(rows.map(r => {
            if (r.weekday !== day)
                return r;
            const update = { ...r, ...values };
            if (!update.work && !validSpan(update)) {
                update.start = salon.open;
                update.end = salon.close;
            }
            return update;
        }));
    }
    function copyHours() {
        if (!source || !validSpan(source))
            return;
        onChange(rows.map(r => r.work ? { ...r, start: source.start, end: source.end } : r));
        say('Время скопировано на включённые рабочие дни.');
    }
    return React.createElement("fieldset", { className: "vas-week-editor" },
        React.createElement("legend", null, "\u041D\u0435\u0434\u0435\u043B\u044C\u043D\u044B\u0439 \u0433\u0440\u0430\u0444\u0438\u043A"),
        React.createElement("p", null,
            "\u0412\u043A\u043B\u044E\u0447\u0438\u0442\u0435 \u0440\u0430\u0431\u043E\u0447\u0438\u0435 \u0434\u043D\u0438 \u0438 \u0443\u043A\u0430\u0436\u0438\u0442\u0435 \u0432\u0440\u0435\u043C\u044F. ",
            branchHours(salon),
            salon.hasHours ? ' · МСК' : '',
            "."),
        React.createElement("div", { className: "vas-week-editor__head", "aria-hidden": "true" },
            React.createElement("span", null, "\u0414\u0435\u043D\u044C"),
            React.createElement("span", null, "\u041D\u0430\u0447\u0430\u043B\u043E"),
            React.createElement("span", null, "\u041A\u043E\u043D\u0435\u0446")),
        rows.map(r => React.createElement("div", { key: r.weekday, className: 'vas-week-editor__row' + (r.work ? '' : ' is-off') },
            React.createElement("label", { className: "vas-week-editor__day" },
                React.createElement("input", { type: "checkbox", checked: r.work, "aria-label": 'Рабочий день: ' + vasDayLabels[r.weekday], onChange: e => patch(r.weekday, { work: e.target.checked }) }),
                React.createElement("span", { className: "vas-week-editor__tag" },
                    React.createElement("span", { className: "vas-week-editor__full" }, vasDayLabels[r.weekday]),
                    React.createElement("span", { className: "vas-week-editor__short", "aria-hidden": "true" }, vasDayShort[r.weekday]))),
            r.work ? ['start', 'end'].map((key, i) => React.createElement("input", { key: key, type: "time", required: true, min: salon.hasHours ? clock(salon.open) : undefined, max: salon.hasHours ? clock(salon.close) : undefined, "aria-label": (i ? 'Конец смены: ' : 'Начало смены: ') + vasDayLabels[r.weekday], value: Number.isInteger(r[key]) ? clock(r[key]) : '', onChange: e => patch(r.weekday, { [key]: e.target.value ? timesToMin(e.target.value) : null }) })) : React.createElement("span", { className: "vas-week-editor__off" }, "\u0412\u044B\u0445\u043E\u0434\u043D\u043E\u0439"))),
        active.length > 1 && React.createElement("details", { className: "vas-day-copy" },
            React.createElement("summary", null, "\u0421\u043A\u043E\u043F\u0438\u0440\u043E\u0432\u0430\u0442\u044C \u0447\u0430\u0441\u044B \u043D\u0430 \u0440\u0430\u0431\u043E\u0447\u0438\u0435 \u0434\u043D\u0438"),
            React.createElement("div", null,
                React.createElement("label", null,
                    "\u0412\u0437\u044F\u0442\u044C \u0447\u0430\u0441\u044B \u0438\u0437",
                    React.createElement("select", { value: source.weekday, onChange: e => { choose(Number(e.target.value)); say(''); } }, active.map(d => React.createElement("option", { key: d.weekday, value: d.weekday }, vasDayLabels[d.weekday])))),
                React.createElement("button", { type: "button", className: "outline", disabled: !validSpan(source) || !active.some(x => x.start !== source.start || x.end !== source.end), onClick: copyHours }, "\u041F\u0440\u0438\u043C\u0435\u043D\u0438\u0442\u044C \u043A\u043E \u0432\u0441\u0435\u043C \u0440\u0430\u0431\u043E\u0447\u0438\u043C \u0434\u043D\u044F\u043C")),
            notice && React.createElement("p", { role: "status" }, notice)),
        !active.length && React.createElement("p", { className: "notice" }, "\u0412\u0441\u0435 \u0434\u043D\u0438 \u0432\u044B\u0445\u043E\u0434\u043D\u044B\u0435. \u0423 \u043C\u0430\u0441\u0442\u0435\u0440\u0430 \u043D\u0435 \u0431\u0443\u0434\u0435\u0442 \u0441\u0432\u043E\u0431\u043E\u0434\u043D\u043E\u0433\u043E \u0432\u0440\u0435\u043C\u0435\u043D\u0438 \u0434\u043B\u044F \u0437\u0430\u043F\u0438\u0441\u0438."));
}
function MasterPrivateDetails({ record }) {
    const date = record?.employmentStart;
    if (!date && !record?.contactPhone)
        return null;
    return React.createElement("dl", { className: "vas-staff-details" },
        date && React.createElement("div", null,
            React.createElement("dt", null, "\u0414\u0430\u0442\u0430 \u043D\u0430\u0447\u0430\u043B\u0430 \u0440\u0430\u0431\u043E\u0442\u044B"),
            React.createElement("dd", null, prettyDate(date, { day: '2-digit', month: '2-digit', year: 'numeric' }))),
        record.contactPhone && React.createElement("div", null,
            React.createElement("dt", null, "\u0421\u043B\u0443\u0436\u0435\u0431\u043D\u044B\u0439 \u0442\u0435\u043B\u0435\u0444\u043E\u043D"),
            React.createElement("dd", null, record.contactPhone)));
}
function MasterWeekView({ master, salon }) {
    const week = uiWeek(master, salon);
    return React.createElement("div", { className: "vas-master-profile__hours" },
        React.createElement("span", { className: "vas-master-label" },
            React.createElement(Icon, { name: "clock", size: 15 }),
            "\u0420\u0430\u0431\u043E\u0447\u0438\u0439 \u0433\u0440\u0430\u0444\u0438\u043A \u00B7 \u041C\u0421\u041A"),
        React.createElement("dl", { className: "vas-day-agenda" }, week.map(x => React.createElement("div", { key: x.weekday },
            React.createElement("dt", null,
                React.createElement("abbr", { title: vasDayLabels[x.weekday] }, vasDayShort[x.weekday])),
            React.createElement("dd", { className: x.work ? '' : 'off' }, x.work ? clock(x.start) + '–' + clock(x.end) : 'Выходной')))));
}
const ratingSubject = r => r.direction === 'master' ? r.masterName : r.clientName;
const ratingAuthor = r => r.direction === 'master' ? r.clientName : r.masterName;
const ratingKind = r => r.direction === 'master' ? 'Оценка мастера' : 'Оценка клиента';
const ratingCriteria = r => r.direction === 'master' ? vasRatingFields : vasRatingFields.slice(0, 2);
const ratingSearch = s => String(s || '').trim().toLocaleLowerCase('ru').replaceAll('ё', 'е');
function ratingBranch(r, data) {
    const branch = data.salons?.find(b => b.id === r.salon) || (data.salon?.id === r.salon ? data.salon : null);
    return [r.salonName || branch?.name || r.salon, r.salonAddress || branch?.address].filter(Boolean).join(' · ');
}
function ManagedRatingDialog({ entry, action, branch, close, saved }) {
    const deleting = action === 'delete', criteria = ratingCriteria(entry), pending = useRef(false);
    const [values, set] = useState(() => Object.fromEntries(criteria.map(([key]) => [key, entry[key] ?? ''])));
    const [busy, wait] = useState(false), [error, warn] = useState('');
    const changed = criteria.some(([key]) => values[key] !== (entry[key] ?? ''));
    async function submit(event) {
        event.preventDefault();
        if (pending.current || (!deleting && !changed))
            return;
        pending.current = true;
        wait(true);
        warn('');
        const fields = deleting ? { confirm: true } : Object.fromEntries(criteria.map(([key]) => [key, values[key] === '' ? null : values[key]]));
        try {
            const latest = await request('ratingModerate', { id: entry.id, operation: action, ...fields });
            saved(latest, deleting ? 'Оценка удалена.' : 'Изменения сохранены.');
        }
        catch (e) {
            warn(e.message || 'Не удалось сохранить изменение. Попробуйте ещё раз.');
            pending.current = false;
            wait(false);
        }
    }
    return React.createElement(Modal, { title: deleting ? 'Удалить оценку?' : 'Изменить оценку', close: () => !pending.current && close() },
        React.createElement("p", { className: "vas-reviews-dialog-who" },
            React.createElement("strong", null,
                ratingKind(entry),
                ": ",
                ratingSubject(entry)),
            React.createElement("br", null),
            branch),
        React.createElement("p", null,
            "\u041E\u0446\u0435\u043D\u043A\u0443 \u043F\u043E\u0441\u0442\u0430\u0432\u0438\u043B",
            entry.direction === 'master' ? ' клиент' : ' мастер',
            ": ",
            ratingAuthor(entry),
            "."),
        React.createElement("form", { className: "form", onSubmit: submit, "aria-busy": busy },
            deleting ? React.createElement("p", null, "\u041F\u043E\u0441\u043B\u0435 \u0443\u0434\u0430\u043B\u0435\u043D\u0438\u044F \u0431\u0430\u043B\u043B\u044B \u0431\u043E\u043B\u044C\u0448\u0435 \u043D\u0435 \u0431\u0443\u0434\u0443\u0442 \u0443\u0447\u0438\u0442\u044B\u0432\u0430\u0442\u044C\u0441\u044F \u0432 \u0440\u0435\u0439\u0442\u0438\u043D\u0433\u0435. \u0417\u0430\u043F\u0438\u0441\u044C \u043D\u0430 \u0443\u0441\u043B\u0443\u0433\u0443 \u0438 \u0432\u0441\u0442\u0440\u0435\u0447\u043D\u0430\u044F \u043E\u0446\u0435\u043D\u043A\u0430 \u0441\u043E\u0445\u0440\u0430\u043D\u044F\u0442\u0441\u044F.") : criteria.map(([key, label]) => React.createElement("label", { key: key },
                label,
                React.createElement("select", { "aria-label": label, disabled: busy, value: values[key], onChange: e => set(prev => ({ ...prev, [key]: e.target.value === '' ? '' : Number(e.target.value) })) },
                    entry[key] == null && React.createElement("option", { value: "" }, "\u041D\u0435 \u0443\u043A\u0430\u0437\u0430\u043D\u043E"),
                    [1, 2, 3, 4, 5].map(n => React.createElement("option", { key: n, value: n },
                        n,
                        " \u0438\u0437 5"))))),
            error && React.createElement("div", { role: "alert" }, error),
            React.createElement("div", { className: "vas-reviews-dialog-actions" },
                React.createElement("button", { type: "button", className: "outline", disabled: busy, onClick: close }, "\u041E\u0442\u043C\u0435\u043D\u0430"),
                React.createElement("button", { type: "submit", className: deleting ? 'vas-delete-submit' : 'primary', disabled: busy || (!deleting && !changed), "aria-label": deleting ? 'Подтвердить удаление оценки' : 'Сохранить оценку' }, busy ? 'Подождите…' : deleting ? 'Удалить оценку' : 'Сохранить оценку'))));
}
function ManagedRatings({ data, refresh }) {
    const [direction, choose] = useState('all'), [branch, filter] = useState('all'), [q, search] = useState('');
    const [dialog, open] = useState(null), [notice, say] = useState('');
    const admin = data.user?.role === 'admin';
    if (!admin && data.user?.role !== 'employee')
        return null;
    const rows = (data.ratingEntries || []).filter(r => admin || r.salon === data.user.salon);
    const branches = [...new Map(rows.map(r => [r.salon, ratingBranch(r, data)])).entries()].sort((a, b) => a[1].localeCompare(b[1], 'ru'));
    const terms = ratingSearch(q).split(/\s+/).filter(Boolean);
    const shown = rows.filter(r => (direction === 'all' || r.direction === direction) && (!admin || branch === 'all' || r.salon === branch) &&
        terms.every(term => ratingSearch([r.clientName, r.masterName, ratingBranch(r, data), r.day].filter(Boolean).join(' ')).includes(term)));
    function reset() { choose('all'); filter('all'); search(''); }
    function select(entry, action) { say(''); open({ entry, action }); }
    function saved(d, message) { refresh(d); open(null); say(message); }
    return React.createElement("section", { className: "vas-reviews", "aria-label": "\u0423\u043F\u0440\u0430\u0432\u043B\u0435\u043D\u0438\u0435 \u043E\u0446\u0435\u043D\u043A\u0430\u043C\u0438" },
        React.createElement("h2", null, "\u041E\u0446\u0435\u043D\u043A\u0438"),
        React.createElement("p", { className: "vas-reviews-intro" }, admin ? 'Оценки клиентов и мастеров во всех филиалах.' : 'Оценки клиентов и мастеров вашего филиала.'),
        React.createElement("div", { className: "vas-reviews-filters" },
            React.createElement("label", null,
                "\u041F\u043E\u0438\u0441\u043A",
                React.createElement("input", { type: "search", placeholder: "\u0418\u043C\u044F \u043A\u043B\u0438\u0435\u043D\u0442\u0430 \u0438\u043B\u0438 \u043C\u0430\u0441\u0442\u0435\u0440\u0430", value: q, onChange: e => search(e.target.value) })),
            React.createElement("label", null,
                "\u041A\u043E\u043C\u0443 \u043F\u043E\u0441\u0442\u0430\u0432\u0438\u043B\u0438 \u043E\u0446\u0435\u043D\u043A\u0443",
                React.createElement("select", { "aria-label": "\u041A\u043E\u043C\u0443 \u043F\u043E\u0441\u0442\u0430\u0432\u0438\u043B\u0438 \u043E\u0446\u0435\u043D\u043A\u0443", value: direction, onChange: e => choose(e.target.value) },
                    React.createElement("option", { value: "all" }, "\u0412\u0441\u0435\u043C"),
                    React.createElement("option", { value: "master" }, "\u041C\u0430\u0441\u0442\u0435\u0440\u0430\u043C"),
                    React.createElement("option", { value: "client" }, "\u041A\u043B\u0438\u0435\u043D\u0442\u0430\u043C"))),
            admin && branches.length > 0 && React.createElement("label", null,
                "\u0424\u0438\u043B\u0438\u0430\u043B",
                React.createElement("select", { "aria-label": "\u0424\u0438\u043B\u0438\u0430\u043B", value: branch, onChange: e => filter(e.target.value) },
                    React.createElement("option", { value: "all" }, "\u0412\u0441\u0435 \u0444\u0438\u043B\u0438\u0430\u043B\u044B"),
                    branches.map(([id, text]) => React.createElement("option", { key: id, value: id }, text))))),
        notice && React.createElement("p", { className: "notice", role: "status" }, notice),
        !shown.length ? React.createElement("div", { className: "vas-reviews-empty" },
            React.createElement(Empty, null, rows.length ? 'По вашему запросу оценок нет.' : 'Здесь пока нет оценок.'),
            rows.length > 0 && React.createElement("button", { type: "button", className: "outline", onClick: reset }, "\u0421\u0431\u0440\u043E\u0441\u0438\u0442\u044C \u0444\u0438\u043B\u044C\u0442\u0440\u044B")) :
            React.createElement(React.Fragment, null,
                React.createElement("small", { "aria-live": "polite" },
                    "\u041F\u043E\u043A\u0430\u0437\u0430\u043D\u043E: ",
                    shown.length,
                    " \u0438\u0437 ",
                    rows.length),
                React.createElement("div", { className: "vas-reviews-list" }, shown.map(r => React.createElement("article", { key: r.id, className: "vas-reviews-card" },
                    React.createElement("div", { className: "vas-reviews-summary" },
                        React.createElement("span", { className: "vas-reviews-type" }, ratingKind(r)),
                        React.createElement("h3", null, ratingSubject(r)),
                        React.createElement("p", null,
                            "\u041E\u0442 \u043A\u043E\u0433\u043E: ",
                            ratingAuthor(r),
                            " ",
                            React.createElement("span", null,
                                "(",
                                r.direction === 'master' ? 'клиент' : 'мастер',
                                ")")),
                        React.createElement("small", null,
                            ratingBranch(r, data),
                            r.day ? ' · ' + prettyDate(r.day, { day: 'numeric', month: 'long', year: 'numeric' }) : '')),
                    React.createElement("dl", null, ratingCriteria(r).map(([key, title]) => React.createElement("div", { key: key },
                        React.createElement("dt", null, title),
                        React.createElement("dd", null, r[key] == null ? 'Не указано' : r[key] + ' / 5')))),
                    React.createElement("div", { className: "vas-reviews-actions" },
                        React.createElement("button", { type: "button", className: "outline", "aria-label": 'Изменить: ' + ratingKind(r).toLowerCase() + ' ' + ratingSubject(r), onClick: () => select(r, 'update') },
                            React.createElement(Icon, { name: "edit", size: 15 }),
                            "\u0418\u0437\u043C\u0435\u043D\u0438\u0442\u044C"),
                        React.createElement("button", { type: "button", className: "vas-delete-action", "aria-label": 'Удалить: ' + ratingKind(r).toLowerCase() + ' ' + ratingSubject(r), onClick: () => select(r, 'delete') },
                            React.createElement(Icon, { name: "bin", size: 17 }))))))),
        dialog && React.createElement(ManagedRatingDialog, { key: dialog.entry.id + dialog.action, ...dialog, branch: ratingBranch(dialog.entry, data), close: () => open(null), saved: saved }));
}
const timesToMin = s => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
const sections = { salon: 'Салоны и филиалы', host: 'Хосты', employee: 'Сотрудники', client: 'Клиенты', master: 'Мастера', masterAccess: 'Мастера', service: 'Услуги', visits: 'Записи', ratings: 'Оценки' };
const labels = { salon: 'салон', host: 'хоста', employee: 'сотрудника', client: 'клиента', master: 'мастера', service: 'услугу' };
function Editor({ type, record: r, data, close, done }) {
    const [busy, wait] = useState(false), [error, warn] = useState(''), [rates, assign] = useState(r.rates || {});
    const person = ['client', 'employee', 'host'].includes(type), master = type === 'master';
    const [shifts, setShifts] = useState(() => master ? uiWeek(r, data.salon) : []);
    const editRate = (id, k, v) => assign({ ...rates, [id]: { ...rates[id], [k]: v === '' ? '' : Number(v) } });
    async function submit(e) {
        e.preventDefault();
        wait(true);
        warn('');
        const fd = new FormData(e.target);
        const b = { ...(data.user?.role === 'host' ? { slug: data.salon.id } : {}), id: r.id, ...Object.fromEntries(fd), active: fd.has('active') };
        if (person)
            b.role = type;
        if (type === 'salon') {
            if (Boolean(b.open) !== Boolean(b.close)) {
                warn('Укажите оба времени или оставьте оба поля пустыми.');
                wait(false);
                return;
            }
            const open = b.open ? timesToMin(b.open) : null, closeAt = b.close ? timesToMin(b.close) : null;
            if (open !== null && open >= closeAt) {
                warn('Закрытие должно быть позже открытия.');
                wait(false);
                return;
            }
            if (open === (r.hasHours ? r.open : null) && closeAt === (r.hasHours ? r.close : null)) {
                delete b.open;
                delete b.close;
            }
            else {
                b.open = open;
                b.close = closeAt;
            }
            for (const field of ['phone', 'logoUrl', 'bannerUrl']) {
                if (!fd.has(field)) {
                    delete b[field];
                    continue;
                }
                const value = String(fd.get(field) || '').trim();
                if (value === (r[field] || '') || (!r.id && !value)) {
                    delete b[field];
                    continue;
                }
                if (value && field !== 'phone' && !branchMedia(value)) {
                    warn('Для изображения нужна HTTPS-ссылка без логина и пароля или путь к файлу /имя.webp.');
                    wait(false);
                    return;
                }
                b[field] = value || null;
            }
        }
        if (master) {
            const invalid = shifts.find(row => row.work && (!validSpan(row) || (data.salon.hasHours && (row.start < data.salon.open || row.end > data.salon.close))));
            if (invalid) {
                warn(vasDayLabels[invalid.weekday] + ': укажите начало раньше окончания, в пределах часов салона.');
                wait(false);
                return;
            }
            b.shifts = shifts;
            b.rates = rates;
        }
        try {
            done(await request(person ? 'account' : type, b));
            close();
        }
        catch (ex) {
            warn(ex.message);
            wait(false);
        }
    }
    return React.createElement(Modal, { title: (r.id ? 'Изменить ' : 'Добавить ') + labels[type], close: close, wide: master },
        React.createElement("form", { className: "form", onSubmit: submit },
            React.createElement("label", null,
                person || master ? 'Имя и фамилия' : 'Название',
                React.createElement("input", { name: "name", required: true, maxLength: type === 'salon' ? 45 : 60, defaultValue: r.name })),
            person && React.createElement(React.Fragment, null,
                React.createElement("label", null,
                    "\u042D\u043B\u0435\u043A\u0442\u0440\u043E\u043D\u043D\u0430\u044F \u043F\u043E\u0447\u0442\u0430",
                    React.createElement("input", { type: "email", name: "email", required: true, defaultValue: r.email })),
                React.createElement("label", null,
                    "\u0422\u0435\u043B\u0435\u0444\u043E\u043D",
                    React.createElement("input", { type: "tel", name: "phone", defaultValue: r.phone })),
                (type === 'host' || type === 'employee') && React.createElement("label", null,
                    "\u0421\u0430\u043B\u043E\u043D",
                    React.createElement("select", { name: "salon", required: true, defaultValue: r.salon }, data.salons.map(s => React.createElement("option", { key: s.id, value: s.id },
                        s.name,
                        " \u00B7 ",
                        s.address)))),
                type === 'host' && React.createElement("small", null, "\u0425\u043E\u0441\u0442 \u0443\u043F\u0440\u0430\u0432\u043B\u044F\u0435\u0442 \u0442\u043E\u043B\u044C\u043A\u043E \u0432\u044B\u0431\u0440\u0430\u043D\u043D\u044B\u043C \u0441\u0430\u043B\u043E\u043D\u043E\u043C. \u041F\u0430\u0440\u043E\u043B\u044C \u043F\u0435\u0440\u0435\u0434\u0430\u0439\u0442\u0435 \u043B\u0438\u0447\u043D\u043E."),
                React.createElement(Pass, { required: !r.id })),
            type === 'salon' && React.createElement(React.Fragment, null,
                React.createElement("label", null,
                    "\u0410\u0434\u0440\u0435\u0441",
                    React.createElement("input", { name: "address", required: true, maxLength: "120", defaultValue: r.address })),
                !r.id && React.createElement("label", null,
                    "\u041A\u043E\u0434 \u0434\u043B\u044F \u0441\u0441\u044B\u043B\u043A\u0438",
                    React.createElement("input", { name: "code", placeholder: "studio-2", required: true, pattern: "[a-z0-9][a-z0-9\\-]+", maxLength: "50" })),
                React.createElement("div", { className: "columns" },
                    React.createElement("label", null,
                        "\u041E\u0442\u043A\u0440\u044B\u0442\u0438\u0435",
                        React.createElement("input", { name: "open", type: "time", defaultValue: r.hasHours ? clock(r.open) : '' })),
                    React.createElement("label", null,
                        "\u0417\u0430\u043A\u0440\u044B\u0442\u0438\u0435",
                        React.createElement("input", { name: "close", type: "time", defaultValue: r.hasHours ? clock(r.close) : '' }))),
                React.createElement("label", null,
                    "\u0422\u0435\u043B\u0435\u0444\u043E\u043D \u0444\u0438\u043B\u0438\u0430\u043B\u0430",
                    React.createElement("input", { name: "phone", type: "tel", maxLength: 26, defaultValue: r.phone || '' })),
                React.createElement("label", null,
                    "\u041B\u043E\u0433\u043E\u0442\u0438\u043F \u0441\u0430\u043B\u043E\u043D\u0430",
                    React.createElement("input", { name: "logoUrl", inputMode: "url", spellCheck: false, maxLength: 2048, defaultValue: r.logoUrl || '', disabled: data.user?.role !== 'admin' && !r.canEditLogo })),
                data.user?.role !== 'admin' && !r.canEditLogo && React.createElement("small", null, "\u041B\u043E\u0433\u043E\u0442\u0438\u043F \u043E\u0431\u0449\u0438\u0439 \u0434\u043B\u044F \u043D\u0435\u0441\u043A\u043E\u043B\u044C\u043A\u0438\u0445 \u0444\u0438\u043B\u0438\u0430\u043B\u043E\u0432. \u0415\u0433\u043E \u043C\u0435\u043D\u044F\u0435\u0442 \u0430\u0434\u043C\u0438\u043D\u0438\u0441\u0442\u0440\u0430\u0442\u043E\u0440 \u0441\u0435\u0440\u0432\u0438\u0441\u0430."),
                React.createElement("label", null,
                    "\u0424\u043E\u043D \u0437\u0430\u043F\u0438\u0441\u0438",
                    React.createElement("input", { name: "bannerUrl", inputMode: "url", spellCheck: false, maxLength: 2048, defaultValue: r.bannerUrl || '' })),
                React.createElement("small", null, "\u0414\u043B\u044F \u0438\u0437\u043E\u0431\u0440\u0430\u0436\u0435\u043D\u0438\u0439 \u0443\u043A\u0430\u0436\u0438\u0442\u0435 HTTPS-\u0441\u0441\u044B\u043B\u043A\u0443 \u0438\u043B\u0438 \u043F\u0443\u0442\u044C \u043A \u0444\u0430\u0439\u043B\u0443 \u0441\u0430\u0439\u0442\u0430, \u043D\u0430\u043F\u0440\u0438\u043C\u0435\u0440 /atelier.webp.")),
            type === 'service' && React.createElement(React.Fragment, null,
                React.createElement("label", null,
                    "\u041A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u044F",
                    React.createElement("input", { list: "categories", name: "category", required: true, defaultValue: r.category, maxLength: "30" }),
                    React.createElement("datalist", { id: "categories" }, unique([...categories, ...data.services.map(s => s.category)]).map(c => React.createElement("option", { key: c, value: c })))),
                React.createElement("small", null, "\u0427\u0442\u043E\u0431\u044B \u043E\u0442\u043A\u0440\u044B\u0442\u044C \u0437\u0430\u043F\u0438\u0441\u044C, \u043D\u0430\u0437\u043D\u0430\u0447\u044C\u0442\u0435 \u0443\u0441\u043B\u0443\u0433\u0443 \u0438 \u0443\u043A\u0430\u0436\u0438\u0442\u0435 \u0446\u0435\u043D\u0443 \u0432 \u043A\u0430\u0440\u0442\u043E\u0447\u043A\u0435 \u043C\u0430\u0441\u0442\u0435\u0440\u0430.")),
            master && React.createElement(React.Fragment, null,
                React.createElement("label", null,
                    "\u0421\u043F\u0435\u0446\u0438\u0430\u043B\u0438\u0437\u0430\u0446\u0438\u044F",
                    React.createElement("input", { name: "job", required: true, maxLength: "60", defaultValue: r.job })),
                React.createElement(WeekEditor, { rows: shifts, onChange: setShifts, salon: data.salon }),
                React.createElement("fieldset", { className: "vas-staff-fields" },
                    React.createElement("legend", null, "\u0421\u043B\u0443\u0436\u0435\u0431\u043D\u044B\u0435 \u0441\u0432\u0435\u0434\u0435\u043D\u0438\u044F"),
                    React.createElement("p", null, "\u041D\u0435\u043E\u0431\u044F\u0437\u0430\u0442\u0435\u043B\u044C\u043D\u043E. \u042D\u0442\u0438 \u0434\u0430\u043D\u043D\u044B\u0435 \u043D\u0435 \u0432\u0438\u0434\u043D\u044B \u043A\u043B\u0438\u0435\u043D\u0442\u0430\u043C."),
                    React.createElement("div", { className: "columns" },
                        React.createElement("label", null,
                            "\u0414\u0430\u0442\u0430 \u043D\u0430\u0447\u0430\u043B\u0430 \u0440\u0430\u0431\u043E\u0442\u044B",
                            React.createElement("input", { name: "employmentStart", type: "date", defaultValue: r.employmentStart || '' })),
                        React.createElement("label", null,
                            "\u0421\u043B\u0443\u0436\u0435\u0431\u043D\u044B\u0439 \u0442\u0435\u043B\u0435\u0444\u043E\u043D",
                            React.createElement("input", { name: "contactPhone", type: "tel", maxLength: "26", placeholder: "+7 900 000-00-00", defaultValue: r.contactPhone || '' })))),
                React.createElement("div", null,
                    React.createElement("div", { className: "tariff captions" },
                        React.createElement("span", null, "\u0423\u0441\u043B\u0443\u0433\u0430"),
                        React.createElement("span", null, "\u0426\u0435\u043D\u0430, \u20BD"),
                        React.createElement("span", null, "\u041C\u0438\u043D\u0443\u0442\u044B")),
                    !data.services.length && React.createElement("p", null, "\u0421\u043D\u0430\u0447\u0430\u043B\u0430 \u0434\u043E\u0431\u0430\u0432\u044C\u0442\u0435 \u0443\u0441\u043B\u0443\u0433\u0438 \u0432 \u043A\u0430\u0442\u0430\u043B\u043E\u0433."),
                    data.services.map(s => {
                        const rate = rates[s.id];
                        return React.createElement("div", { key: s.id, className: "tariff" },
                            React.createElement("label", { className: "checkbox" },
                                React.createElement("input", { type: "checkbox", checked: !!rate, onChange: () => { const copy = { ...rates }; if (rate)
                                        delete copy[s.id];
                                    else
                                        copy[s.id] = { price: '', min: '' }; assign(copy); } }),
                                s.name,
                                !s.active ? ' (скрыта)' : ''),
                            rate && React.createElement(React.Fragment, null,
                                React.createElement("input", { "aria-label": s.name + ' цена', type: "number", min: "0", max: "1000000", step: "0.01", required: true, value: rate.price, onChange: e => editRate(s.id, 'price', e.target.value) }),
                                React.createElement("input", { "aria-label": s.name + ' минуты', type: "number", min: "5", max: "720", required: true, value: rate.min, onChange: e => editRate(s.id, 'min', e.target.value) })));
                    }))),
            type !== 'salon' && React.createElement("label", { className: "checkbox" },
                React.createElement("input", { type: "checkbox", name: "active", defaultChecked: r.active !== false }),
                person ? 'Разрешить вход' : 'Доступно для записи'),
            error && React.createElement("div", { role: "alert" }, error),
            React.createElement("button", { className: "primary", disabled: busy }, "\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C")));
}
function MasterAccess({ record, close, done }) {
    const [busy, wait] = useState(false), [error, warn] = useState('');
    const existing = record.account;
    async function submit(e) {
        e.preventDefault();
        if (busy)
            return;
        const fd = new FormData(e.target);
        warn('');
        wait(true);
        try {
            const data = await request('masterAccount', { ...(record.salon ? { slug: record.salon } : {}), master: record.id, createOnly: !existing, expectedAccountId: existing ? record.accountId : undefined, email: fd.get('email'), password: fd.get('password') || '', active: fd.has('active') });
            done(data);
            close();
        }
        catch (ex) {
            warn(ex.message);
            wait(false);
        }
    }
    return React.createElement(Modal, { title: "\u0414\u043E\u0441\u0442\u0443\u043F \u043C\u0430\u0441\u0442\u0435\u0440\u0430", close: () => !busy && close() },
        React.createElement("p", null,
            React.createElement("strong", null, record.name),
            React.createElement("br", null),
            record.salonName),
        React.createElement("p", null, existing ? 'Изменяйте данные, только если это необходимо: после сохранения мастеру нужно снова войти.' : 'Укажите почту и задайте пароль. Мастер сможет войти в VAS со страницы записи салона. Письмо не отправляется.'),
        record.active === false && React.createElement("p", { className: "notice" }, "\u041F\u0440\u043E\u0444\u0438\u043B\u044C \u043C\u0430\u0441\u0442\u0435\u0440\u0430 \u043E\u0442\u043A\u043B\u044E\u0447\u0451\u043D. \u0412\u0445\u043E\u0434 \u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u0435\u043D, \u043F\u043E\u043A\u0430 \u0441\u0430\u043B\u043E\u043D \u043D\u0435 \u0432\u043A\u043B\u044E\u0447\u0438\u0442 \u043F\u0440\u043E\u0444\u0438\u043B\u044C."),
        React.createElement("form", { className: "form", onSubmit: submit },
            React.createElement("label", null,
                "\u042D\u043B\u0435\u043A\u0442\u0440\u043E\u043D\u043D\u0430\u044F \u043F\u043E\u0447\u0442\u0430 \u043C\u0430\u0441\u0442\u0435\u0440\u0430",
                React.createElement("input", { type: "email", name: "email", required: true, maxLength: 160, autoComplete: "off", defaultValue: existing?.email, placeholder: "master@example.invalid" })),
            React.createElement(Pass, { required: !existing }),
            React.createElement("label", { className: "checkbox" },
                React.createElement("input", { type: "checkbox", name: "active", defaultChecked: existing?.active !== false }),
                "\u0420\u0430\u0437\u0440\u0435\u0448\u0438\u0442\u044C \u0432\u0445\u043E\u0434 \u0432 \u043A\u0430\u0431\u0438\u043D\u0435\u0442 \u043C\u0430\u0441\u0442\u0435\u0440\u0430"),
            error && React.createElement("div", { role: "alert" }, error),
            React.createElement("button", { className: "primary", type: "submit", disabled: busy }, busy ? 'Сохраняем…' : existing ? 'Сохранить доступ' : 'Создать доступ')));
}
function Management({ data, refresh, logout }) {
    const admin = data.user.role === 'admin', RowActions = admin ? 'div' : React.Fragment;
    const types = admin ? ['salon', 'employee', 'masterAccess', 'client', 'ratings'] : ['master', 'service', 'visits', 'ratings'];
    const [type, tab] = useState(types[0]), [edit, show] = useState(null), [notice, say] = useState(''), [q, search] = useState('');
    const [access, setAccess] = useState(null), [deleting, setDeleting] = useState(null);
    const archiveType = type === 'masterAccess' ? 'masterAccount' : type;
    const canArchive = x => admin && (['salon', 'host', 'employee', 'client'].includes(type) || type === 'masterAccess' && x.account && x.accountId);
    function prepareArchive(x) {
        if (!canArchive(x))
            return;
        say('');
        setDeleting({ type: archiveType, id: type === 'masterAccess' ? x.accountId : x.id, name: x.name,
            detail: type === 'masterAccess' ? x.account.email : type === 'salon' ? x.address : x.email });
    }
    async function archiveSelected() {
        if (!admin || !deleting)
            throw Error('Недостаточно прав');
        const result = await request('archive', { type: deleting.type, id: deleting.id, confirm: true });
        refresh(result);
        const messages = { host: 'Доступ хоста удалён', salon: 'Салон удалён из активного списка', employee: 'Сотрудник удалён из активного списка', client: 'Клиент удалён из активного списка', masterAccount: 'Вход мастера удалён. Профиль сохранён' };
        say(messages[deleting.type] + ': ' + deleting.name);
    }
    const entries = ({ salon: data.salons, master: data.masters, service: data.services, masterAccess: data.masterAccounts || [] })[type] || data.users?.filter(u => u.role === type) || [];
    const found = entries.filter(x => [x.name, x.email, x.account?.email, x.phone, x.address, x.job, x.category, ['masterAccess', 'host', 'employee'].includes(type) && byId(data.salons, x.salon)?.name].join(' ').toLowerCase().includes(q.trim().toLowerCase()));
    function description(x) {
        if (type === 'salon')
            return [x.address, branchHours(x), x.phone].filter(Boolean).join(' · ');
        if (type === 'masterAccess')
            return 'Салон: ' + (byId(data.salons, x.salon)?.name || x.salon);
        if (type === 'master')
            return x.job + ' · Рабочих дней: ' + uiWeek(x, data.salon).filter(d => d.work).length + ' из 7 · Услуг: ' + Object.keys(x.rates).length;
        if (type === 'service')
            return x.category + ' · Мастеров: ' + data.masters.filter(m => m.rates[x.id] && m.active).length;
        return [x.email, x.phone, byId(data.salons, x.salon)?.name].filter(Boolean).join(' · ');
    }
    async function copyLink(id) {
        const url = location.origin + '/s/' + id;
        try {
            await navigator.clipboard.writeText(url);
            say('Ссылка скопирована · ' + url);
        }
        catch {
            say(url);
        }
    }
    return React.createElement("main", { className: "dashboard" },
        React.createElement("header", null,
            React.createElement("div", { className: "wordmark" },
                React.createElement(Mark, null),
                admin ? 'VAS' : data.salon.name),
            React.createElement("div", { className: "identity" },
                React.createElement("span", null,
                    data.user.name,
                    React.createElement("small", null, fullName[data.user.role])),
                React.createElement(Tool, { name: "exit", label: "\u0412\u044B\u0439\u0442\u0438", onClick: logout }))),
        React.createElement("div", { className: "dashBody" },
            React.createElement(Tabs, { list: types.map(t => sections[t]), value: sections[type], select: str => { search(''); say(''); tab(types.find(t => sections[t] === str)); } }),
            type === 'ratings' ? React.createElement(ManagedRatings, { data: data, refresh: refresh }) : type === 'visits' ? React.createElement(History, { data: data, refresh: refresh, staff: true }) : React.createElement(React.Fragment, null,
                React.createElement("div", { className: "tools" },
                    React.createElement("div", { className: "finder" },
                        React.createElement(Icon, { name: "search" }),
                        React.createElement("input", { type: "search", placeholder: "\u041F\u043E\u0438\u0441\u043A", "aria-label": "\u041F\u043E\u0438\u0441\u043A", value: q, onChange: e => search(e.target.value) })),
                    type !== 'masterAccess' && React.createElement("button", { className: "primary", onClick: () => show({}) },
                        React.createElement(Icon, { name: "plus", size: 18 }),
                        "\u0414\u043E\u0431\u0430\u0432\u0438\u0442\u044C ",
                        labels[type])),
                notice && React.createElement("p", { className: "notice", role: "status" }, notice),
                !found.length && React.createElement(Empty, null, q ? 'Ничего не найдено' : 'Список пока пуст'),
                found.map(x => React.createElement("div", { className: "row", key: x.id },
                    React.createElement("div", { className: "grow" },
                        React.createElement("strong", null, x.name),
                        x.active === false && React.createElement("small", null, "\u041E\u0442\u043A\u043B\u044E\u0447\u0435\u043D\u043E"),
                        React.createElement("small", null, description(x)),
                        type === 'salon' && React.createElement("small", null,
                            "/s/",
                            x.id),
                        (type === 'master' || type === 'client') && React.createElement(RatingBadge, { label: type === 'client' ? 'Рейтинг клиента' : 'Рейтинг специалиста', rating: x.rating, details: true }),
                        (type === 'master' || type === 'masterAccess') && React.createElement(MasterPrivateDetails, { record: x }),
                        (type === 'master' || type === 'masterAccess' && x.salon === data.salon?.id) && React.createElement(OvertimeControl, { master: type === 'master' ? x : byId(data.masters, x.id), salon: data.salon, today: data.today, refresh: refresh }),
                        (type === 'master' || type === 'masterAccess') && React.createElement("div", { className: "vas-access-strip" },
                            React.createElement("small", null, !x.account ? 'Личный кабинет ещё не настроен' : (x.active !== false && x.account.active ? 'Вход разрешён' : 'Вход отключён') + ' · ' + x.account.email),
                            React.createElement("button", { type: "button", className: "outline", "aria-label": 'Доступ мастера: ' + x.name, onClick: () => { say(''); setAccess({ ...x, salonName: admin ? byId(data.salons, x.salon)?.name : data.salon?.name }); } }, "\u0414\u043E\u0441\u0442\u0443\u043F \u043C\u0430\u0441\u0442\u0435\u0440\u0430"))),
                    React.createElement(RowActions, { ...(admin ? { className: "vas-admin-row-actions" } : {}) },
                        type === 'salon' && React.createElement(Tool, { name: "copy", label: "\u0421\u043A\u043E\u043F\u0438\u0440\u043E\u0432\u0430\u0442\u044C \u0441\u0441\u044B\u043B\u043A\u0443 \u0434\u043B\u044F \u0437\u0430\u043F\u0438\u0441\u0438", onClick: () => copyLink(x.id) }),
                        type !== 'masterAccess' && React.createElement(Tool, { name: "edit", label: 'Изменить ' + x.name, onClick: () => show(x) }),
                        canArchive(x) && React.createElement(DeleteAction, { type: archiveType, name: x.name, onClick: () => prepareArchive(x) }))))),
            admin && deleting && React.createElement(DeleteConfirm, { type: deleting.type, name: deleting.name, detail: deleting.detail, close: () => setDeleting(null), onConfirm: archiveSelected }),
            access && React.createElement(MasterAccess, { record: access, close: () => setAccess(null), done: d => { refresh(d); say('Доступ мастера сохранён'); } }),
            edit && React.createElement(Editor, { type: type, record: edit, data: data, close: () => show(null), done: d => { refresh(d); search(''); say('Изменения сохранены'); } })));
}
const vasMasterTabs = ['Предстоящие', 'История', 'Мои клиенты', 'Портфолио'];
function vasMasterStatus(v, today) {
    if (v.cancelled)
        return [v.status || 'Отменено', 'quiet'];
    if (v.completed)
        return ['Визит завершён', 'done'];
    if (v.myPartCompleted)
        return ['Ваши услуги завершены', 'done'];
    if (v.canComplete)
        return ['Нужно подтвердить', 'pending'];
    if (v.day === today?.date && v.items.some(x => x.from <= today.minute && x.to > today.minute))
        return ['Идёт приём', 'active'];
    if (v.day === today?.date && v.end <= today.minute || today?.date && v.day < today.date)
        return ['Ожидает окончания визита', 'quiet'];
    return [v.status || 'Запланировано', 'quiet'];
}
function vasMasterUpcoming(v, today) {
    if (v.cancelled || v.completed || v.myPartCompleted || v.canComplete)
        return false;
    return !today?.date ? !!v.upcoming : v.day > today.date || v.day === today.date && v.end > today.minute;
}
function VasMasterVisit({ v, master, today, onFinish, onReview, onCancel }) {
    const [status, tone] = vasMasterStatus(v, today), review = v.reviewTargets?.find(r => r.master === master);
    const rows = v.items.slice().sort((a, b) => a.from - b.from);
    return React.createElement("article", { className: "vas-master-visit" },
        React.createElement("div", { className: "vas-master-visit__body" },
            React.createElement("div", { className: "vas-master-visit__heading" },
                React.createElement("h3", null, v.clientName || 'Клиент'),
                React.createElement("span", { className: 'vas-master-status vas-master-status--' + tone }, status)),
            React.createElement(FamilyVisitNote, { v: v }),
            React.createElement("div", { className: "vas-master-services" }, rows.map((x, i) => React.createElement("div", { key: i },
                React.createElement("span", { className: "vas-master-time" },
                    clock(x.from),
                    "\u2013",
                    clock(x.to)),
                React.createElement("span", null, x.name)))),
            React.createElement("div", { className: "vas-master-visit__foot" },
                React.createElement("span", null,
                    duration(v.ownMinutes ?? rows.reduce((n, x) => n + x.to - x.from, 0)),
                    " \u00B7 ",
                    cost(v.total)),
                v.canCancel && React.createElement("button", { type: "button", className: "outline vas-cancel-master", onClick: () => onCancel(v) }, "\u041E\u0442\u043C\u0435\u043D\u0438\u0442\u044C \u0437\u0430\u043F\u0438\u0441\u044C"),
                !v.cancelled && v.canComplete && !v.myPartCompleted && React.createElement("button", { type: "button", className: "outline", onClick: () => onFinish(v) }, "\u0417\u0430\u0432\u0435\u0440\u0448\u0438\u0442\u044C \u0441\u0432\u043E\u0438 \u0443\u0441\u043B\u0443\u0433\u0438"),
                !v.cancelled && v.completed && review?.canReview && React.createElement("button", { type: "button", className: "outline", onClick: () => onReview(v) }, "\u041E\u0446\u0435\u043D\u0438\u0442\u044C \u043A\u043B\u0438\u0435\u043D\u0442\u0430"),
                !v.cancelled && v.completed && review?.reviewed && React.createElement("span", { className: "vas-master-reviewed" },
                    React.createElement(Icon, { name: "check", size: 15 }),
                    "\u041E\u0446\u0435\u043D\u043A\u0430 \u043E\u0441\u0442\u0430\u0432\u043B\u0435\u043D\u0430")),
            !v.cancelled && v.myPartCompleted && !v.completed && React.createElement("p", { className: "vas-master-note" }, "\u041E\u0446\u0435\u043D\u0438\u0442\u044C \u043A\u043B\u0438\u0435\u043D\u0442\u0430 \u043C\u043E\u0436\u043D\u043E \u043F\u043E\u0441\u043B\u0435 \u0437\u0430\u0432\u0435\u0440\u0448\u0435\u043D\u0438\u044F \u0432\u0441\u0435\u0433\u043E \u0432\u0438\u0437\u0438\u0442\u0430.")));
}
function MasterWorkspace({ data, refresh, logout }) {
    const [tab, setTab] = useState(vasMasterTabs[0]), [term, search] = useState(''), [finish, setFinish] = useState(null), [review, setReview] = useState(null);
    const [cancel, setCancel] = useState(null);
    const [updating, setUpdating] = useState(false), [busy, wait] = useState(false), [error, warn] = useState(''), [notice, say] = useState(''), lock = useRef(false);
    const m = data.masterProfile, today = data.today;
    if (!m)
        return React.createElement("main", { className: "loading" },
            React.createElement("h1", null, "\u041A\u0430\u0431\u0438\u043D\u0435\u0442 \u043C\u0430\u0441\u0442\u0435\u0440\u0430"),
            React.createElement("p", null, "\u041F\u0440\u043E\u0444\u0438\u043B\u044C \u043C\u0430\u0441\u0442\u0435\u0440\u0430 \u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u0435\u043D. \u041E\u0431\u0440\u0430\u0442\u0438\u0442\u0435\u0441\u044C \u043A \u0445\u043E\u0441\u0442\u0443 \u0441\u0430\u043B\u043E\u043D\u0430."),
            React.createElement("button", { className: "outline", onClick: logout }, "\u0412\u044B\u0439\u0442\u0438"));
    const visits = (data.visits || []).map(v => ({ ...v, items: (v.items || []).filter(x => x.master === m.id) })).filter(v => v.items.length).sort((a, b) => a.day.localeCompare(b.day) || a.start - b.start);
    const next = visits.filter(v => vasMasterUpcoming(v, today)), past = visits.filter(v => !vasMasterUpcoming(v, today)).reverse();
    const pending = past.filter(v => v.canComplete && !v.cancelled && !v.myPartCompleted && !v.completed).length;
    const uniqueClients = new Map();
    for (const v of visits) {
        const group = uniqueClients.get(v.client) || { id: v.client, name: v.clientName || 'Клиент', rating: v.clientRating, count: 0, next: null, last: null };
        group.count++;
        group.last = v;
        group.rating = v.clientRating || group.rating;
        if (!group.next && vasMasterUpcoming(v, today))
            group.next = v;
        uniqueClients.set(v.client, group);
    }
    const clients = [...uniqueClients.values()].sort((a, b) => a.name.localeCompare(b.name, 'ru')).filter(c => c.name.toLocaleLowerCase('ru').includes(term.trim().toLocaleLowerCase('ru')));
    const list = tab === vasMasterTabs[0] ? next : past, groups = [];
    for (const v of list) {
        if (groups.at(-1)?.day !== v.day)
            groups.push({ day: v.day, entries: [] });
        groups.at(-1).entries.push(v);
    }
    const dateLabel = d => d === today?.date ? 'Сегодня, ' + prettyDate(d, { day: 'numeric', month: 'long' }) : prettyDate(d, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    function selectTab(t) { setTab(t); search(''); say(''); warn(''); }
    async function syncSchedule() {
        if (updating || lock.current)
            return;
        setUpdating(true);
        warn('');
        say('');
        try {
            refresh(await request('state'));
            say('Расписание обновлено.');
        }
        catch (e) {
            warn(e.message || 'Не удалось обновить расписание. Попробуйте ещё раз.');
        }
        finally {
            setUpdating(false);
        }
    }
    async function cancelVisit() {
        if (!cancel || lock.current)
            return;
        lock.current = true;
        wait(true);
        warn('');
        try {
            const latest = await request('cancel', { id: cancel.id });
            refresh(latest);
            setCancel(null);
            setTab(vasMasterTabs[1]);
            say('Запись отменена. Всё время визита освобождено.');
        }
        catch (e) {
            warn(e.message || 'Не удалось отменить запись. Попробуйте ещё раз.');
        }
        finally {
            lock.current = false;
            wait(false);
        }
    }
    async function completeVisit() {
        if (!finish || lock.current)
            return;
        lock.current = true;
        wait(true);
        warn('');
        try {
            const response = await request('complete', { id: finish.id });
            refresh(response);
            say(response.visits.find(v => v.id === finish.id)?.completed ? 'Визит завершён. Теперь можно оценить клиента.' : 'Ваши услуги завершены. Оценка станет доступна, когда завершится весь визит.');
            setFinish(null);
        }
        catch (e) {
            warn(e.message || 'Не удалось подтвердить услуги. Попробуйте ещё раз.');
        }
        finally {
            lock.current = false;
            wait(false);
        }
    }
    async function saveReview(scores) { refresh(await request('review', { id: review.id, master: m.id, ...scores })); say('Оценка клиента сохранена.'); }
    return React.createElement("main", { className: "dashboard vas-master-desk" },
        React.createElement("header", { className: "vas-master-header" },
            React.createElement("div", { className: "wordmark" },
                React.createElement(Mark, null),
                "VAS"),
            React.createElement("div", { className: "vas-master-header__right" },
                React.createElement("span", null, data.salon?.name || 'Салон красоты'),
                React.createElement("button", { className: "outline", type: "button", onClick: logout },
                    React.createElement(Icon, { name: "exit", size: 16 }),
                    "\u0412\u044B\u0439\u0442\u0438"))),
        React.createElement("div", { className: "vas-master-content" },
            React.createElement("div", { className: "vas-master-intro" },
                React.createElement("div", null,
                    React.createElement("div", { className: "vas-master-kicker" }, "\u0420\u0430\u0431\u043E\u0447\u0435\u0435 \u043F\u0440\u043E\u0441\u0442\u0440\u0430\u043D\u0441\u0442\u0432\u043E"),
                    React.createElement("h1", null, "\u041A\u0430\u0431\u0438\u043D\u0435\u0442 \u043C\u0430\u0441\u0442\u0435\u0440\u0430"))),
            React.createElement("section", { className: "vas-master-profile", "aria-label": "\u041C\u043E\u0439 \u043F\u0440\u043E\u0444\u0438\u043B\u044C" },
                React.createElement("div", { className: "vas-master-profile__identity" },
                    React.createElement("span", { "aria-hidden": "true", className: "vas-master-monogram" }, m.name.split(/\s+/).filter(Boolean).slice(0, 2).map(s => s[0]).join('')),
                    React.createElement("div", null,
                        React.createElement("h2", null, m.name),
                        React.createElement("p", null, m.job || 'Специалист салона'),
                        React.createElement(MasterPrivateDetails, { record: m }))),
                React.createElement("div", null,
                    React.createElement(MasterWeekView, { master: m, salon: data.salon }),
                    React.createElement(OvertimeControl, { master: m, salon: data.salon, today: today, refresh: refresh })),
                React.createElement("div", { className: "vas-master-profile__rating" },
                    React.createElement("span", { className: "vas-master-label" }, "\u0420\u0435\u0439\u0442\u0438\u043D\u0433 \u043E\u0442 \u043A\u043B\u0438\u0435\u043D\u0442\u043E\u0432"),
                    React.createElement(RatingBadge, { rating: m.rating, details: true }))),
            React.createElement("section", { className: "vas-master-agenda", "aria-labelledby": "vas-master-schedule" },
                React.createElement("div", { className: "vas-master-agenda__heading" },
                    React.createElement("h2", { id: "vas-master-schedule" }, tab === vasMasterTabs[3] ? 'Моё портфолио' : 'Мои записи'),
                    tab !== vasMasterTabs[3] && React.createElement("div", { className: "vas-master-agenda__tools" },
                        React.createElement("span", { className: "vas-master-total" },
                            "\u041F\u0440\u0435\u0434\u0441\u0442\u043E\u044F\u0449\u0438\u0445: ",
                            React.createElement("b", null, next.length)),
                        React.createElement("button", { type: "button", className: "vas-master-sync", disabled: updating, onClick: syncSchedule, "aria-label": "\u041E\u0431\u043D\u043E\u0432\u0438\u0442\u044C \u0440\u0430\u0441\u043F\u0438\u0441\u0430\u043D\u0438\u0435", title: "\u041E\u0431\u043D\u043E\u0432\u0438\u0442\u044C \u0440\u0430\u0441\u043F\u0438\u0441\u0430\u043D\u0438\u0435" },
                            React.createElement("svg", { "aria-hidden": "true", width: "17", height: "17", viewBox: "0 0 24 24", stroke: "currentColor", strokeWidth: "1.7", fill: "none", strokeLinecap: "round", strokeLinejoin: "round" },
                                React.createElement("path", { d: "M4 10a8 8 0 0 1 13.4-4L20 8.5M20 3.5v5h-5M20 14a8 8 0 0 1-13.4 4L4 15.5m0 5v-5h5" }))))),
                React.createElement("nav", { className: "vas-master-nav", "aria-label": "\u0420\u0430\u0437\u0434\u0435\u043B\u044B \u043A\u0430\u0431\u0438\u043D\u0435\u0442\u0430" }, vasMasterTabs.map(t => React.createElement("button", { type: "button", key: t, "aria-pressed": t === tab, onClick: () => selectTab(t) }, t))),
                pending > 0 && tab === vasMasterTabs[0] && React.createElement("button", { type: "button", className: "vas-master-reminder", onClick: () => selectTab(vasMasterTabs[1]) },
                    React.createElement(Icon, { name: "clock", size: 17 }),
                    React.createElement("span", null,
                        "\u0422\u0440\u0435\u0431\u0443\u044E\u0442 \u0437\u0430\u0432\u0435\u0440\u0448\u0435\u043D\u0438\u044F: ",
                        pending),
                    React.createElement(Icon, { name: "next", size: 16 })),
                notice && React.createElement("p", { role: "status", className: "notice" }, notice),
                error && !finish && !cancel && React.createElement("div", { role: "alert" }, error),
                tab === vasMasterTabs[3] ? React.createElement(MasterPortfolio, { key: m.id, master: m, branch: m.salon || data.salon?.id, own: true }) : tab === vasMasterTabs[2] ? React.createElement("div", { className: "vas-master-clients" },
                    uniqueClients.size > 0 && React.createElement("label", { className: "vas-master-search" },
                        React.createElement(Icon, { name: "search", size: 17 }),
                        React.createElement("input", { "aria-label": "\u041F\u043E\u0438\u0441\u043A \u043A\u043B\u0438\u0435\u043D\u0442\u0430 \u043F\u043E \u0438\u043C\u0435\u043D\u0438", type: "search", value: term, onChange: e => search(e.target.value), placeholder: "\u041F\u043E\u0438\u0441\u043A \u043F\u043E \u0438\u043C\u0435\u043D\u0438 \u043A\u043B\u0438\u0435\u043D\u0442\u0430" })),
                    clients.length === 0 ? React.createElement("div", { className: "vas-master-empty" },
                        React.createElement(Icon, { name: "user", size: 23 }),
                        React.createElement("b", null, term ? 'Клиент не найден' : 'Пока нет клиентов'),
                        React.createElement("span", null, term ? 'Попробуйте другое имя.' : 'Здесь появятся клиенты из ваших записей.')) : clients.map(c => React.createElement("article", { key: c.id, className: "vas-master-person" },
                        React.createElement("h3", null, c.name),
                        React.createElement("span", null,
                            "\u0417\u0430\u043F\u0438\u0441\u0435\u0439 \u043A \u0432\u0430\u043C: ",
                            c.count),
                        React.createElement("p", null,
                            c.next ? 'Ближайшая запись: ' : 'Последняя запись: ',
                            prettyDate((c.next || c.last).day, { day: 'numeric', month: 'long', year: 'numeric' }),
                            " \u00B7 ",
                            clock((c.next || c.last).start)),
                        React.createElement(RatingBadge, { rating: c.rating, label: "\u041F\u043E \u0432\u0430\u0448\u0438\u043C \u043E\u0446\u0435\u043D\u043A\u0430\u043C", details: true })))) : React.createElement("div", { className: "vas-master-days" },
                    !groups.length && React.createElement("div", { className: "vas-master-empty" },
                        React.createElement(Icon, { name: "calendar", size: 23 }),
                        React.createElement("b", null, tab === vasMasterTabs[0] ? 'Нет предстоящих записей' : 'История пока пуста'),
                        React.createElement("span", null, tab === vasMasterTabs[0] ? 'Здесь появятся назначенные вам визиты.' : 'Здесь будут завершённые и отменённые записи.')),
                    groups.map(g => React.createElement("section", { className: "vas-master-day", key: g.day },
                        React.createElement("h3", { className: "vas-master-date" }, dateLabel(g.day)),
                        g.entries.map(v => React.createElement(VasMasterVisit, { key: v.id, v: v, today: today, master: m.id, onCancel: v => { if (!updating) {
                                warn('');
                                say('');
                                setCancel(v);
                            } }, onFinish: v => { if (!updating) {
                                warn('');
                                say('');
                                setFinish(v);
                            } }, onReview: v => { if (!updating) {
                                say('');
                                setReview(v);
                            } } }))))))),
        cancel && React.createElement(Modal, { title: "\u041E\u0442\u043C\u0435\u043D\u0438\u0442\u044C \u0437\u0430\u043F\u0438\u0441\u044C?", close: () => { if (!lock.current) {
                warn('');
                setCancel(null);
            } } },
            React.createElement("p", null,
                React.createElement("strong", null, cancel.clientName || 'Клиент'),
                " \u00B7 ",
                prettyDate(cancel.day),
                React.createElement("br", null),
                "\u0412\u0430\u0448\u0438 \u0443\u0441\u043B\u0443\u0433\u0438: ",
                cancel.items.map(x => clock(x.from) + ' ' + x.name).join('; ')),
            cancel.items.length > 1 || cancel.hasOtherMasters ? React.createElement("p", { className: "vas-cancel-notice" },
                React.createElement("strong", null, "\u0411\u0443\u0434\u0435\u0442 \u043E\u0442\u043C\u0435\u043D\u0451\u043D \u0432\u0435\u0441\u044C \u0432\u0438\u0437\u0438\u0442."),
                " ",
                cancel.hasOtherMasters ? 'Отменятся и услуги других мастеров.' : 'Отменятся все услуги этой записи.',
                " \u041A\u043B\u0438\u0435\u043D\u0442\u0443 \u043F\u043E\u0442\u0440\u0435\u0431\u0443\u0435\u0442\u0441\u044F \u0437\u0430\u043F\u0438\u0441\u0430\u0442\u044C\u0441\u044F \u0437\u0430\u043D\u043E\u0432\u043E.") : React.createElement("p", null, "\u0412\u0440\u0435\u043C\u044F \u043E\u0441\u0432\u043E\u0431\u043E\u0434\u0438\u0442\u0441\u044F \u0434\u043B\u044F \u043D\u043E\u0432\u043E\u0439 \u0437\u0430\u043F\u0438\u0441\u0438. \u041E\u0442\u043C\u0435\u043D\u0451\u043D\u043D\u044B\u0439 \u0432\u0438\u0437\u0438\u0442 \u0441\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u0441\u044F \u0432 \u0438\u0441\u0442\u043E\u0440\u0438\u0438."),
            error && React.createElement("div", { role: "alert" }, error),
            React.createElement("div", { className: "vas-master-modal-actions" },
                React.createElement("button", { type: "button", className: "outline", disabled: busy, onClick: () => { warn(''); setCancel(null); } }, "\u041E\u0441\u0442\u0430\u0432\u0438\u0442\u044C \u0437\u0430\u043F\u0438\u0441\u044C"),
                React.createElement("button", { type: "button", className: "primary vas-master-confirm-cancel", disabled: busy, onClick: cancelVisit }, busy ? 'Отменяем…' : 'Да, отменить'))),
        finish && React.createElement(Modal, { title: "\u0417\u0430\u0432\u0435\u0440\u0448\u0438\u0442\u044C \u0441\u0432\u043E\u0438 \u0443\u0441\u043B\u0443\u0433\u0438?", close: () => { if (!lock.current)
                setFinish(null); } },
            React.createElement("p", null,
                React.createElement("strong", null, finish.clientName || 'Клиент'),
                " \u00B7 ",
                prettyDate(finish.day)),
            React.createElement("p", null, "\u041F\u043E\u0434\u0442\u0432\u0435\u0440\u0434\u0438\u0442\u0435, \u0447\u0442\u043E \u0432\u044B \u043E\u043A\u0430\u0437\u0430\u043B\u0438 \u0441\u0432\u043E\u0438 \u0443\u0441\u043B\u0443\u0433\u0438. \u0414\u0440\u0443\u0433\u0438\u0435 \u043C\u0430\u0441\u0442\u0435\u0440\u0430 \u043E\u0442\u043C\u0435\u0447\u0430\u044E\u0442 \u0441\u0432\u043E\u0438 \u0443\u0441\u043B\u0443\u0433\u0438 \u043E\u0442\u0434\u0435\u043B\u044C\u043D\u043E."),
            error && React.createElement("div", { role: "alert" }, error),
            React.createElement("div", { className: "vas-master-modal-actions" },
                React.createElement("button", { type: "button", className: "outline", disabled: busy, onClick: () => setFinish(null) }, "\u041D\u0430\u0437\u0430\u0434"),
                React.createElement("button", { type: "button", className: "primary", disabled: busy, onClick: completeVisit }, busy ? 'Сохраняем…' : 'Подтвердить'))),
        review && React.createElement(RatingForm, { kind: "client", name: review.clientName || 'Клиент', close: () => setReview(null), onSubmit: saveReview }));
}
const vasHostSections = { visits: 'Записи', clients: 'Клиенты', master: 'Мастера', service: 'Услуги', employee: 'Сотрудники', salon: 'Салон' };
function HostBooking({ data, clients, clientId, old, close, done }) {
    const [step, go] = useState(old ? 4 : clientId ? 2 : 1), [client, pick] = useState(old?.client || clientId || ''), [items, setItems] = useState([]), [cat, setCat] = useState('');
    const [slots, setSlots] = useState(null), [day, setDay] = useState(''), [start, setStart] = useState(null), [busy, wait] = useState(false), [error, warn] = useState('');
    const [overtimeSlots, setOvertimeSlots] = useState([]);
    const lock = useRef(false), alive = useRef(true), salon = data.salon;
    const activeMasters = data.masters.filter(m => m.active !== false && !m.archived && m.salon === salon.id);
    const catalog = { salon, masters: activeMasters, services: data.services.filter(s => s.salon === salon.id && s.active !== false && !s.archived && activeMasters.some(m => m.rates?.[s.id])) };
    const person = clients.find(c => c.id === client), lines = old?.items || items.map(x => ({ ...x, who: byId(catalog.masters, x.master)?.name || '', name: byId(catalog.services, x.service)?.name || '' }));
    const title = old ? 'Перенести запись' : 'Новая запись', total = sum(lines, 'price'), minutes = sum(lines, 'min'), name = person?.name || old?.clientName || 'Клиент';
    const params = () => old ? { id: old.id, slug: salon.id } : { slug: salon.id, client, items };
    function dismiss() { if (!lock.current)
        close(); }
    async function loadSlots(msg = '') {
        if (lock.current)
            return;
        lock.current = true;
        wait(true);
        warn('');
        setSlots(null);
        setDay('');
        setStart(null);
        try {
            const response = await request('slots', params());
            if (!alive.current)
                return;
            const s = response.slots || {};
            setSlots(s);
            setOvertimeSlots(response.overtimeSlots || []);
            const first = Object.keys(s).find(d => s[d]?.length) || Object.keys(s)[0] || '';
            setDay(first);
            go(4);
            warn(msg);
        }
        catch (e) {
            if (alive.current)
                warn(e.message || 'Не удалось загрузить время.');
        }
        finally {
            lock.current = false;
            if (alive.current)
                wait(false);
        }
    }
    useEffect(() => { alive.current = true; if (old)
        loadSlots(); return () => { alive.current = false; }; }, []);
    async function save() {
        if (lock.current || !day || start === null)
            return;
        lock.current = true;
        wait(true);
        warn('');
        try {
            const res = await request('book', { ...params(), day, start });
            if (alive.current) {
                done(res, (old ? 'Запись перенесена: ' : 'Запись создана: ') + name + ' · ' + prettyDate(day) + ' · ' + clock(start) + (res.emailQueued === true ? '. Письмо клиенту в очереди на отправку.' : ''));
                close();
            }
        }
        catch (e) {
            if (alive.current) {
                if (e.status === 409) {
                    lock.current = false;
                    go(4);
                    await loadSlots(e.message + ' Выберите свободное время.');
                }
                else
                    warn(e.message || 'Не удалось сохранить запись.');
            }
        }
        finally {
            lock.current = false;
            if (alive.current)
                wait(false);
        }
    }
    function prev() { warn(''); if (old)
        go(4);
    else
        go(Math.max(1, step - 1)); }
    return React.createElement(Modal, { title: title, close: dismiss, wide: true },
        React.createElement("div", { className: "vas-host-book" },
            React.createElement("div", { className: "vas-host-flow" },
                React.createElement("span", null, salon.name),
                React.createElement("b", null,
                    old ? 'Перенос · ' : '',
                    "\u0428\u0430\u0433 ",
                    old ? step - 3 : step,
                    " \u0438\u0437 ",
                    old ? 2 : 5)),
            step === 1 && React.createElement("div", { className: "vas-host-pick" },
                React.createElement("h3", null, "\u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u043A\u043B\u0438\u0435\u043D\u0442\u0430"),
                React.createElement("p", null, "\u0417\u0434\u0435\u0441\u044C \u0442\u043E\u043B\u044C\u043A\u043E \u043A\u043B\u0438\u0435\u043D\u0442\u044B, \u0443 \u043A\u043E\u0442\u043E\u0440\u044B\u0445 \u0443\u0436\u0435 \u0435\u0441\u0442\u044C \u0438\u043B\u0438 \u0431\u044B\u043B\u0430 \u0437\u0430\u043F\u0438\u0441\u044C \u0432 \u0432\u0430\u0448\u0435\u043C \u0441\u0430\u043B\u043E\u043D\u0435."),
                React.createElement("label", null,
                    "\u041A\u043B\u0438\u0435\u043D\u0442 \u0441\u0430\u043B\u043E\u043D\u0430",
                    React.createElement("select", { value: client, onChange: e => pick(e.target.value) },
                        React.createElement("option", { value: "" }, "\u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u043A\u043B\u0438\u0435\u043D\u0442\u0430"),
                        clients.map(c => React.createElement("option", { key: c.id, value: c.id },
                            c.name,
                            c.phone ? ' · ' + c.phone : c.email ? ' · ' + c.email : ''))))),
            step > 1 && step < 5 && React.createElement("div", { className: "vas-host-person-line" },
                React.createElement(Icon, { name: "user", size: 15 }),
                React.createElement("span", null, name)),
            step === 2 && React.createElement(Services, { data: catalog, items: items, update: setItems, cat: cat, setCat: setCat }),
            step === 3 && React.createElement(Masters, { items: items, data: catalog, update: setItems }),
            step === 4 && (slots && Object.keys(slots).length ? React.createElement(Times, { key: Object.keys(slots)[0], slots, day, setDay, start, setStart, overtimeSlots }) : React.createElement("div", { className: "vas-host-pick" },
                React.createElement("h3", null, "\u0414\u0430\u0442\u0430 \u0438 \u0432\u0440\u0435\u043C\u044F"),
                React.createElement("p", null, busy ? 'Проверяем расписание…' : 'Не удалось показать свободное время.'),
                !busy && React.createElement("button", { type: "button", className: "outline", onClick: () => loadSlots() }, "\u041E\u0431\u043D\u043E\u0432\u0438\u0442\u044C \u0432\u0440\u0435\u043C\u044F"))),
            step === 5 && React.createElement("div", { className: "vas-host-check" },
                React.createElement("h3", null, old ? 'Проверьте перенос' : 'Проверьте запись'),
                React.createElement("div", { className: "highlight" },
                    React.createElement(Icon, { name: "calendar", size: 21 }),
                    React.createElement("span", null,
                        React.createElement("b", null,
                            prettyDate(day),
                            " \u00B7 ",
                            clock(start),
                            "\u2013",
                            clock(start + minutes)),
                        React.createElement("small", null,
                            name,
                            " \u00B7 ",
                            salon.name))),
                isExtraTime(overtimeSlots, day, start) && React.createElement(ExtraTimeNote, null),
                React.createElement(Details, { items: lines, start: start }),
                React.createElement("div", { className: "vas-host-book-total" },
                    "\u0418\u0442\u043E\u0433\u043E ",
                    React.createElement("strong", null,
                        cost(total),
                        " \u00B7 ",
                        duration(minutes)))),
            error && React.createElement("div", { role: "alert" }, error),
            React.createElement("div", { className: "vas-host-book-actions" },
                React.createElement("button", { type: "button", className: "outline", disabled: busy, onClick: (step === 1 || (old && step === 4)) ? dismiss : prev }, (step === 1 || (old && step === 4)) ? 'Закрыть' : 'Назад'),
                React.createElement("button", { type: "button", className: "primary", disabled: busy || (step === 1 && !client) || (step === 2 && !items.length) || (step === 4 && (start === null || !day)), onClick: () => { if (step === 5)
                        save();
                    else if (step === 3)
                        loadSlots();
                    else {
                        warn('');
                        go(step + 1);
                    } } }, busy ? 'Подождите…' : step === 5 ? (old ? 'Подтвердить перенос' : 'Подтвердить запись') : step === 3 ? 'Выбрать время' : 'Продолжить'))));
}
function HostWorkspace({ data, refresh, logout }) {
    const [tab, setTab] = useState('visits'), [q, search] = useState(''), [notice, say] = useState(''), [error, warn] = useState('');
    const [editor, setEditor] = useState(null), [access, setAccess] = useState(null), [remove, setRemove] = useState(null), [booking, setBooking] = useState(null), [updating, wait] = useState(false);
    const salon = data.salon, owner = data.user;
    if (!salon || owner?.role !== 'host' || owner.salon !== salon.id)
        return React.createElement("main", { className: "loading" },
            React.createElement("h1", null, "\u041A\u0430\u0431\u0438\u043D\u0435\u0442 \u0441\u0430\u043B\u043E\u043D\u0430 \u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u0435\u043D"),
            React.createElement("p", null, "\u0414\u043B\u044F \u044D\u0442\u043E\u0433\u043E \u0430\u043A\u043A\u0430\u0443\u043D\u0442\u0430 \u043D\u0435 \u043D\u0430\u0437\u043D\u0430\u0447\u0435\u043D \u0434\u0435\u0439\u0441\u0442\u0432\u0443\u044E\u0449\u0438\u0439 \u0441\u0430\u043B\u043E\u043D."),
            React.createElement("button", { className: "outline", onClick: logout }, "\u0412\u044B\u0439\u0442\u0438"));
    const visits = (data.visits || []).filter(v => v.salon === salon.id), customers = new Set(visits.map(v => v.client));
    const clients = (data.users || []).filter(u => u.role === 'client' && customers.has(u.id) && !u.archived), staff = (data.users || []).filter(u => u.role === 'employee' && u.salon === salon.id && !u.archived);
    const masters = (data.masters || []).filter(m => m.salon === salon.id && !m.archived), services = (data.services || []).filter(s => s.salon === salon.id && !s.archived);
    const scoped = { ...data, salons: [salon], users: [...clients, ...staff], visits, masters, services }, bookable = clients.filter(c => c.active !== false);
    const available = services.some(s => s.active !== false && masters.some(m => m.active !== false && m.rates?.[s.id]));
    const entries = ({ clients, master: masters, service: services, employee: staff })[tab] || [], needle = q.trim().toLocaleLowerCase('ru');
    const filtered = entries.filter(x => [x.name, x.phone, x.email, x.job, x.category, x.account?.email].filter(Boolean).join(' ').toLocaleLowerCase('ru').includes(needle));
    function choose(t) { setTab(t); search(''); say(''); warn(''); }
    function startBooking(c = null, old = null) { say(''); warn(''); setBooking({ client: c, old }); }
    function saved(d, msg = 'Изменения сохранены.') { refresh(d); say(msg); warn(''); }
    async function sync() { if (updating)
        return; wait(true); warn(''); say(''); try {
        saved(await request('state', { slug: salon.id }), 'Данные салона обновлены.');
    }
    catch (e) {
        warn(e.message);
    }
    finally {
        wait(false);
    } }
    function deletion(type, x) { say(''); warn(''); setRemove({ type, id: type === 'masterAccount' ? x.accountId : x.id, name: x.name, detail: type === 'masterAccount' ? x.account?.email : x.email }); }
    async function archive() { if (!remove)
        return; const d = await request('archive', { id: remove.id, type: remove.type, confirm: true }); saved(d, (remove.type === 'masterAccount' ? 'Вход мастера удалён: ' : 'Удалено: ') + remove.name); }
    const firstTimes = visits.filter(v => v.upcoming && !v.cancelled).length, section = vasHostSections[tab];
    return React.createElement("main", { className: "dashboard vas-host-desk" },
        React.createElement("header", { className: "vas-host-header" },
            React.createElement("div", { className: "wordmark" },
                React.createElement(Mark, null),
                "VAS"),
            React.createElement("div", { className: "identity" },
                React.createElement("span", null,
                    owner.name,
                    React.createElement("small", null, "\u0410\u0434\u043C\u0438\u043D\u0438\u0441\u0442\u0440\u0430\u0442\u043E\u0440 \u0441\u0430\u043B\u043E\u043D\u0430 \u00B7 \u0425\u043E\u0441\u0442")),
                React.createElement(Tool, { name: "exit", label: "\u0412\u044B\u0439\u0442\u0438", onClick: logout }))),
        React.createElement("div", { className: "vas-host-body" },
            React.createElement("section", { className: "vas-host-hero", "aria-label": "\u0421\u0430\u043B\u043E\u043D \u0432 \u0443\u043F\u0440\u0430\u0432\u043B\u0435\u043D\u0438\u0438" },
                React.createElement("div", null,
                    React.createElement("div", { className: "vas-host-kicker" }, "\u041A\u0430\u0431\u0438\u043D\u0435\u0442 \u0441\u0430\u043B\u043E\u043D\u0430"),
                    React.createElement("h1", null, salon.name),
                    React.createElement("p", null,
                        React.createElement(Icon, { name: "pin", size: 15 }),
                        salon.address)),
                React.createElement("div", { className: "vas-host-counter" },
                    React.createElement("b", null, firstTimes),
                    React.createElement("span", null, "\u043F\u0440\u0435\u0434\u0441\u0442\u043E\u044F\u0449\u0438\u0445 \u0437\u0430\u043F\u0438\u0441\u0435\u0439"))),
            React.createElement("nav", { className: "vas-host-tabs", "aria-label": "\u0423\u043F\u0440\u0430\u0432\u043B\u0435\u043D\u0438\u0435 \u0441\u0430\u043B\u043E\u043D\u043E\u043C" }, Object.entries(vasHostSections).map(([k, t]) => React.createElement("button", { type: "button", key: k, "aria-pressed": tab === k, onClick: () => choose(k) }, t))),
            notice && React.createElement("p", { role: "status", className: "notice" }, notice),
            error && React.createElement("div", { role: "alert" }, error),
            React.createElement("div", { className: "vas-host-title" },
                React.createElement("h2", null, section === 'Салон' ? 'Профиль салона' : section),
                React.createElement("button", { className: "tool", type: "button", "aria-label": "\u041E\u0431\u043D\u043E\u0432\u0438\u0442\u044C \u0434\u0430\u043D\u043D\u044B\u0435 \u0441\u0430\u043B\u043E\u043D\u0430", title: "\u041E\u0431\u043D\u043E\u0432\u0438\u0442\u044C \u0434\u0430\u043D\u043D\u044B\u0435 \u0441\u0430\u043B\u043E\u043D\u0430", disabled: updating, onClick: sync },
                    React.createElement("svg", { "aria-hidden": "true", width: "18", height: "18", viewBox: "0 0 24 24", stroke: "currentColor", strokeWidth: "1.7", fill: "none", strokeLinecap: "round", strokeLinejoin: "round" },
                        React.createElement("path", { d: "M4 10a8 8 0 0 1 13.4-4L20 8.5M20 3.5v5h-5M20 14a8 8 0 0 1-13.4 4L4 15.5m0 5v-5h5" })))),
            tab === 'visits' ? React.createElement(React.Fragment, null,
                React.createElement("button", { type: "button", className: "primary", disabled: !bookable.length || !available, onClick: () => startBooking() },
                    React.createElement(Icon, { name: "plus", size: 17 }),
                    "\u0417\u0430\u043F\u0438\u0441\u0430\u0442\u044C \u043A\u043B\u0438\u0435\u043D\u0442\u0430"),
                !bookable.length ? React.createElement("p", { className: "vas-host-help" },
                    "\u041F\u0435\u0440\u0432\u0430\u044F \u0437\u0430\u043F\u0438\u0441\u044C \u043D\u043E\u0432\u043E\u0433\u043E \u043A\u043B\u0438\u0435\u043D\u0442\u0430 \u043E\u0444\u043E\u0440\u043C\u043B\u044F\u0435\u0442\u0441\u044F \u043F\u043E ",
                    React.createElement("a", { href: route.href('s', salon.id), target: "_blank", rel: "noreferrer" }, "\u0441\u0441\u044B\u043B\u043A\u0435 \u0441\u0430\u043B\u043E\u043D\u0430"),
                    ". \u041F\u043E\u0441\u043B\u0435 \u043D\u0435\u0451 \u043A\u043B\u0438\u0435\u043D\u0442 \u043F\u043E\u044F\u0432\u0438\u0442\u0441\u044F \u0437\u0434\u0435\u0441\u044C.") : !available && React.createElement("p", { className: "vas-host-help" }, "\u0427\u0442\u043E\u0431\u044B \u043E\u0442\u043A\u0440\u044B\u0442\u044C \u0437\u0430\u043F\u0438\u0441\u044C, \u043D\u0430\u0437\u043D\u0430\u0447\u044C\u0442\u0435 \u0443\u0441\u043B\u0443\u0433\u0443 \u0430\u043A\u0442\u0438\u0432\u043D\u043E\u043C\u0443 \u043C\u0430\u0441\u0442\u0435\u0440\u0443."),
                React.createElement(History, { data: scoped, refresh: refresh, staff: true, move: v => startBooking(null, v) })) : tab === 'salon' ? React.createElement("section", { className: "vas-host-studio" },
                React.createElement("div", null,
                    React.createElement("b", null, salon.name),
                    React.createElement("p", null, salon.address),
                    React.createElement("p", null,
                        React.createElement(Icon, { name: "clock", size: 16 }),
                        branchHours(salon),
                        salon.hasHours ? ' · МСК' : '')),
                React.createElement("div", { className: "vas-host-card-buttons" },
                    React.createElement("button", { type: "button", className: "outline", onClick: () => setEditor({ type: 'salon', record: salon }) },
                        React.createElement(Icon, { name: "edit", size: 15 }),
                        "\u0418\u0437\u043C\u0435\u043D\u0438\u0442\u044C \u0441\u0430\u043B\u043E\u043D"),
                    React.createElement("a", { className: "vas-host-public-link", href: route.href('s', salon.id), target: "_blank", rel: "noreferrer" }, "\u0421\u0442\u0440\u0430\u043D\u0438\u0446\u0430 \u0437\u0430\u043F\u0438\u0441\u0438 \u2197"))) : React.createElement(React.Fragment, null,
                React.createElement("div", { className: "vas-host-tools" },
                    React.createElement("label", { className: "vas-host-search" },
                        React.createElement(Icon, { name: "search", size: 17 }),
                        React.createElement("input", { "aria-label": 'Поиск: ' + section, type: "search", placeholder: tab === 'clients' ? 'Поиск по имени, почте или телефону' : 'Поиск по списку', value: q, onChange: e => search(e.target.value) })),
                    tab !== 'clients' && React.createElement("button", { type: "button", className: "primary", onClick: () => setEditor({ type: tab, record: {} }) },
                        React.createElement(Icon, { name: "plus", size: 16 }),
                        "\u0414\u043E\u0431\u0430\u0432\u0438\u0442\u044C ",
                        labels[tab])),
                tab === 'clients' && React.createElement("p", { className: "vas-host-help" }, "\u0422\u043E\u043B\u044C\u043A\u043E \u043A\u043B\u0438\u0435\u043D\u0442\u044B \u0441 \u0437\u0430\u043F\u0438\u0441\u044F\u043C\u0438 \u0432 \u044D\u0442\u043E\u043C \u0441\u0430\u043B\u043E\u043D\u0435. \u0418\u0445 \u0430\u043A\u043A\u0430\u0443\u043D\u0442\u044B \u0438 \u043F\u0430\u0440\u043E\u043B\u0438 \u0437\u0434\u0435\u0441\u044C \u043D\u0435 \u043C\u0435\u043D\u044F\u044E\u0442\u0441\u044F."),
                !filtered.length ? React.createElement("div", { className: "vas-host-empty" },
                    React.createElement(Icon, { name: "search", size: 21 }),
                    React.createElement("b", null, needle ? 'Ничего не найдено' : 'Список пока пуст'),
                    React.createElement("span", null, needle ? 'Попробуйте другое имя или название.' : tab === 'clients' ? 'После первого визита или бронирования клиент появится здесь.' : 'Добавьте первую запись в этот раздел.')) : React.createElement("div", { className: "vas-host-list" }, filtered.map(x => React.createElement("article", { className: "vas-host-card", key: x.id },
                    React.createElement("div", { className: "vas-host-card-main" },
                        React.createElement("h3", null, x.name),
                        x.active === false && React.createElement("span", { className: "vas-host-state" }, tab === 'clients' || tab === 'employee' ? 'Вход отключён' : 'Не участвует в записи'),
                        (tab === 'clients' || tab === 'employee') && React.createElement("p", { className: "vas-host-contact" }, [x.phone, x.email].filter(Boolean).join(' · ') || 'Контакты не указаны'),
                        tab === 'clients' && React.createElement(React.Fragment, null,
                            React.createElement("span", { className: "vas-host-muted" },
                                "\u0417\u0430\u043F\u0438\u0441\u0435\u0439 \u0432 \u044D\u0442\u043E\u043C \u0441\u0430\u043B\u043E\u043D\u0435: ",
                                visits.filter(v => v.client === x.id).length),
                            React.createElement(RatingBadge, { rating: x.rating, label: "\u0420\u0435\u0439\u0442\u0438\u043D\u0433 \u0432 \u044D\u0442\u043E\u043C \u0441\u0430\u043B\u043E\u043D\u0435", details: true })),
                        tab === 'service' && React.createElement("p", null,
                            x.category,
                            " \u00B7 \u041C\u0430\u0441\u0442\u0435\u0440\u043E\u0432: ",
                            masters.filter(m => m.active !== false && m.rates?.[x.id]).length),
                        tab === 'master' && React.createElement(React.Fragment, null,
                            React.createElement("p", null,
                                x.job,
                                " \u00B7 \u0423\u0441\u043B\u0443\u0433: ",
                                Object.keys(x.rates || {}).length),
                            React.createElement(RatingBadge, { label: "\u0420\u0435\u0439\u0442\u0438\u043D\u0433 \u043C\u0430\u0441\u0442\u0435\u0440\u0430", rating: x.rating, details: true }),
                            React.createElement(MasterPrivateDetails, { record: x }),
                            React.createElement("details", { className: "vas-host-week" },
                                React.createElement("summary", null, "\u0420\u0430\u0431\u043E\u0447\u0438\u0439 \u0433\u0440\u0430\u0444\u0438\u043A"),
                                React.createElement(MasterWeekView, { master: x, salon: salon })),
                            React.createElement(OvertimeControl, { master: x, salon: salon, today: data.today, refresh: refresh }),
                            React.createElement("div", { className: "vas-host-access" },
                                React.createElement("span", null, x.account ? (x.account.active && x.active !== false ? 'Вход разрешён' : 'Вход отключён') + ' · ' + x.account.email : 'Вход мастера не настроен'),
                                React.createElement("div", { className: "vas-host-card-buttons" },
                                    React.createElement("button", { type: "button", className: "outline", "aria-label": 'Доступ мастера: ' + x.name, onClick: () => setAccess(x) }, "\u0414\u043E\u0441\u0442\u0443\u043F \u043C\u0430\u0441\u0442\u0435\u0440\u0430"),
                                    x.account && x.accountId && React.createElement(DeleteAction, { type: "masterAccount", name: x.name, onClick: () => deletion('masterAccount', x) }))))),
                    React.createElement("div", { className: "vas-host-card-buttons" }, tab === 'clients' ? x.active !== false && available && React.createElement("button", { type: "button", className: "outline", "aria-label": 'Записать клиента: ' + x.name, onClick: () => startBooking(x.id) }, "\u0417\u0430\u043F\u0438\u0441\u0430\u0442\u044C") : React.createElement(React.Fragment, null,
                        React.createElement(Tool, { name: "edit", label: 'Изменить ' + x.name, onClick: () => setEditor({ type: tab, record: x }) }),
                        React.createElement(DeleteAction, { type: tab, name: x.name, onClick: () => deletion(tab, x) })))))))),
        editor && React.createElement(Editor, { type: editor.type, record: editor.record, data: scoped, close: () => setEditor(null), done: d => saved(d) }),
        access && React.createElement(MasterAccess, { record: { ...access, salonName: salon.name }, close: () => setAccess(null), done: d => saved(d, 'Доступ мастера сохранён.') }),
        remove && React.createElement(DeleteConfirm, { type: remove.type, name: remove.name, detail: remove.detail, close: () => setRemove(null), onConfirm: archive }),
        booking && React.createElement(HostBooking, { data: scoped, clients: bookable, clientId: booking.client, old: booking.old, close: () => setBooking(null), done: (d, m) => { setTab('visits'); saved(d, m); } }));
}
function CustomerRating({ user }) {
    return React.createElement("details", { className: "vasOwnRating" },
        React.createElement("summary", null,
            "\u041C\u043E\u0439 \u0440\u0435\u0439\u0442\u0438\u043D\u0433 ",
            user?.rating?.count > 0 ? '· ' + user.rating.average.toLocaleString('ru-RU', { maximumFractionDigits: 1 }) + ' из 5' : '· Нет оценок'),
        React.createElement(RatingBadge, { label: "\u041E\u0446\u0435\u043D\u043A\u0438 \u043E\u0442 \u0441\u043F\u0435\u0446\u0438\u0430\u043B\u0438\u0441\u0442\u043E\u0432", rating: user?.rating, details: true }));
}
function App() {
    const [data, setData] = useState(null), [error, warn] = useState(''), [busy, wait] = useState(false);
    const [step, go] = useState(1), [cat, setCat] = useState('Волосы'), [items, setItems] = useState([]);
    const [day, setDay] = useState(''), [start, setStart] = useState(null), [slots, setSlots] = useState({});
    const [auth, show] = useState(null), [after, setAfter] = useState(false), [old, transfer] = useState(null);
    const [success, confirm] = useState(null), [priority, setPriority] = useState([]), [overtimeSlots, setOvertimeSlots] = useState([]);
    const [mode, setMode] = useState('solo'), [groupEdit, setGroupEdit] = useState(null);
    const [familyDraft, setFamilyDraft] = useState(null), [activationMessage, tell] = useState('');
    const activation = route.query.get('activation'), recoverDraft = useRef(false);
    const recoveryText = 'Ссылка больше не действует. Войдите по паролю: если почта ещё не подтверждена, вы сможете запросить новое письмо.';
    function forgetActivationQuery() {
        if (!window.history?.replaceState)
            return;
        const here = new URL(location.href);
        here.searchParams.delete('activation');
        window.history.replaceState(window.history.state, '', here.pathname + here.search + here.hash);
    }
    async function restoreDraft(d, draft) {
        if (!draft || !d.salon || d.user?.role !== 'client')
            return false;
        if (draft.mode !== 'solo') {
            setFamilyDraft(draft);
            setMode(draft.mode);
            return true;
        }
        const selected = draft.members.map(x => {
            const rate = byId(d.masters, x.master)?.rates[x.service];
            return byId(d.services, x.service) && rate ? { ...x, ...rate } : null;
        });
        if (selected.some(x => !x)) {
            warn('Каталог обновился. Пожалуйста, выберите услуги и мастеров заново.');
            return true;
        }
        setItems(selected);
        setCat(byId(d.services, selected[0].service).category);
        if (draft.step < 3) {
            go(draft.step);
            return true;
        }
        wait(true);
        try {
            const latest = await request('slots', { slug: d.salon.id, items: selected });
            const dates = Object.keys(latest.slots);
            const sameTime = draft.start !== null && latest.slots[draft.day]?.includes(draft.start);
            const nextDay = latest.slots[draft.day]?.length ? draft.day : dates.find(k => latest.slots[k].length) || dates[0] || '';
            setSlots(latest.slots);
            setPriority(latest.prioritySlots || []);
            setOvertimeSlots(latest.overtimeSlots || []);
            setDay(nextDay);
            setStart(sameTime ? draft.start : null);
            go(sameTime ? 4 : 3);
            if (!sameTime && draft.start !== null)
                warn('Выбранное время больше недоступно. Выберите другое свободное время.');
        }
        catch (e) {
            go(2);
            fail(e);
        }
        finally {
            wait(false);
        }
        return true;
    }
    function rememberDraft() {
        if (!old && data?.salon && !recoverDraft.current)
            saveActivationDraft(data.salon.id, { mode: 'solo', step, day, start, members: items });
    }
    function fail(e) { warn(e.message === 'Failed to fetch' ? 'Нет связи с сервером. Попробуйте ещё раз.' : e.message); }
    const historyLink = route.query.get('view') === 'history';
    useEffect(() => {
        request('state').then(async (d) => {
            setData(d);
            if (activation === 'success' || activation === 'invalid') {
                forgetActivationQuery();
                if (activation === 'success' && d.user) {
                    tell('Почта подтверждена. Можно продолжить запись.');
                    await restoreDraft(d, popActivationDraft(d.salon?.id));
                }
                else if (d.user) {
                    tell('Ссылка больше не действует. Вы уже вошли и можете продолжить запись.');
                }
                else {
                    recoverDraft.current = true;
                    tell(activation === 'invalid' ? recoveryText : 'Почта подтверждена. Войдите по паролю, чтобы продолжить запись.');
                    login(false);
                }
                return;
            }
            if (historyLink) {
                if (d.user?.role === 'client')
                    go(6);
                else if (!d.user)
                    login(false);
            }
            else {
                applyChoice(d, route, setItems, setCat);
                if (!d.user && d.salon && route.query.get('auth') === 'register')
                    show('register');
            }
        }).catch(fail);
    }, []);
    useEffect(() => { document.title = route.adminEntry ? 'Администратор сервиса · VAS' : 'VAS · ' + (data?.salon?.name || 'Салон') + ' · Онлайн-запись'; }, [data?.salon]);
    function move(n) { warn(''); go(n); }
    function reset(n = 1) { tell(''); setFamilyDraft(null); setMode('solo'); setGroupEdit(null); setPriority([]); setOvertimeSlots([]); move(n); setItems([]); setDay(''); setStart(null); transfer(null); confirm(null); setCat('Волосы'); }
    function login(required) { show('login'); setAfter(required); }
    async function logged(d) {
        setData(d);
        show(null);
        if (recoverDraft.current) {
            recoverDraft.current = false;
            tell('');
            if (await restoreDraft(d, popActivationDraft(d.salon?.id)))
                return;
        }
        if (d.user.role !== 'client')
            reset();
        else if (!old && items.some(x => {
            const rate = byId(d.masters, x.master)?.rates[x.service];
            return !byId(d.services, x.service) || !rate || rate.min !== x.min || rate.price !== x.price;
        })) {
            reset();
            warn('Каталог обновился. Пожалуйста, выберите услуги заново.');
        }
        else if (after && !old)
            await restoreDraft(d, { mode: 'solo', step: 3, members: items, day, start });
        else if (after)
            move(4);
        else if (historyLink)
            move(6);
    }
    async function logout() {
        try {
            setData(await request('logout'));
            popActivationDraft(data.salon?.id);
            reset();
        }
        catch (e) {
            fail(e);
        }
    }
    async function list() {
        try {
            const latest = await request('state');
            setData(latest);
            reset(latest.user ? 6 : 1);
            if (!latest.user)
                login(false);
        }
        catch (e) {
            fail(e);
        }
    }
    async function moveGroup(v) {
        wait(true);
        warn('');
        try {
            const latest = await request('state', { slug: v.salon });
            const visits = (latest.visits || []).filter(row => row.group?.id === v.group.id).sort((a, b) => a.group.index - b.group.index);
            if (!latest.salon || visits.length !== v.group.count || visits.some(x => x.cancelled || !x.upcoming))
                throw Error('Эту группу больше нельзя перенести целиком.');
            setGroupEdit({ catalog: latest, visits });
            setMode(v.group.mode);
        }
        catch (e) {
            fail(e);
        }
        finally {
            wait(false);
        }
    }
    async function times(visit = null, notice = '') {
        wait(true);
        try {
            const d = await request('slots', { items, id: visit?.id, slug: visit?.salon || data?.salon?.id || slug });
            const dates = Object.keys(d.slots);
            const nextDay = d.prioritySlots?.[0]?.day || dates.find(dy => d.slots[dy].length) || dates[0];
            setPriority(d.prioritySlots || []);
            setOvertimeSlots(d.overtimeSlots || []);
            setDay(day && d.slots[day]?.length ? day : nextDay);
            setSlots(d.slots);
            setStart(null);
            transfer(visit);
            go(3);
            warn(notice);
        }
        catch (e) {
            if (e.status === 409 && !visit) {
                const fresh = await request('state');
                setData(fresh);
                reset();
            }
            fail(e);
        }
        finally {
            wait(false);
        }
    }
    if (!data)
        return React.createElement("div", { className: "loading" },
            error || 'Загрузка…',
            error && React.createElement("button", { className: "link", onClick: () => location.reload() }, "\u041F\u043E\u0432\u0442\u043E\u0440\u0438\u0442\u044C"));
    const user = data.user;
    if (route.adminEntry && user?.role !== 'admin')
        return React.createElement(AdminPortal, { data: data, done: logged });
    if (user?.role === 'host')
        return React.createElement(HostWorkspace, { data: data, refresh: setData, logout: logout });
    if (user?.role === 'master')
        return React.createElement(MasterWorkspace, { data: data, refresh: setData, logout: logout });
    if (user?.role === 'admin' || user?.role === 'employee')
        return React.createElement(Management, { data: data, refresh: setData, logout: logout });
    if (mode !== 'solo' && (groupEdit?.catalog.salon || data.salon))
        return React.createElement(FamilyBooking, { key: mode + (groupEdit?.visits[0].group.id || ''), mode: mode, draft: familyDraft, message: activationMessage, changeMode: m => { setFamilyDraft(null); setMode(m); }, data: data, refresh: setData, existing: groupEdit, history: list, back: () => { if (groupEdit)
                list();
            else {
                setFamilyDraft(null);
                setMode('solo');
            } } });
    if (!data.salon && !old)
        return React.createElement("main", { className: "dashboard" },
            React.createElement("header", null,
                React.createElement("div", { className: "wordmark" },
                    React.createElement(Mark, null),
                    "VAS"),
                user ? React.createElement("button", { className: "link", onClick: logout }, "\u0412\u044B\u0439\u0442\u0438") : React.createElement("button", { className: "account", onClick: () => login(false) },
                    React.createElement(Icon, { name: "user", size: 18 }),
                    "\u0412\u043E\u0439\u0442\u0438")),
            React.createElement("div", { className: "dashBody vas-closed-catalog" },
                React.createElement("h1", null, user ? 'Мои записи' : 'Запись в этот салон недоступна'),
                user ? React.createElement(React.Fragment, null,
                    React.createElement("p", { className: "hint" },
                        user.name,
                        " \u00B7 ",
                        user.email),
                    React.createElement(CustomerRating, { user: user }),
                    React.createElement(History, { data: data, refresh: setData, move: v => times(v), moveGroup: moveGroup })) : React.createElement("p", null, "\u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u0441\u0441\u044B\u043B\u043A\u0443 \u0434\u043B\u044F \u0437\u0430\u043F\u0438\u0441\u0438. \u0427\u0442\u043E\u0431\u044B \u043E\u0442\u043A\u0440\u044B\u0442\u044C \u043B\u0438\u0447\u043D\u044B\u0439 \u043A\u0430\u0431\u0438\u043D\u0435\u0442 \u0438\u043B\u0438 \u043F\u043E\u0441\u043C\u043E\u0442\u0440\u0435\u0442\u044C \u0441\u0432\u043E\u0438 \u0432\u0438\u0437\u0438\u0442\u044B, \u0432\u043E\u0439\u0434\u0438\u0442\u0435 \u0432 VAS."),
                error && React.createElement("div", { role: "alert" }, error)),
            auth && React.createElement(Auth, { mode: auth, set: show, close: () => show(null), done: logged, setup: data.setup, after: false, recovery: activationMessage }));
    const salon = old?.location || data.salon;
    const lines = old?.items || items.map(x => ({ ...x, who: byId(data.masters, x.master)?.name, name: byId(data.services, x.service)?.name }));
    const total = sum(lines, 'price'), minutes = sum(lines, 'min');
    const estimate = step === 1 && items.some(x => choices(byId(data.services, x.service), data.masters).some(m => m.rates[x.service].price > x.price));
    async function book() {
        wait(true);
        warn('');
        try {
            const d = await request('book', { id: old?.id, slug: salon.id, items, day, start });
            popActivationDraft(salon.id);
            tell('');
            confirm(byId(d.visits, d.confirmed));
            setData(d);
            move(5);
        }
        catch (e) {
            if (e.status === 409)
                await times(old, e.message);
            else if (e.status === 401) {
                reset();
                setData(await request('state'));
                login(false);
                warn('Войдите снова и выберите услуги.');
            }
            else
                fail(e);
        }
        finally {
            wait(false);
        }
    }
    function next() {
        if (step === 1)
            move(2);
        if (step === 2)
            times();
        if (step === 3)
            user ? move(4) : login(true);
        if (step === 4)
            book();
    }
    function prev() {
        if (old && step === 3)
            reset(6);
        else
            move(step - 1);
    }
    function update(v) { setItems(v); setStart(null); setDay(''); warn(''); }
    function repeatVisit(lines) {
        update(lines.map(({ service, master, price, min }) => ({ service, master, price, min })));
        setCat(byId(data.services, lines[0].service).category);
        move(2);
    }
    const account = step !== 6 && React.createElement("button", { className: "account", disabled: busy, onClick: () => user ? list() : login(false) },
        React.createElement(Icon, { name: user ? 'calendar' : 'user', size: 18 }),
        user ? 'Мои записи' : 'Войти');
    const nav = step <= 4;
    return React.createElement("main", { className: "booking" },
        React.createElement(Brand, { salon: salon, account: account }),
        React.createElement("div", { className: "panel" },
            React.createElement("div", { className: "top" },
                nav ? React.createElement("div", { className: "progress" },
                    step > 1 && React.createElement(Tool, { name: "back", label: "\u041D\u0430\u0437\u0430\u0434", onClick: prev, disabled: busy }),
                    React.createElement("span", null,
                        old ? 'Перенос' : 'Шаг',
                        " ",
                        old ? step - 2 : step,
                        " \u0438\u0437 ",
                        old ? 2 : 4),
                    React.createElement("div", { className: "dashes" }, Array.from({ length: old ? 2 : 4 }, (_, i) => React.createElement("i", { key: i, className: i < (old ? step - 2 : step) ? 'ink' : '' })))) : React.createElement("button", { className: "link", onClick: () => reset() }, "\u041D\u043E\u0432\u0430\u044F \u0437\u0430\u043F\u0438\u0441\u044C"),
                step === 6 ? React.createElement("button", { className: "account logout", onClick: logout },
                    React.createElement(Icon, { name: "exit", size: 18 }),
                    "\u0412\u044B\u0439\u0442\u0438") : account),
            activationMessage && !auth && React.createElement("p", { className: "vas-activation-message", role: "status" }, activationMessage),
            step === 1 && React.createElement(FamilyModes, { mode: "solo", onChange: setMode }),
            step === 1 && React.createElement(Services, { data: data, items: items, update: update, cat: cat, setCat: setCat, onRepeat: repeatVisit }),
            step === 2 && React.createElement(Masters, { items: items, data: data, update: update }),
            step === 3 && React.createElement(Times, { slots, day, setDay, start, setStart, priority, overtimeSlots }),
            step === 4 && React.createElement(React.Fragment, null,
                React.createElement("h1", null, old ? 'Проверьте перенос' : 'Проверьте запись'),
                React.createElement("div", { className: "scroll review" },
                    React.createElement("div", { className: "highlight" },
                        React.createElement(Icon, { name: "calendar", size: 23 }),
                        React.createElement("b", null,
                            prettyDate(day),
                            " \u00B7 ",
                            clock(start),
                            " \u2013 ",
                            clock(start + minutes))),
                    isExtraTime(overtimeSlots, day, start) && React.createElement(ExtraTimeNote, null),
                    React.createElement(Details, { items: lines, start: start }),
                    React.createElement("p", null,
                        user?.name,
                        React.createElement("small", null, user?.email)))),
            step === 5 && React.createElement("div", { className: "scroll success" },
                React.createElement("span", { className: "tick" },
                    React.createElement(Icon, { name: "check", size: 34 })),
                React.createElement("h1", null, old ? 'Запись перенесена' : 'Вы записаны'),
                React.createElement(Visit, { v: success }),
                React.createElement(BookingEmailReceipt, { queued: data.emailQueued }),
                React.createElement("button", { className: "primary", onClick: list }, "\u041F\u043E\u0441\u043C\u043E\u0442\u0440\u0435\u0442\u044C \u043C\u043E\u0438 \u0437\u0430\u043F\u0438\u0441\u0438")),
            step === 6 && React.createElement(React.Fragment, null,
                React.createElement("h1", null, "\u041C\u043E\u0438 \u0437\u0430\u043F\u0438\u0441\u0438"),
                React.createElement("p", { className: "hint" },
                    user?.name,
                    " \u00B7 ",
                    user?.email),
                React.createElement(CustomerRating, { user: user }),
                React.createElement(History, { data: data, refresh: setData, move: v => times(v), moveGroup: moveGroup })),
            error && React.createElement("div", { role: "alert" }, error),
            nav && React.createElement("footer", null,
                React.createElement("div", { className: "totals" },
                    React.createElement("div", null,
                        React.createElement("b", null,
                            estimate ? 'от ' : '',
                            cost(total)),
                        React.createElement("span", null),
                        React.createElement(Icon, { name: "clock", size: 16 }),
                        duration(minutes)),
                    items.length > 0 && step === 1 && React.createElement("small", null,
                        "\u0412\u044B\u0431\u0440\u0430\u043D\u043E \u0443\u0441\u043B\u0443\u0433: ",
                        items.length)),
                React.createElement("button", { className: "primary", disabled: busy || (!lines.length) || (step === 3 && start === null), onClick: next }, busy ? 'Подождите…' : step === 4 ? (old ? 'Подтвердить перенос' : 'Подтвердить запись') : step === 2 ? 'Выбрать время' : 'Продолжить'))),
        auth && React.createElement(Auth, { mode: auth, set: show, close: () => show(null), done: logged, setup: data.setup, after: after, onPending: rememberDraft, recovery: recoverDraft.current ? activationMessage : '' }));
}
ReactDOM.createRoot(document.getElementById('root')).render(route.showcase && !route.query.has('activation') ? React.createElement(SalonPage, { key: route.slug, route, request, Icon, Mark, Modal, RatingBadge, Auth }) : React.createElement(App, null));
