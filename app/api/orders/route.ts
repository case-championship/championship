import { NextRequest } from "next/server";
import { getDb, uid } from "@/lib/db";

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => ({}));
  const slug = String(body.slug || "").trim();
  const masterIdRaw = body.master_id;
  const masterId = masterIdRaw ? Number(masterIdRaw) : null;
  const serviceIdsInput = Array.isArray(body.service_ids)
    ? body.service_ids
    : body.service_id
    ? [body.service_id]
    : [];
  const serviceIds = [...new Set(serviceIdsInput.map((v: unknown) => Number(v)))].filter((n): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0);
  const datetime = String(body.datetime || "").trim(); // ISO string
  const customerName = String(body.customer_name || "").trim();
  const customerPhone = String(body.customer_phone || "").trim();

  if (!slug || serviceIds.length === 0 || !datetime || !customerName || !customerPhone) {
    return Response.json({ error: "Заполните все обязательные поля" }, { status: 400 });
  }
  const dt = new Date(datetime);
  if (Number.isNaN(dt.getTime())) {
    return Response.json({ error: "Некорректная дата и время" }, { status: 400 });
  }

  const db = getDb();
  const shop = db.prepare("SELECT id FROM shops WHERE slug = ?").get(slug) as { id: number } | undefined;
  if (!shop) return Response.json({ error: "Салон не найден" }, { status: 404 });

  const services = serviceIds.map((sid) =>
    db.prepare("SELECT id, name, duration_minutes, price_cents FROM services WHERE id = ? AND shop_id = ?").get(sid, shop.id) as
      | { id: number; name: string; duration_minutes: number; price_cents: number }
      | undefined
  );
  if (services.some((s) => !s) || services.length !== serviceIds.length) {
    return Response.json({ error: "Одна или несколько услуг не найдены" }, { status: 404 });
  }
  const svc = services as { id: number; name: string; duration_minutes: number; price_cents: number }[];
  const totalDuration = svc.reduce((sum, s) => sum + s.duration_minutes, 0);
  const totalPrice = svc.reduce((sum, s) => sum + s.price_cents, 0);

  // Find eligible masters (can do all selected services)
  const eligibleMasters = db
    .prepare(
      `SELECT m.id, m.name FROM masters m
       WHERE m.shop_id = ?
         AND (
           SELECT COUNT(DISTINCT ms.service_id)
           FROM master_services ms
           WHERE ms.master_id = m.id AND ms.service_id IN (${serviceIds.map(() => "?").join(",")})
         ) = ?`
    )
    .all(shop.id, ...serviceIds, serviceIds.length) as { id: number; name: string }[];

  if (eligibleMasters.length === 0) {
    return Response.json({ error: "Нет мастера, который выполняет все выбранные услуги" }, { status: 400 });
  }

  let chosenMasterId: number | null = null;
  if (masterId) {
    if (!eligibleMasters.some((m) => m.id === masterId)) {
      return Response.json({ error: "Выбранный мастер не оказывает все выбранные услуги" }, { status: 400 });
    }
    chosenMasterId = masterId;
  } else {
    chosenMasterId = eligibleMasters[0].id; // will be refined by availability below if needed
  }

  // pick a master (or validate chosen) by availability
  const start = dt;
  const end = new Date(dt.getTime() + totalDuration * 60 * 1000);

  function hasConflict(mid: number) {
    const existing = db
      .prepare(
        `SELECT o.datetime, s.duration_minutes
         FROM orders o JOIN services s ON s.id = o.service_id
         WHERE o.master_id = ? AND o.status = 'booked'`
      )
      .all(mid) as { datetime: string; duration_minutes: number }[];
    return existing.some((o) => {
      const oStart = new Date(o.datetime);
      const oEnd = new Date(oStart.getTime() + o.duration_minutes * 60 * 1000);
      return start < oEnd && end > oStart;
    });
  }

  let finalMaster = masterId ? eligibleMasters.find((m) => m.id === masterId)! : null;
  if (finalMaster) {
    if (hasConflict(finalMaster.id)) {
      return Response.json({ error: "Это время уже занято у выбранного мастера" }, { status: 409 });
    }
  } else {
    finalMaster = eligibleMasters.find((m) => !hasConflict(m.id)) || null;
    if (!finalMaster) {
      return Response.json({ error: "На выбранное время нет свободного мастера для этого набора услуг" }, { status: 409 });
    }
  }

  // upsert customer by phone
  let customer = db
    .prepare("SELECT id FROM customers WHERE phone = ?")
    .get(customerPhone) as { id: number } | undefined;
  let customerId: number;
  if (customer) {
    customerId = customer.id;
    db.prepare("UPDATE customers SET name = ?, phone = ? WHERE id = ?").run(customerName, customerPhone, customerId);
  } else {
    const info = db.prepare("INSERT INTO customers (name, phone) VALUES (?, ?)").run(customerName, customerPhone);
    customerId = Number(info.lastInsertRowid);
  }

  const bookingId = uid("bk_");
  const insert = db.prepare(
    "INSERT INTO orders (shop_id, customer_id, master_id, service_id, datetime, status, booking_id) VALUES (?, ?, ?, ?, ?, 'booked', ?)"
  );
  const orderIds: number[] = [];
  let cursor = new Date(start);
  for (const s of svc) {
    const info = insert.run(shop.id, customerId, finalMaster.id, s.id, cursor.toISOString(), bookingId);
    orderIds.push(Number(info.lastInsertRowid));
    cursor = new Date(cursor.getTime() + s.duration_minutes * 60 * 1000);
  }

  return Response.json({
    ok: true,
    booking: {
      booking_id: bookingId,
      master_id: finalMaster.id,
      master_name: finalMaster.name,
      datetime: start.toISOString(),
      total_price_cents: totalPrice,
      total_duration_minutes: totalDuration,
      services: svc.map((s) => ({ id: s.id, name: s.name, price_cents: s.price_cents, duration_minutes: s.duration_minutes })),
      order_ids: orderIds,
    },
  });
}
