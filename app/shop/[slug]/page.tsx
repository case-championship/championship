"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Scissors, Clock, BadgeDollarSign, User, Calendar, Phone, Check, AlertCircle } from "lucide-react";

type Shop = { id: number; name: string; slug: string };
type Master = { id: number; name: string; phone: string };
type Service = { id: number; name: string; duration_minutes: number; price_cents: number };
type Link = { master_id: number; service_id: number };

function BookingPageContent() {
  const params = useParams<{ slug: string }>();
  const slug = params.slug;
  const [shop, setShop] = useState<Shop | null>(null);
  const [masters, setMasters] = useState<Master[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [links, setLinks] = useState<Link[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [serviceIds, setServiceIds] = useState<number[]>([]);
  const [masterId, setMasterId] = useState<number | null>(null);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [success, setSuccess] = useState<{ when: string; services: string[]; master: string; totalPrice: number; totalDuration: number } | null>(null);

  type DayAvailability = { date: string; status: "available" | "soldout"; slots: { time: string; available: boolean }[] };
  const [availability, setAvailability] = useState<DayAvailability[]>([]);
  const [availabilityLoading, setAvailabilityLoading] = useState(false);
  const [availabilityError, setAvailabilityError] = useState("");
  const [calendarFrom, setCalendarFrom] = useState(() => {
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  });

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const res = await fetch(`/api/public/${slug}`, { cache: "no-store" });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Не найдено");
        setShop(data.shop);
        setMasters(data.masters);
        setServices(data.services);
        setLinks(data.links);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Не удалось загрузить");
      } finally {
        setLoading(false);
      }
    }
    if (slug) load();
  }, [slug]);

  const availableMasters = useMemo(() => {
    if (serviceIds.length === 0) return [];
    return masters.filter((m) =>
      serviceIds.every((sid) => links.some((l) => l.master_id === m.id && l.service_id === sid))
    );
  }, [serviceIds, links, masters]);

  const selectedServices = useMemo(
    () => services.filter((s) => serviceIds.includes(s.id)),
    [services, serviceIds]
  );
  const selectedMaster = masters.find((m) => m.id === masterId);
  const totalPrice = selectedServices.reduce((sum, s) => sum + s.price_cents, 0);
  const totalDuration = selectedServices.reduce((sum, s) => sum + s.duration_minutes, 0);

  // Load availability when services/master/date window changes
  useEffect(() => {
    if (serviceIds.length === 0) {
      setAvailability([]);
      setAvailabilityError("");
      return;
    }
    let ignore = false;
    async function loadAvailability() {
      setAvailabilityLoading(true);
      setAvailabilityError("");
      try {
        const qs = new URLSearchParams({
          service_ids: serviceIds.join(","),
          from: calendarFrom,
          days: "14",
        });
        if (masterId) qs.set("master_id", String(masterId)); // optional future use
        const res = await fetch(`/api/public/${slug}/availability?${qs.toString()}`, { cache: "no-store" });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Не удалось загрузить доступное время");
        if (!ignore) {
          setAvailability(data.days || []);
          // keep selected date if still present, else pick first available day
          const days: DayAvailability[] = data.days || [];
          const current = days.find((d) => d.date === date);
          if (!current || current.status === "soldout") {
            const firstAvailable = days.find((d) => d.status === "available");
            const nextDate = firstAvailable?.date || days[0]?.date || "";
            setDate(nextDate);
            setTime("");
          } else {
            // if selected time no longer available
            const slot = current.slots.find((s) => s.time === time);
            if (time && (!slot || !slot.available)) setTime("");
          }
        }
      } catch (err: unknown) {
        if (!ignore) {
          setAvailabilityError(err instanceof Error ? err.message : "Не удалось загрузить доступное время");
          setAvailability([]);
        }
      } finally {
        if (!ignore) setAvailabilityLoading(false);
      }
    }
    loadAvailability();
    return () => { ignore = true; };
  }, [serviceIds, masterId, calendarFrom, slug]); // eslint-disable-line react-hooks/exhaustive-deps

  // reset master if it no longer fits; auto-select if only one option
  useEffect(() => {
    if (masterId && !availableMasters.some((m) => m.id === masterId)) {
      setMasterId(null);
    }
    if (!masterId && availableMasters.length === 1) {
      setMasterId(availableMasters[0].id);
    }
  }, [masterId, availableMasters]);

  function toggleService(id: number) {
    setServiceIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitError("");
    if (serviceIds.length === 0 || !masterId || !date || !time || !name.trim() || !phone.trim()) {
      setSubmitError("Пожалуйста, заполните все поля.");
      return;
    }
    const datetime = new Date(`${date}T${time}:00`);
    if (Number.isNaN(datetime.getTime())) {
      setSubmitError("Некорректная дата или время.");
      return;
    }
    if (datetime < new Date()) {
      setSubmitError("Пожалуйста, выберите время в будущем.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug,
          master_id: masterId,
          service_ids: serviceIds,
          datetime: datetime.toISOString(),
          customer_name: name.trim(),
          customer_phone: phone.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Не удалось записаться");
      localStorage.setItem(`bb_customer_phone_${slug}`, phone.trim());
      setSuccess({
        when: datetime.toLocaleString("ru-RU", { dateStyle: "full", timeStyle: "short" }),
        services: selectedServices.map((s) => s.name),
        master: selectedMaster?.name || "Мастер",
        totalPrice,
        totalDuration,
      });
    } catch (err: unknown) {
      setSubmitError(err instanceof Error ? err.message : "Не удалось записаться");
    } finally {
      setSubmitting(false);
    }
  }

  function fmtPrice(cents: number) {
    return new Intl.NumberFormat("ru-RU", { style: "currency", currency: "RUB", maximumFractionDigits: 0 }).format(cents / 100);
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#faf8f6] text-[#6b625c]">
        Загрузка...
      </div>
    );
  }

  if (error || !shop) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#faf8f6] px-6">
        <div className="max-w-md text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[#fbf0ef] text-[#c44b3f]">
            <AlertCircle size={22} />
          </div>
          <h1 className="text-xl font-semibold text-[#1f1a17]">Страница записи не найдена</h1>
          <p className="mt-2 text-sm text-[#6b625c]">{error || "Возможно, ссылка указана неверно."}</p>
        </div>
      </div>
    );
  }

  if (success) {
    return (
      <div className="min-h-screen bg-[#faf8f6] px-6 py-16">
        <div className="mx-auto max-w-lg rounded-2xl border border-[#e8e2dc] bg-white p-8 text-center shadow-sm">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-[#ecf7ee] text-[#2f7a45]">
            <Check size={26} />
          </div>
          <h1 className="text-2xl font-semibold text-[#1f1a17]">Вы записаны!</h1>
          <p className="mt-2 text-sm text-[#6b625c]">
            Ваша запись в <span className="font-medium text-[#3d3733]">{shop.name}</span> подтверждена.
          </p>
          <div className="mt-6 space-y-2 rounded-xl bg-[#faf8f6] p-4 text-left text-sm">
            <div className="flex justify-between gap-4"><span className="text-[#8a827c]">Услуги</span><span className="font-medium text-[#1f1a17] text-right">{success.services.join(", ")}</span></div>
            <div className="flex justify-between gap-4"><span className="text-[#8a827c]">Мастер</span><span className="font-medium text-[#1f1a17]">{success.master}</span></div>
            <div className="flex justify-between gap-4"><span className="text-[#8a827c]">Когда</span><span className="font-medium text-[#1f1a17]">{success.when}</span></div>
          </div>
          <p className="mt-6 text-xs text-[#8a827c]">Если нужно внести изменения, пожалуйста, свяжитесь с салоном напрямую.</p>
          <div className="mt-6 flex flex-col items-center gap-3">
            <Link
              href={`/shop/${slug}/orders`}
              className="inline-flex items-center rounded-lg bg-[#1f1a17] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#3a3330]"
            >
              Посмотреть мои записи
            </Link>
            <button
              onClick={() => { setSuccess(null); setServiceIds([]); setMasterId(null); setTime(""); setName(""); setPhone(""); setSubmitError(""); }}
              className="text-sm font-medium text-[#1f1a17] underline underline-offset-4 hover:text-[#6b625c]"
            >
              Записаться ещё раз
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#faf8f6]">
      <header className="border-b bg-white/70 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center gap-2 px-6 py-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1f1a17] text-white">
            <Scissors size={18} />
          </div>
          <span className="text-lg font-semibold tracking-tight text-[#1f1a17]">VAS</span>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-10">
        <div className="mb-8">
          <p className="text-sm font-medium text-[#8a827c]">Запись в</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight text-[#1f1a17] sm:text-4xl">{shop.name}</h1>
          <p className="mt-2 text-sm text-[#6b625c]">Выберите услуги, мастера и удобное время.</p>
        </div>

        <div className="grid gap-8 lg:grid-cols-5">
          <div className="space-y-6 lg:col-span-3">
            {/* Service */}
            <section>
              <h2 className="mb-3 text-sm font-semibold text-[#1f1a17]">
                <span className="mr-2 inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#1f1a17] text-xs text-white">1</span>
                Выберите услуги
              </h2>
              <p className="mb-3 text-xs text-[#8a827c]">Можно выбрать несколько услуг. Мы покажем только мастеров, которые выполняют все выбранные услуги.</p>
              {services.length === 0 ? (
                <p className="rounded-xl border border-dashed border-[#ddd6cf] p-6 text-sm text-[#8a827c]">
                  Этот салон ещё не добавил услуги. Пожалуйста, загляните позже.
                </p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {services.map((s) => {
                    const selected = serviceIds.includes(s.id);
                    const hasMaster = links.some((l) => l.service_id === s.id);
                    return (
                      <button
                        key={s.id}
                        onClick={() => toggleService(s.id)}
                        disabled={!hasMaster}
                        className={`rounded-xl border p-4 text-left transition-all ${
                          selected
                            ? "border-[#1f1a17] bg-white ring-1 ring-[#1f1a17]"
                            : "border-[#e8e2dc] bg-white hover:border-[#cfc6be]"
                        } ${!hasMaster ? "opacity-50 cursor-not-allowed" : ""}`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-start gap-2">
                            <span className={`mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded border ${selected ? "border-[#1f1a17] bg-[#1f1a17] text-white" : "border-[#cfc6be] bg-white text-transparent"}`}>
                              <Check size={10} />
                            </span>
                            <span className="font-medium text-[#1f1a17]">{s.name}</span>
                          </div>
                          <span className="text-sm font-medium text-[#3d3733]">{fmtPrice(s.price_cents)}</span>
                        </div>
                        <div className="mt-2 flex items-center gap-1 text-xs text-[#8a827c] pl-6">
                          <Clock size={12} /> {s.duration_minutes} мин
                        </div>
                        {!hasMaster && <div className="mt-2 text-xs text-[#b07a6f] pl-6">Мастер пока не назначен</div>}
                      </button>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Master */}
            <section>
              <h2 className="mb-3 text-sm font-semibold text-[#1f1a17]">
                <span className="mr-2 inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#1f1a17] text-xs text-white">2</span>
                Выберите мастера
              </h2>
              {serviceIds.length === 0 ? (
                <p className="text-sm text-[#8a827c]">Сначала выберите услугу, чтобы увидеть доступных мастеров.</p>
              ) : availableMasters.length === 0 ? (
                <p className="text-sm text-[#8a827c]">Для этой услуги пока нет доступных мастеров.</p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {availableMasters.map((m) => {
                    const selected = m.id === masterId;
                    return (
                      <button
                        key={m.id}
                        onClick={() => setMasterId(m.id)}
                        className={`flex items-center gap-3 rounded-xl border p-4 text-left transition-all ${
                          selected
                            ? "border-[#1f1a17] bg-white ring-1 ring-[#1f1a17]"
                            : "border-[#e8e2dc] bg-white hover:border-[#cfc6be]"
                        }`}
                      >
                        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#f5f2ef] text-[#6b625c]">
                          <User size={18} />
                        </div>
                        <div>
                          <div className="font-medium text-[#1f1a17]">{m.name}</div>
                          {m.phone && <div className="text-xs text-[#8a827c]">{m.phone}</div>}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Date/time */}
            <section>
              <h2 className="mb-3 text-sm font-semibold text-[#1f1a17]">
                <span className="mr-2 inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#1f1a17] text-xs text-white">3</span>
                Выберите дату и время
              </h2>

              {serviceIds.length === 0 ? (
                <p className="text-sm text-[#8a827c]">Сначала выберите услуги, чтобы увидеть доступные дни и время.</p>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-xs text-[#8a827c]">Шаг времени — 30 минут. Недоступные слоты уже заняты.</p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const d = new Date(`${calendarFrom}T00:00:00`);
                          d.setDate(d.getDate() - 14);
                          const today = new Date(); today.setHours(0,0,0,0);
                          if (d < today) {
                            const pad = (n:number)=>String(n).padStart(2,"0");
                            setCalendarFrom(`${today.getFullYear()}-${pad(today.getMonth()+1)}-${pad(today.getDate())}`);
                          } else {
                            const pad = (n:number)=>String(n).padStart(2,"0");
                            setCalendarFrom(`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`);
                          }
                        }}
                        className="rounded-md border border-[#ddd6cf] px-2.5 py-1.5 text-xs text-[#3d3733] hover:bg-[#faf8f6]"
                      >
                        ← Раньше
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const d = new Date(`${calendarFrom}T00:00:00`);
                          d.setDate(d.getDate() + 14);
                          const pad = (n:number)=>String(n).padStart(2,"0");
                          setCalendarFrom(`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`);
                        }}
                        className="rounded-md border border-[#ddd6cf] px-2.5 py-1.5 text-xs text-[#3d3733] hover:bg-[#faf8f6]"
                      >
                        Позже →
                      </button>
                    </div>
                  </div>

                  {availabilityError && (
                    <div className="rounded-lg border border-[#f2d6d3] bg-[#fff7f6] px-3 py-2 text-sm text-[#c44b3f]">{availabilityError}</div>
                  )}

                  <div>
                    <div className="mb-2 flex items-center gap-1.5 text-xs text-[#6b625c]"><Calendar size={13} /> Дата</div>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
                      {(availabilityLoading ? Array.from({length: 14}).map((_,i)=>({date:`loading-${i}`,status:"soldout" as const,slots:[]})) : availability).map((d) => {
                        if (d.date.startsWith("loading-")) {
                          return <div key={d.date} className="h-[74px] animate-pulse rounded-xl border border-[#ece7e2] bg-[#f6f3f0]" />;
                        }
                        const selected = date === d.date;
                        const soldout = d.status === "soldout";
                        const dt = new Date(`${d.date}T00:00:00`);
                        const dayName = dt.toLocaleDateString("ru-RU", { weekday: "short" });
                        const dayNum = dt.toLocaleDateString("ru-RU", { day: "numeric", month: "short" });
                        return (
                          <button
                            key={d.date}
                            type="button"
                            disabled={soldout}
                            onClick={() => { setDate(d.date); setTime(""); }}
                            className={`rounded-xl border px-2 py-3 text-left transition-all ${
                              selected
                                ? "border-[#1f1a17] bg-white ring-1 ring-[#1f1a17]"
                                : soldout
                                ? "border-[#eee8e3] bg-[#f7f4f1] text-[#a8a19a] cursor-not-allowed"
                                : "border-[#e8e2dc] bg-white hover:border-[#cfc6be]"
                            }`}
                          >
                            <div className="text-[11px] uppercase tracking-wide text-[#8a827c]">{dayName}</div>
                            <div className={`mt-1 text-sm font-medium ${soldout ? "text-[#a8a19a]" : "text-[#1f1a17]"}`}>{dayNum}</div>
                            <div className={`mt-2 text-[11px] ${soldout ? "text-[#b0a8a1]" : "text-[#2f7a45]"}`}>
                              {soldout ? "Нет мест" : "Есть места"}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <div className="mb-2 flex items-center gap-1.5 text-xs text-[#6b625c]"><Clock size={13} /> Время</div>
                    {!date ? (
                      <p className="text-sm text-[#8a827c]">Выберите дату.</p>
                    ) : (
                      (() => {
                        const day = availability.find((d) => d.date === date);
                        const slots = day?.slots || [];
                        if (availabilityLoading) return <p className="text-sm text-[#8a827c]">Загружаем свободное время...</p>;
                        if (!day) return <p className="text-sm text-[#8a827c]">Нет данных по выбранному дню.</p>;
                        return (
                          <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 md:grid-cols-8">
                            {slots.map((s) => {
                              const selected = time === s.time;
                              return (
                                <button
                                  key={s.time}
                                  type="button"
                                  disabled={!s.available}
                                  onClick={() => setTime(s.time)}
                                  className={`rounded-lg border px-2 py-2 text-sm transition-all ${
                                    selected
                                      ? "border-[#1f1a17] bg-[#1f1a17] text-white"
                                      : s.available
                                      ? "border-[#ddd6cf] bg-white text-[#1f1a17] hover:border-[#a39b94]"
                                      : "border-[#ece7e2] bg-[#f7f4f1] text-[#b5ada6] cursor-not-allowed line-through"
                                  }`}
                                  title={s.available ? "Свободно" : "Занято"}
                                >
                                  {s.time}
                                </button>
                              );
                            })}
                          </div>
                        );
                      })()
                    )}
                    <div className="mt-3 flex flex-wrap gap-3 text-[11px] text-[#8a827c]">
                      <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#2f7a45]"></span>доступно</span>
                      <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#d8d1ca]"></span>занято/недоступно</span>
                    </div>
                  </div>
                </div>
              )}
            </section>
          </div>

          {/* Summary / contact */}
          <div className="lg:col-span-2 flex flex-col gap-3">
            <form onSubmit={submit} className="sticky top-24 rounded-2xl border border-[#e8e2dc] bg-white p-5 shadow-sm">
              <h2 className="text-base font-semibold text-[#1f1a17]">Ваши данные</h2>
              <p className="mt-1 text-sm text-[#6b625c]">Мы передадим их салону для оформления записи.</p>

              <div className="mt-5 space-y-3">
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-[#3d3733]">Ваше имя</span>
                  <div className="relative">
                    <User size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#a39b94]" />
                    <input
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Имя и фамилия"
                      className="w-full rounded-lg border border-[#ddd6cf] py-2.5 pl-9 pr-3 text-sm outline-none focus:border-[#a39b94] focus:ring-2 focus:ring-[#e8e2dc]"
                      required
                    />
                  </div>
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-[#3d3733]">Номер телефона</span>
                  <div className="relative">
                    <Phone size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#a39b94]" />
                    <input
                      value={phone}
                      type="tel"
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="79990000000"
                      className="w-full rounded-lg border border-[#ddd6cf] py-2.5 pl-9 pr-3 text-sm outline-none focus:border-[#a39b94] focus:ring-2 focus:ring-[#e8e2dc]"
                      required
                    />
                  </div>
                </label>
              </div>

              <div className="mt-5 rounded-xl bg-[#faf8f6] p-4 text-sm">
                <div className="mb-2 text-xs font-medium uppercase tracking-wide text-[#8a827c]">Детали записи</div>
                <div className="space-y-1.5">
                  <div className="flex justify-between gap-3"><span className="text-[#6b625c]">Услуги</span><span className="text-[#1f1a17] font-medium text-right">{selectedServices.length ? selectedServices.map((s) => s.name).join(", ") : "—"}</span></div>
                  <div className="flex justify-between gap-3"><span className="text-[#6b625c]">Мастер</span><span className="text-[#1f1a17]">{selectedMaster?.name || "—"}</span></div>
                  <div className="flex justify-between gap-3"><span className="text-[#6b625c]">Когда</span><span className="text-[#1f1a17]">{date && time ? `${date} ${time}` : "—"}</span></div>
                  <div className="flex justify-between gap-3"><span className="text-[#6b625c]">Длительность</span><span className="text-[#1f1a17]">{selectedServices.length ? `${totalDuration} мин` : "—"}</span></div>
                  <div className="flex justify-between gap-3 border-t border-[#e8e2dc] pt-2 mt-2"><span className="text-[#6b625c]">Итого</span><span className="text-[#1f1a17] font-semibold">{selectedServices.length ? fmtPrice(totalPrice) : "—"}</span></div>
                </div>
              </div>

              {submitError && (
                <div className="mt-4 rounded-lg border border-[#f2d6d3] bg-[#fff7f6] px-3 py-2 text-sm text-[#c44b3f]">
                  {submitError}
                </div>
              )}

              <p className="mt-3 text-center text-[11px] text-[#8a827c]">Оплата сейчас не требуется. Оплатите в салоне.</p>
              <Button
                type="submit"
                disabled={submitting}
                className="mt-1 w-full h-10 bg-[#1f1a17] text-white hover:bg-[#3a3330] rounded-lg"
              >
                {submitting ? "Оформляем запись..." : "Подтвердить запись"}
              </Button>

              <Link className="relative" href={`/shop/${slug}/orders`}>
                <Button className="mt-3 w-full h-10" variant="outline">Посмотреть мои записи</Button>
              </Link>
            </form>
          </div>
        </div>
      </main>
    </div>
  );
}

export default function BookingPage() {
  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center bg-[#faf8f6] text-[#6b625c]">Загрузка...</div>}>
      <BookingPageContent />
    </Suspense>
  );
}
