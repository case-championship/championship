"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  Scissors,
  LogOut,
  Plus,
  Trash2,
  Copy,
  Check,
  Users,
  Sparkles,
  CalendarClock,
  Link2,
  Phone,
  Clock,
  BadgeDollarSign,
} from "lucide-react";

type Shop = { id: number; name: string; slug: string; token: string };
type Master = { id: number; name: string; phone: string };
type Service = { id: number; name: string; duration_minutes: number; price_cents: number };
type Link = { master_id: number; service_id: number };
type Order = {
  id: number;
  booking_id?: string | null;
  datetime: string;
  status: string;
  customer_name: string;
  customer_phone: string;
  master_name: string;
  service_name: string;
  price_cents: number;
  duration_minutes: number;
};

export default function DashboardPage() {
  const router = useRouter();
  const [token, setToken] = useState<string | null>(null);
  const [shop, setShop] = useState<Shop | null>(null);
  const [masters, setMasters] = useState<Master[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [links, setLinks] = useState<Link[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // forms
  const [masterName, setMasterName] = useState("");
  const [masterPhone, setMasterPhone] = useState("");
  const [serviceName, setServiceName] = useState("");
  const [serviceDuration, setServiceDuration] = useState("60");
  const [servicePrice, setServicePrice] = useState("0");
  const [copied, setCopied] = useState(false);

  const bookingUrl = useMemo(() => {
    if (!shop) return "";
    if (typeof window === "undefined") return `/shop/${shop.slug}`;
    return `${window.location.origin}/shop/${shop.slug}`;
  }, [shop]);

  const load = useCallback(async (t: string) => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/shops/me", {
        headers: { Authorization: `Bearer ${t}` },
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Не удалось загрузить данные");
      setShop(data.shop);
      setMasters(data.masters);
      setServices(data.services);
      setLinks(data.links);
      setOrders(data.orders);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Не удалось загрузить данные");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = localStorage.getItem("bb_token");
    if (!t) {
      router.replace("/");
      return;
    }
    setToken(t);
    load(t);
  }, [load, router]);

  function flash(msg: string) {
    setNotice(msg);
    setTimeout(() => setNotice(""), 2000);
  }

  async function addMaster(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    const res = await fetch("/api/masters", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ name: masterName, phone: masterPhone }),
    });
    const data = await res.json();
    if (!res.ok) { setError(data.error || "Ошибка"); return; }
    setMasterName(""); setMasterPhone("");
    flash("Мастер добавлен");
    load(token);
  }

  async function removeMaster(id: number) {
    if (!token || !confirm("Удалить этого мастера?")) return;
    await fetch(`/api/masters/${id}`, { method: "DELETE", headers: { Authorization: `Bearer ${token}` } });
    load(token);
  }

  async function addService(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    const res = await fetch("/api/services", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        name: serviceName,
        duration_minutes: Number(serviceDuration),
        price_cents: Math.round(Number(servicePrice) * 100),
      }),
    });
    const data = await res.json();
    if (!res.ok) { setError(data.error || "Ошибка"); return; }
    setServiceName(""); setServiceDuration("60"); setServicePrice("0");
    flash("Услуга добавлена");
    load(token);
  }

  async function removeService(id: number) {
    if (!token || !confirm("Удалить эту услугу?")) return;
    await fetch(`/api/services/${id}`, { method: "DELETE", headers: { Authorization: `Bearer ${token}` } });
    load(token);
  }

  function isLinked(masterId: number, serviceId: number) {
    return links.some((l) => l.master_id === masterId && l.service_id === serviceId);
  }

  async function toggleLink(masterId: number, serviceId: number) {
    if (!token) return;
    const action = isLinked(masterId, serviceId) ? "unlink" : "link";
    await fetch("/api/master-services", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ master_id: masterId, service_id: serviceId, action }),
    });
    // optimistic
    setLinks((prev) =>
      action === "link"
        ? [...prev, { master_id: masterId, service_id: serviceId }]
        : prev.filter((l) => !(l.master_id === masterId && l.service_id === serviceId))
    );
  }

  async function cancelOrder(orderIds: number[]) {
    if (!token) return;
    if (!confirm("Отменить эту запись?")) return;
    for (const orderId of orderIds) {
      const res = await fetch(`/api/orders/${orderId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ action: "cancel" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Не удалось отменить запись");
        return;
      }
    }
    setOrders((prev) => prev.map((o) => (orderIds.includes(o.id) ? { ...o, status: "cancelled" } : o)));
    flash("Запись отменена");
  }

  const groupedOrders = (() => {
    const map = new Map<string, { key: string; datetime: string; status: string; customer_name: string; customer_phone: string; master_name: string; services: {name:string; duration_minutes:number; price_cents:number}[]; total_price_cents:number; total_duration_minutes:number; order_ids:number[] }>();
    for (const o of orders) {
      const key = o.booking_id || `single-${o.id}`;
      const g = map.get(key);
      if (!g) {
        map.set(key, { key, datetime: o.datetime, status: o.status, customer_name: o.customer_name, customer_phone: o.customer_phone, master_name: o.master_name, services: [{name:o.service_name,duration_minutes:o.duration_minutes,price_cents:o.price_cents}], total_price_cents:o.price_cents, total_duration_minutes:o.duration_minutes, order_ids:[o.id] });
      } else {
        g.services.push({name:o.service_name,duration_minutes:o.duration_minutes,price_cents:o.price_cents});
        g.total_price_cents += o.price_cents;
        g.total_duration_minutes += o.duration_minutes;
        g.order_ids.push(o.id);
        if (g.status !== 'booked' && o.status === 'booked') g.status = 'booked';
      }
    }
    return Array.from(map.values()).sort((a,b)=>+new Date(b.datetime)-+new Date(a.datetime));
  })();

  function signOut() {
    localStorage.removeItem("bb_token");
    router.push("/");
  }

  function copyLink() {
    navigator.clipboard.writeText(bookingUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  function fmtPrice(cents: number) {
    return new Intl.NumberFormat("ru-RU", { style: "currency", currency: "RUB", maximumFractionDigits: 0 }).format(cents / 100);
  }

  function fmtDate(iso: string) {
    const d = new Date(iso);
    return d.toLocaleString("ru-RU", { dateStyle: "medium", timeStyle: "short" });
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#faf8f6] text-[#6b625c]">
        Загружаем панель управления...
      </div>
    );
  }

  if (error && !shop) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#faf8f6] text-[#6b625c]">
        <p>{error}</p>
        <Button onClick={() => router.push("/")} className="bg-[#1f1a17] text-white">На главную</Button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#faf8f6]">
      <header className="border-b bg-white/80 backdrop-blur sticky top-0 z-10">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1f1a17] text-white">
              <Scissors size={18} />
            </div>
            <div>
              <div className="text-sm font-semibold text-[#1f1a17]">{shop?.name}</div>
              <div className="text-xs text-[#8a827c]">Панель управления салоном</div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {notice && <span className="text-xs text-[#2f7a45]">{notice}</span>}
            <button onClick={signOut} className="inline-flex items-center gap-1.5 text-sm text-[#6b625c] hover:text-[#1f1a17]">
              <LogOut size={15} /> Выйти
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-6 py-8">
        {error && <div className="rounded-lg border border-[#f2d6d3] bg-[#fff7f6] px-4 py-3 text-sm text-[#c44b3f]">{error}</div>}

        {/* Booking link */}
        <section className="rounded-2xl border border-[#e8e2dc] bg-white p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex items-center gap-2 text-sm font-medium text-[#1f1a17]">
                <Link2 size={16} className="text-[#8a827c]" />
                Ссылка для записи клиентов
              </div>
              <p className="mt-1 text-sm text-[#6b625c]">Разместите эту ссылку на сайте или в социальных сетях, чтобы клиенты могли записаться онлайн.</p>
            </div>
            <div className="flex items-center gap-2">
              <code className="rounded-md bg-[#f5f2ef] px-3 py-2 text-xs text-[#3d3733] text-nowrap">{bookingUrl}</code>
              <button onClick={copyLink} className="inline-flex items-center gap-1 rounded-md border border-[#ddd6cf] px-3 py-2 text-xs font-medium text-[#3d3733] hover:bg-[#faf8f6]">
                {copied ? <Check size={14} /> : <Copy size={14} />}
                {copied ? "Скопировано" : "Копировать"}
              </button>
            </div>
          </div>
        </section>

        <div className="grid gap-6 lg:grid-cols-2">
          {/* Masters */}
          <section className="rounded-2xl border border-[#e8e2dc] bg-white p-5">
            <div className="mb-4 flex items-center gap-2">
              <Users size={18} className="text-[#8a827c]" />
              <h2 className="text-base font-semibold text-[#1f1a17]">Мастера</h2>
              <span className="ml-auto rounded-full bg-[#f5f2ef] px-2 py-0.5 text-xs text-[#6b625c]">{masters.length}</span>
            </div>
            <form onSubmit={addMaster} className="mb-4 flex flex-col gap-2 sm:flex-row">
              <input
                value={masterName}
                onChange={(e) => setMasterName(e.target.value)}
                placeholder="Имя мастера"
                className="flex-1 rounded-lg border border-[#ddd6cf] px-3 py-2 text-sm outline-none focus:border-[#a39b94] focus:ring-2 focus:ring-[#e8e2dc]"
                required
              />
              <input
                value={masterPhone}
                onChange={(e) => setMasterPhone(e.target.value)}
                placeholder="Телефон (необязательно)"
                className="w-full sm:w-40 rounded-lg border border-[#ddd6cf] px-3 py-2 text-sm outline-none focus:border-[#a39b94] focus:ring-2 focus:ring-[#e8e2dc]"
              />
              <Button type="submit" className="h-9 bg-[#1f1a17] text-white hover:bg-[#3a3330] rounded-lg px-3">
                <Plus size={15} /> Добавить
              </Button>
            </form>
            <div className="space-y-2">
              {masters.length === 0 && <p className="text-sm text-[#8a827c] py-4 text-center">Мастеров пока нет. Добавьте первого мастера выше.</p>}
              {masters.map((m) => (
                <div key={m.id} className="flex items-center justify-between rounded-lg border border-[#efeae5] px-3 py-2.5">
                  <div>
                    <div className="text-sm font-medium text-[#1f1a17]">{m.name}</div>
                    {m.phone && <div className="flex items-center gap-1 text-xs text-[#8a827c]"><Phone size={11} />{m.phone}</div>}
                  </div>
                  <button onClick={() => removeMaster(m.id)} className="rounded-md p-1.5 text-[#a39b94] hover:bg-[#fbf0ef] hover:text-[#c44b3f]" title="Удалить">
                    <Trash2 size={15} />
                  </button>
                </div>
              ))}
            </div>
          </section>

          {/* Services */}
          <section className="rounded-2xl border border-[#e8e2dc] bg-white p-5">
            <div className="mb-4 flex items-center gap-2">
              <Sparkles size={18} className="text-[#8a827c]" />
              <h2 className="text-base font-semibold text-[#1f1a17]">Услуги</h2>
              <span className="ml-auto rounded-full bg-[#f5f2ef] px-2 py-0.5 text-xs text-[#6b625c]">{services.length}</span>
            </div>
            <form onSubmit={addService} className="mb-4 space-y-4">
              <input
                value={serviceName}
                onChange={(e) => setServiceName(e.target.value)}
                placeholder="Название услуги (например, Стрижка)"
                className="w-full rounded-lg border border-[#ddd6cf] px-3 py-2 text-sm outline-none focus:border-[#a39b94] focus:ring-2 focus:ring-[#e8e2dc]"
                required
              />
              <div className="flex gap-2">
                <label className="flex-1">
                  <span className="mb-1 block text-xs text-[#8a827c]">Длительность (мин)</span>
                  <input
                    type="number"
                    min={5}
                    step={5}
                    value={serviceDuration}
                    onChange={(e) => setServiceDuration(e.target.value)}
                    className="w-full rounded-lg border border-[#ddd6cf] px-3 py-2 text-sm outline-none focus:border-[#a39b94] focus:ring-2 focus:ring-[#e8e2dc]"
                    required
                  />
                </label>
                <label className="flex-1">
                  <span className="mb-1 block text-xs text-[#8a827c]">Цена (₽)</span>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={servicePrice}
                    onChange={(e) => setServicePrice(e.target.value)}
                    className="w-full rounded-lg border border-[#ddd6cf] px-3 py-2 text-sm outline-none focus:border-[#a39b94] focus:ring-2 focus:ring-[#e8e2dc]"
                    required
                  />
                </label>
                <div className="flex items-end">
                  <Button type="submit" className="h-9 bg-[#1f1a17] text-white hover:bg-[#3a3330] rounded-lg px-3">
                    <Plus size={15} /> Добавить
                  </Button>
                </div>
              </div>
            </form>
            <div className="space-y-2">
              {services.length === 0 && <p className="text-sm text-[#8a827c] py-4 text-center">Услуг пока нет. Добавьте услуги, которые вы оказываете.</p>}
              {services.map((s) => (
                <div key={s.id} className="flex items-center justify-between rounded-lg border border-[#efeae5] px-3 py-2.5">
                  <div>
                    <div className="text-sm font-medium text-[#1f1a17]">{s.name}</div>
                    <div className="mt-0.5 flex items-center gap-3 text-xs text-[#8a827c]">
                      <span className="inline-flex items-center gap-1"><Clock size={11} />{s.duration_minutes} мин</span>
                      <span className="inline-flex items-center gap-1"><BadgeDollarSign size={11} />{fmtPrice(s.price_cents)}</span>
                    </div>
                  </div>
                  <button onClick={() => removeService(s.id)} className="rounded-md p-1.5 text-[#a39b94] hover:bg-[#fbf0ef] hover:text-[#c44b3f]" title="Удалить">
                    <Trash2 size={15} />
                  </button>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Master-Service mapping */}
        <section className="rounded-2xl border border-[#e8e2dc] bg-white p-5">
          <div className="mb-1 flex items-center gap-2">
            <Link2 size={18} className="text-[#8a827c]" />
            <h2 className="text-base font-semibold text-[#1f1a17]">Кто какие услуги оказывает</h2>
          </div>
          <p className="mb-4 text-sm text-[#6b625c]">Отметьте, какие услуги выполняет каждый мастер. Клиенты увидят только доступные сочетания.</p>
          {masters.length === 0 || services.length === 0 ? (
            <p className="text-sm text-[#8a827c] py-4 text-center">Добавьте хотя бы одного мастера и одну услугу, чтобы настроить назначения.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[#efeae5] text-left text-xs text-[#8a827c]">
                    <th className="py-2 pr-4 font-medium">Мастер</th>
                    {services.map((s) => (
                      <th key={s.id} className="py-2 px-3 font-medium text-center min-w-[100px]">{s.name}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {masters.map((m) => (
                    <tr key={m.id} className="border-b border-[#f5f2ef] last:border-0">
                      <td className="py-3 pr-4 font-medium text-[#1f1a17]">{m.name}</td>
                      {services.map((s) => {
                        const on = isLinked(m.id, s.id);
                        return (
                          <td key={s.id} className="py-3 px-3 text-center">
                            <button
                              onClick={() => toggleLink(m.id, s.id)}
                              className={`inline-flex h-7 w-7 items-center justify-center rounded-md border transition-colors ${
                                on
                                  ? "border-[#1f1a17] bg-[#1f1a17] text-white"
                                  : "border-[#ddd6cf] bg-white text-transparent hover:border-[#a39b94]"
                              }`}
                              aria-label={`Toggle ${m.name} for ${s.name}`}
                            >
                              <Check size={14} />
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Orders */}
        <section className="rounded-2xl border border-[#e8e2dc] bg-white p-5">
          <div className="mb-4 flex items-center gap-2">
            <CalendarClock size={18} className="text-[#8a827c]" />
            <h2 className="text-base font-semibold text-[#1f1a17]">Последние записи</h2>
            <span className="ml-auto rounded-full bg-[#f5f2ef] px-2 py-0.5 text-xs text-[#6b625c]">{groupedOrders.length}</span>
          </div>
          {groupedOrders.length === 0 ? (
            <p className="text-sm text-[#8a827c] py-6 text-center">Записей пока нет. Когда клиенты запишутся по вашей ссылке, они появятся здесь.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[#efeae5] text-left text-xs text-[#8a827c]">
                    <th className="py-2 pr-3 font-medium">Когда</th>
                    <th className="py-2 pr-3 font-medium">Клиент</th>
                    <th className="py-2 pr-3 font-medium">Услуга</th>
                    <th className="py-2 pr-3 font-medium">Мастер</th>
                    <th className="py-2 pr-3 font-medium">Цена</th>
                    <th className="py-2 pr-3 font-medium">Статус</th>
                    <th className="py-2 font-medium">Действие</th>
                  </tr>
                </thead>
                <tbody>
                  {groupedOrders.map((o) => (
                    <tr key={o.key} className="border-b border-[#f5f2ef] last:border-0 align-top">
                      <td className="py-3 pr-3 whitespace-nowrap text-[#1f1a17]">{fmtDate(o.datetime)}</td>
                      <td className="py-3 pr-3">
                        <div className="text-[#1f1a17]">{o.customer_name}</div>
                        <div className="text-xs text-[#8a827c]">{o.customer_phone}</div>
                      </td>
                      <td className="py-3 pr-3 text-[#3d3733]">
                        <div>{o.services.map((s) => s.name).join(", ")}</div>
                        <div className="text-[#8a827c]">{o.total_duration_minutes} мин</div>
                      </td>
                      <td className="py-3 pr-3 text-[#3d3733]">{o.master_name}</td>
                      <td className="py-3 pr-3 text-[#3d3733]">{fmtPrice(o.total_price_cents)}</td>
                      <td className="py-3 pr-3">
                        <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                          o.status === "cancelled"
                            ? "bg-[#fbf0ef] text-[#c44b3f]"
                            : "bg-[#ecf7ee] text-[#2f7a45]"
                        }`}>
                          {o.status === "booked" ? "Забронировано" : o.status === "cancelled" ? "Отменено" : o.status}
                        </span>
                      </td>
                      <td className="py-3">
                        {o.status === "booked" ? (
                          <button
                            onClick={() => cancelOrder(o.order_ids)}
                            className="rounded-md border border-[#e7cfc9] px-2.5 py-1.5 text-xs font-medium text-[#c44b3f] hover:bg-[#fff7f6]"
                          >
                            Отменить
                          </button>
                        ) : (
                          <span className="text-xs text-[#a39b94]">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
