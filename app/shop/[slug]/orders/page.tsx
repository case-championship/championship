"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Scissors, Phone, CalendarClock, ArrowLeft, Search, AlertCircle } from "lucide-react";

type Shop = { id: number; name: string; slug: string };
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

function OrdersPageContent() {
  const params = useParams<{ slug: string }>();
  const slug = params.slug;
  const storageKey = useMemo(() => `bb_customer_phone_${slug}`, [slug]);

  const [shop, setShop] = useState<Shop | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [loadedFor, setLoadedFor] = useState("");

  useEffect(() => {
    const saved = localStorage.getItem(storageKey) || "";
    if (saved) {
      setPhone(saved);
      void load(saved);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey]);

  async function load(phoneToLoad: string) {
    const p = phoneToLoad.trim();
    if (!p) {
      setError("Введите номер телефона");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/public/${slug}/orders?phone=${encodeURIComponent(p)}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Не удалось загрузить записи");
      setShop(data.shop);
      setOrders(data.orders);
      setLoadedFor(p);
      localStorage.setItem(storageKey, p);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Не удалось загрузить записи");
      setOrders([]);
    } finally {
      setLoading(false);
    }
  }

  function fmtPrice(cents: number) {
    return new Intl.NumberFormat("ru-RU", { style: "currency", currency: "RUB", maximumFractionDigits: 0 }).format(cents / 100);
  }

  function fmtDate(iso: string) {
    const d = new Date(iso);
    return d.toLocaleString("ru-RU", { dateStyle: "long", timeStyle: "short" });
  }

  function statusLabel(status: string) {
    if (status === "booked") return "Забронировано";
    if (status === "cancelled") return "Отменено";
    return status;
  }

  const grouped = useMemo(() => {
    const map = new Map<string, { key: string; booking_id: string | null; datetime: string; status: string; master_name: string; services: {name:string; price_cents:number; duration_minutes:number}[]; total_price_cents:number; total_duration_minutes:number; order_ids:number[] }>();
    for (const o of orders) {
      const key = o.booking_id || `single-${o.id}`;
      const g = map.get(key);
      if (!g) {
        map.set(key, {
          key,
          booking_id: o.booking_id ?? null,
          datetime: o.datetime,
          status: o.status,
          master_name: o.master_name,
          services: [{ name: o.service_name, price_cents: o.price_cents, duration_minutes: o.duration_minutes }],
          total_price_cents: o.price_cents,
          total_duration_minutes: o.duration_minutes,
          order_ids: [o.id],
        });
      } else {
        g.services.push({ name: o.service_name, price_cents: o.price_cents, duration_minutes: o.duration_minutes });
        g.total_price_cents += o.price_cents;
        g.total_duration_minutes += o.duration_minutes;
        g.order_ids.push(o.id);
        // if any booked keep booked, else cancelled
        if (g.status !== "booked" && o.status === "booked") g.status = "booked";
      }
    }
    return Array.from(map.values()).sort((a,b) => +new Date(b.datetime) - +new Date(a.datetime));
  }, [orders]);

  async function cancelBooking(orderIds: number[]) {
    const p = phone.trim();
    if (!p) return;
    if (!confirm("Отменить эту запись?")) return;
    setError("");
    for (const orderId of orderIds) {
      const res = await fetch(`/api/orders/${orderId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "cancel", phone: p, slug }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Не удалось отменить запись");
        return;
      }
    }
    setOrders((prev) => prev.map((o) => (orderIds.includes(o.id) ? { ...o, status: "cancelled" } : o)));
  }

  return (
    <div className="min-h-screen bg-[#faf8f6]">
      <header className="border-b bg-white/70 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-6 py-4">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1f1a17] text-white">
              <Scissors size={18} />
            </div>
            <span className="text-lg font-semibold tracking-tight text-[#1f1a17]">BeautyBook</span>
          </div>
          <Link href={`/shop/${slug}`} className="inline-flex items-center gap-1.5 text-sm text-[#6b625c] hover:text-[#1f1a17]">
            <ArrowLeft size={15} />
            К записи
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-6 py-10">
        <div className="mb-8">
          <p className="text-sm font-medium text-[#8a827c]">Мои записи</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight text-[#1f1a17]">
            {shop?.name ? `Записи в ${shop.name}` : "Ваши записи"}
          </h1>
          <p className="mt-2 text-sm text-[#6b625c]">
            Введите номер телефона, который вы указывали при записи, чтобы увидеть свои визиты.
          </p>
        </div>

        <section className="rounded-2xl border border-[#e8e2dc] bg-white p-5 shadow-sm">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void load(phone);
            }}
            className="flex flex-col gap-3 sm:flex-row"
          >
            <label className="flex-1">
              <span className="mb-1.5 block text-xs font-medium text-[#3d3733]">Номер телефона</span>
              <div className="relative">
                <Phone size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#a39b94]" />
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+7 (999) 000-00-00"
                  className="w-full rounded-lg border border-[#ddd6cf] py-2.5 pl-9 pr-3 text-sm outline-none focus:border-[#a39b94] focus:ring-2 focus:ring-[#e8e2dc]"
                />
              </div>
            </label>
            <div className="flex items-end">
              <Button type="submit" disabled={loading} className="h-10 bg-[#1f1a17] text-white hover:bg-[#3a3330] rounded-lg px-4">
                <Search size={15} className="mr-1.5" />
                {loading ? "Ищем..." : "Показать записи"}
              </Button>
            </div>
          </form>

          {error && (
            <div className="mt-4 flex items-start gap-2 rounded-lg border border-[#f2d6d3] bg-[#fff7f6] px-3 py-2 text-sm text-[#c44b3f]">
              <AlertCircle size={16} className="mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </section>

        <section className="mt-6 space-y-3">
          {loadedFor && grouped.length === 0 && !loading && !error && (
            <div className="rounded-2xl border border-dashed border-[#ddd6cf] bg-white p-8 text-center">
              <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-[#f5f2ef] text-[#8a827c]">
                <CalendarClock size={20} />
              </div>
              <p className="text-sm font-medium text-[#1f1a17]">Записей не найдено</p>
              <p className="mt-1 text-sm text-[#6b625c]">
                По номеру <span className="font-medium text-[#3d3733]">{loadedFor}</span> пока нет записей в этом салоне.
              </p>
            </div>
          )}

          {grouped.map((g) => (
            <div key={g.key} className="rounded-2xl border border-[#e8e2dc] bg-white p-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <div className="text-base font-semibold text-[#1f1a17]">{g.services.map((s) => s.name).join(", ")}</div>
                  <div className="mt-1 text-sm text-[#6b625c]">
                    Мастер: <span className="text-[#3d3733]">{g.master_name}</span>
                  </div>
                  <div className="mt-1 text-sm text-[#6b625c]">
                    Когда: <span className="text-[#3d3733]">{fmtDate(g.datetime)}</span>
                  </div>
                  <div className="mt-1 text-sm text-[#6b625c]">
                    Длительность: <span className="text-[#3d3733]">{g.total_duration_minutes} мин</span>
                  </div>
                </div>
                <div className="flex items-start justify-between gap-4 sm:flex-col sm:items-end">
                  <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${
                    g.status === "cancelled"
                      ? "bg-[#fbf0ef] text-[#c44b3f]"
                      : "bg-[#ecf7ee] text-[#2f7a45]"
                  }`}>
                    {statusLabel(g.status)}
                  </span>
                  <div className="text-sm font-semibold text-[#1f1a17]">{fmtPrice(g.total_price_cents)}</div>
                  {g.status === "booked" && (
                    <button
                      onClick={() => cancelBooking(g.order_ids)}
                      className="rounded-lg border border-[#e7cfc9] px-3 py-1.5 text-nowrap text-xs font-medium text-[#c44b3f] hover:bg-[#fff7f6]"
                    >
                      Отменить запись
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </section>
      </main>
    </div>
  );
}

export default function OrdersPage() {
  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center bg-[#faf8f6] text-[#6b625c]">Загрузка...</div>}>
      <OrdersPageContent />
    </Suspense>
  );
}
