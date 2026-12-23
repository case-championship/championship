import { NextRequest } from "next/server";
import { getDb } from "@/lib/db";
import { getShopFromRequest } from "@/lib/auth";

export async function GET(request: NextRequest) {
  const shop = getShopFromRequest(request);
  if (!shop) return Response.json({ error: "Не авторизован" }, { status: 401 });
  const db = getDb();
  const masters = db
    .prepare("SELECT id, name, phone FROM masters WHERE shop_id = ? ORDER BY id DESC")
    .all(shop.id);
  const services = db
    .prepare(
      "SELECT id, name, duration_minutes, price_cents FROM services WHERE shop_id = ? ORDER BY id DESC"
    )
    .all(shop.id);
  const links = db
    .prepare("SELECT master_id, service_id FROM master_services WHERE master_id IN (SELECT id FROM masters WHERE shop_id = ?)")
    .all(shop.id) as { master_id: number; service_id: number }[];
  const orders = db
    .prepare(
      `SELECT o.id, o.booking_id, o.datetime, o.status,
              c.name as customer_name, c.phone as customer_phone,
              m.name as master_name, s.name as service_name, s.price_cents, s.duration_minutes
       FROM orders o
       JOIN customers c ON c.id = o.customer_id
       JOIN masters m ON m.id = o.master_id
       JOIN services s ON s.id = o.service_id
       WHERE o.shop_id = ?
       ORDER BY o.datetime DESC, o.id DESC
       LIMIT 200`
    )
    .all(shop.id);
  return Response.json({ shop, masters, services, links, orders });
}
