import { getDb } from "@/lib/db";

function pad(n: number) {
  return String(n).padStart(2, "0");
}
function toDateStr(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function addDays(d: Date, days: number) {
  const x = new Date(d);
  x.setDate(x.getDate() + days);
  return x;
}

export async function GET(
  request: Request,
  ctx: RouteContext<"/api/public/[slug]/availability">
) {
  const { slug } = await ctx.params;
  const url = new URL(request.url);
  const serviceIds = (url.searchParams.get("service_ids") || "")
    .split(",")
    .map((v) => Number(v.trim()))
    .filter((n) => Number.isFinite(n) && n > 0);
  const masterIdParam = url.searchParams.get("master_id");
  const requestedMasterId = masterIdParam ? Number(masterIdParam) : null;
  const fromStr = url.searchParams.get("from");
  const days = Math.min(21, Math.max(7, Number(url.searchParams.get("days") || 14)));

  if (serviceIds.length === 0) {
    return Response.json({ error: "Выберите услуги" }, { status: 400 });
  }

  const from = fromStr ? new Date(`${fromStr}T00:00:00`) : new Date();
  if (Number.isNaN(from.getTime())) return Response.json({ error: "Некорректная дата" }, { status: 400 });
  from.setHours(0, 0, 0, 0);

  const db = getDb();
  const shop = db.prepare("SELECT id, name, slug FROM shops WHERE slug = ?").get(slug) as { id: number } | undefined;
  if (!shop) return Response.json({ error: "Салон не найден" }, { status: 404 });

  const services = serviceIds.map((sid) =>
    db.prepare("SELECT id, duration_minutes FROM services WHERE id = ? AND shop_id = ?").get(sid, shop.id) as
      | { id: number; duration_minutes: number }
      | undefined
  );
  if (services.some((s) => !s)) return Response.json({ error: "Услуга не найдена" }, { status: 404 });
  const totalDuration = (services as { duration_minutes: number }[]).reduce((s, x) => s + x.duration_minutes, 0);

  const eligibleMasters = db
    .prepare(
      `SELECT m.id FROM masters m
       WHERE m.shop_id = ?
         AND (
           SELECT COUNT(DISTINCT ms.service_id)
           FROM master_services ms
           WHERE ms.master_id = m.id AND ms.service_id IN (${serviceIds.map(() => "?").join(",")})
         ) = ?`
    )
    .all(shop.id, ...serviceIds, serviceIds.length) as { id: number }[];

  const masterIds = (requestedMasterId && eligibleMasters.some((m) => m.id === requestedMasterId))
    ? [requestedMasterId]
    : eligibleMasters.map((m) => m.id);

  const workStartHour = 10;
  const workEndHour = 20;
  const stepMinutes = 30;
  const now = new Date();

  const resultDays: { date: string; status: "available" | "soldout"; slots: { time: string; available: boolean }[] }[] = [];

  // Preload orders for eligible masters in range
  const rangeStart = new Date(from);
  const rangeEnd = addDays(from, days);
  let allOrders: { master_id: number; datetime: string; duration_minutes: number }[] = [];
  if (masterIds.length > 0) {
    allOrders = db
      .prepare(
        `SELECT o.master_id, o.datetime, s.duration_minutes
         FROM orders o
         JOIN services s ON s.id = o.service_id
         WHERE o.status = 'booked'
           AND o.master_id IN (${masterIds.map(() => "?").join(",")})
           AND o.datetime >= ? AND o.datetime < ?`
      )
      .all(...masterIds, rangeStart.toISOString(), rangeEnd.toISOString()) as {
      master_id: number;
      datetime: string;
      duration_minutes: number;
    }[];
  }

  for (let i = 0; i < days; i++) {
    const day = addDays(from, i);
    const dateStr = toDateStr(day);
    const slots: { time: string; available: boolean }[] = [];
    let hasAvailable = false;

    for (let minutes = workStartHour * 60; minutes + totalDuration <= workEndHour * 60; minutes += stepMinutes) {
      const slotStart = new Date(day);
      slotStart.setHours(0, 0, 0, 0);
      slotStart.setMinutes(minutes);
      const slotEnd = new Date(slotStart.getTime() + totalDuration * 60 * 1000);

      // past slot
      if (slotStart <= now) {
        slots.push({ time: `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`, available: false });
        continue;
      }

      let available = false;
      for (const m of masterIds) {
        const conflict = allOrders.some((o) => {
          if (o.master_id !== m) return false;
          const oStart = new Date(o.datetime);
          const oEnd = new Date(oStart.getTime() + o.duration_minutes * 60 * 1000);
          return slotStart < oEnd && slotEnd > oStart;
        });
        if (!conflict) {
          available = true;
          break;
        }
      }

      slots.push({ time: `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`, available });
      if (available) hasAvailable = true;
    }

    resultDays.push({
      date: dateStr,
      status: masterIds.length === 0 || !hasAvailable ? "soldout" : "available",
      slots,
    });
  }

  return Response.json({
    shop: { id: shop.id, slug: slug },
    total_duration_minutes: totalDuration,
    days: resultDays,
  });
}
