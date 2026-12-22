import { NextRequest } from "next/server";
import { getDb } from "@/lib/db";

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => ({}));
  const slug = String(body.slug || "").trim();
  const masterId = Number(body.master_id);
  const serviceId = Number(body.service_id);
  const datetime = String(body.datetime || "").trim(); // ISO string
  const customerName = String(body.customer_name || "").trim();
  const customerPhone = String(body.customer_phone || "").trim();

  if (!slug || !masterId || !serviceId || !datetime || !customerName || !customerPhone) {
    return Response.json({ error: "Missing required fields" }, { status: 400 });
  }
  const dt = new Date(datetime);
  if (Number.isNaN(dt.getTime())) {
    return Response.json({ error: "Invalid datetime" }, { status: 400 });
  }

  const db = getDb();
  const shop = db.prepare("SELECT id FROM shops WHERE slug = ?").get(slug) as { id: number } | undefined;
  if (!shop) return Response.json({ error: "Shop not found" }, { status: 404 });

  const master = db.prepare("SELECT id FROM masters WHERE id = ? AND shop_id = ?").get(masterId, shop.id);
  const service = db
    .prepare("SELECT id, duration_minutes FROM services WHERE id = ? AND shop_id = ?")
    .get(serviceId, shop.id) as { id: number; duration_minutes: number } | undefined;
  if (!master || !service) return Response.json({ error: "Master or service not found" }, { status: 404 });

  const link = db
    .prepare("SELECT 1 as ok FROM master_services WHERE master_id = ? AND service_id = ?")
    .get(masterId, serviceId);
  if (!link) return Response.json({ error: "Selected master does not provide this service" }, { status: 400 });

  // conflict check: overlap for same master
  const start = dt;
  const end = new Date(dt.getTime() + service.duration_minutes * 60 * 1000);
  const existing = db
    .prepare(
      `SELECT o.datetime, s.duration_minutes
       FROM orders o JOIN services s ON s.id = o.service_id
       WHERE o.master_id = ? AND o.status = 'booked'`
    )
    .all(masterId) as { datetime: string; duration_minutes: number }[];
  const conflict = existing.some((o) => {
    const oStart = new Date(o.datetime);
    const oEnd = new Date(oStart.getTime() + o.duration_minutes * 60 * 1000);
    return start < oEnd && end > oStart;
  });
  if (conflict) return Response.json({ error: "This time slot is already booked for the selected master" }, { status: 409 });

  // upsert customer by phone
  let customer = db
    .prepare("SELECT id FROM customers WHERE phone = ? AND name = ?")
    .get(customerPhone, customerName) as { id: number } | undefined;
  if (!customer) {
    // try by phone only
    customer = db.prepare("SELECT id FROM customers WHERE phone = ?").get(customerPhone) as { id: number } | undefined;
  }
  let customerId: number;
  if (customer) {
    customerId = customer.id;
    db.prepare("UPDATE customers SET name = ?, phone = ? WHERE id = ?").run(customerName, customerPhone, customerId);
  } else {
    const info = db.prepare("INSERT INTO customers (name, phone) VALUES (?, ?)").run(customerName, customerPhone);
    customerId = Number(info.lastInsertRowid);
  }

  const info = db
    .prepare(
      "INSERT INTO orders (shop_id, customer_id, master_id, service_id, datetime, status) VALUES (?, ?, ?, ?, ?, 'booked')"
    )
    .run(shop.id, customerId, masterId, serviceId, start.toISOString());
  const order = db.prepare("SELECT * FROM orders WHERE id = ?").get(Number(info.lastInsertRowid));
  return Response.json({ ok: true, order });
}
