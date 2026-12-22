"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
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

  const [serviceId, setServiceId] = useState<number | null>(null);
  const [masterId, setMasterId] = useState<number | null>(null);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [success, setSuccess] = useState<{ when: string; service: string; master: string } | null>(null);

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const res = await fetch(`/api/public/${slug}`, { cache: "no-store" });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Not found");
        setShop(data.shop);
        setMasters(data.masters);
        setServices(data.services);
        setLinks(data.links);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Failed to load");
      } finally {
        setLoading(false);
      }
    }
    if (slug) load();
  }, [slug]);

  const availableMasters = useMemo(() => {
    if (!serviceId) return [];
    const allowed = new Set(links.filter((l) => l.service_id === serviceId).map((l) => l.master_id));
    return masters.filter((m) => allowed.has(m.id));
  }, [serviceId, links, masters]);

  const selectedService = services.find((s) => s.id === serviceId);
  const selectedMaster = masters.find((m) => m.id === masterId);

  // default date = today
  useEffect(() => {
    if (!date) {
      const d = new Date();
      const pad = (n: number) => String(n).padStart(2, "0");
      setDate(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`);
    }
  }, [date]);

  // reset master if it no longer fits
  useEffect(() => {
    if (masterId && !availableMasters.some((m) => m.id === masterId)) {
      setMasterId(null);
    }
  }, [masterId, availableMasters]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitError("");
    if (!serviceId || !masterId || !date || !time || !name.trim() || !phone.trim()) {
      setSubmitError("Please fill in all fields.");
      return;
    }
    const datetime = new Date(`${date}T${time}:00`);
    if (Number.isNaN(datetime.getTime())) {
      setSubmitError("Invalid date or time.");
      return;
    }
    if (datetime < new Date()) {
      setSubmitError("Please choose a time in the future.");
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
          service_id: serviceId,
          datetime: datetime.toISOString(),
          customer_name: name.trim(),
          customer_phone: phone.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Booking failed");
      setSuccess({
        when: datetime.toLocaleString([], { dateStyle: "full", timeStyle: "short" }),
        service: selectedService?.name || "Service",
        master: selectedMaster?.name || "Master",
      });
    } catch (err: unknown) {
      setSubmitError(err instanceof Error ? err.message : "Booking failed");
    } finally {
      setSubmitting(false);
    }
  }

  function fmtPrice(cents: number) {
    return `$${(cents / 100).toFixed(2)}`;
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#faf8f6] text-[#6b625c]">
        Loading...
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
          <h1 className="text-xl font-semibold text-[#1f1a17]">Booking page not found</h1>
          <p className="mt-2 text-sm text-[#6b625c]">{error || "This link may be incorrect."}</p>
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
          <h1 className="text-2xl font-semibold text-[#1f1a17]">You&apos;re booked!</h1>
          <p className="mt-2 text-sm text-[#6b625c]">
            Your appointment at <span className="font-medium text-[#3d3733]">{shop.name}</span> is confirmed.
          </p>
          <div className="mt-6 space-y-2 rounded-xl bg-[#faf8f6] p-4 text-left text-sm">
            <div className="flex justify-between gap-4"><span className="text-[#8a827c]">Service</span><span className="font-medium text-[#1f1a17]">{success.service}</span></div>
            <div className="flex justify-between gap-4"><span className="text-[#8a827c]">Master</span><span className="font-medium text-[#1f1a17]">{success.master}</span></div>
            <div className="flex justify-between gap-4"><span className="text-[#8a827c]">When</span><span className="font-medium text-[#1f1a17]">{success.when}</span></div>
          </div>
          <p className="mt-6 text-xs text-[#8a827c]">If you need to make changes, please contact the shop directly.</p>
          <button
            onClick={() => { setSuccess(null); setServiceId(null); setMasterId(null); setTime(""); setName(""); setPhone(""); setSubmitError(""); }}
            className="mt-6 text-sm font-medium text-[#1f1a17] underline underline-offset-4 hover:text-[#6b625c]"
          >
            Book another appointment
          </button>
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
          <span className="text-lg font-semibold tracking-tight text-[#1f1a17]">BeautyBook</span>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-10">
        <div className="mb-8">
          <p className="text-sm font-medium text-[#8a827c]">Book an appointment at</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight text-[#1f1a17] sm:text-4xl">{shop.name}</h1>
          <p className="mt-2 text-sm text-[#6b625c]">Choose a service, pick a master and a convenient time.</p>
        </div>

        <div className="grid gap-8 lg:grid-cols-5">
          <div className="space-y-6 lg:col-span-3">
            {/* Service */}
            <section>
              <h2 className="mb-3 text-sm font-semibold text-[#1f1a17]">
                <span className="mr-2 inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#1f1a17] text-xs text-white">1</span>
                Select a service
              </h2>
              {services.length === 0 ? (
                <p className="rounded-xl border border-dashed border-[#ddd6cf] p-6 text-sm text-[#8a827c]">
                  This shop hasn&apos;t added any services yet. Please check back later.
                </p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {services.map((s) => {
                    const selected = s.id === serviceId;
                    const hasMaster = links.some((l) => l.service_id === s.id);
                    return (
                      <button
                        key={s.id}
                        onClick={() => setServiceId(s.id)}
                        disabled={!hasMaster}
                        className={`rounded-xl border p-4 text-left transition-all ${
                          selected
                            ? "border-[#1f1a17] bg-white ring-1 ring-[#1f1a17]"
                            : "border-[#e8e2dc] bg-white hover:border-[#cfc6be]"
                        } ${!hasMaster ? "opacity-50 cursor-not-allowed" : ""}`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-medium text-[#1f1a17]">{s.name}</span>
                          <span className="text-sm font-medium text-[#3d3733]">{fmtPrice(s.price_cents)}</span>
                        </div>
                        <div className="mt-2 flex items-center gap-1 text-xs text-[#8a827c]">
                          <Clock size={12} /> {s.duration_minutes} min
                        </div>
                        {!hasMaster && <div className="mt-2 text-xs text-[#b07a6f]">No master assigned yet</div>}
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
                Choose a master
              </h2>
              {!serviceId ? (
                <p className="text-sm text-[#8a827c]">Select a service first to see available masters.</p>
              ) : availableMasters.length === 0 ? (
                <p className="text-sm text-[#8a827c]">No masters available for this service yet.</p>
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
                Pick a date & time
              </h2>
              <div className="grid gap-3 sm:grid-cols-2 max-w-md">
                <label className="block">
                  <span className="mb-1.5 flex items-center gap-1.5 text-xs text-[#6b625c]"><Calendar size={13} /> Date</span>
                  <input
                    type="date"
                    value={date}
                    min={new Date().toISOString().slice(0, 10)}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full rounded-lg border border-[#ddd6cf] bg-white px-3 py-2.5 text-sm text-[#1f1a17] outline-none focus:border-[#a39b94] focus:ring-2 focus:ring-[#e8e2dc]"
                  />
                </label>
                <label className="block">
                  <span className="mb-1.5 flex items-center gap-1.5 text-xs text-[#6b625c]"><Clock size={13} /> Time</span>
                  <input
                    type="time"
                    value={time}
                    onChange={(e) => setTime(e.target.value)}
                    className="w-full rounded-lg border border-[#ddd6cf] bg-white px-3 py-2.5 text-sm text-[#1f1a17] outline-none focus:border-[#a39b94] focus:ring-2 focus:ring-[#e8e2dc]"
                  />
                </label>
              </div>
            </section>
          </div>

          {/* Summary / contact */}
          <div className="lg:col-span-2">
            <form onSubmit={submit} className="sticky top-24 rounded-2xl border border-[#e8e2dc] bg-white p-5 shadow-sm">
              <h2 className="text-base font-semibold text-[#1f1a17]">Your details</h2>
              <p className="mt-1 text-sm text-[#6b625c]">We&apos;ll share this with the shop for your booking.</p>

              <div className="mt-5 space-y-3">
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-[#3d3733]">Your name</span>
                  <div className="relative">
                    <User size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#a39b94]" />
                    <input
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Full name"
                      className="w-full rounded-lg border border-[#ddd6cf] py-2.5 pl-9 pr-3 text-sm outline-none focus:border-[#a39b94] focus:ring-2 focus:ring-[#e8e2dc]"
                      required
                    />
                  </div>
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-[#3d3733]">Phone number</span>
                  <div className="relative">
                    <Phone size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#a39b94]" />
                    <input
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+1 555 000 0000"
                      className="w-full rounded-lg border border-[#ddd6cf] py-2.5 pl-9 pr-3 text-sm outline-none focus:border-[#a39b94] focus:ring-2 focus:ring-[#e8e2dc]"
                      required
                    />
                  </div>
                </label>
              </div>

              <div className="mt-5 rounded-xl bg-[#faf8f6] p-4 text-sm">
                <div className="mb-2 text-xs font-medium uppercase tracking-wide text-[#8a827c]">Booking summary</div>
                <div className="space-y-1.5">
                  <div className="flex justify-between gap-3"><span className="text-[#6b625c]">Service</span><span className="text-[#1f1a17] font-medium">{selectedService?.name || "—"}</span></div>
                  <div className="flex justify-between gap-3"><span className="text-[#6b625c]">Master</span><span className="text-[#1f1a17]">{selectedMaster?.name || "—"}</span></div>
                  <div className="flex justify-between gap-3"><span className="text-[#6b625c]">When</span><span className="text-[#1f1a17]">{date && time ? `${date} at ${time}` : "—"}</span></div>
                  <div className="flex justify-between gap-3 border-t border-[#e8e2dc] pt-2 mt-2"><span className="text-[#6b625c]">Price</span><span className="text-[#1f1a17] font-semibold">{selectedService ? fmtPrice(selectedService.price_cents) : "—"}</span></div>
                </div>
              </div>

              {submitError && (
                <div className="mt-4 rounded-lg border border-[#f2d6d3] bg-[#fff7f6] px-3 py-2 text-sm text-[#c44b3f]">
                  {submitError}
                </div>
              )}

              <Button
                type="submit"
                disabled={submitting}
                className="mt-5 w-full h-10 bg-[#1f1a17] text-white hover:bg-[#3a3330] rounded-lg"
              >
                {submitting ? "Booking..." : "Confirm booking"}
              </Button>
              <p className="mt-3 text-center text-[11px] text-[#8a827c]">No payment required now. Pay at the shop.</p>
            </form>
          </div>
        </div>
      </main>
    </div>
  );
}

export default function BookingPage() {
  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center bg-[#faf8f6] text-[#6b625c]">Loading...</div>}>
      <BookingPageContent />
    </Suspense>
  );
}
