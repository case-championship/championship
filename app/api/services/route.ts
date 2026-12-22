import { NextRequest } from "next/server";
import { getDb } from "@/lib/db";
import { getShopFromRequest } from "@/lib/auth";

export async function POST(request: NextRequest) {
  const shop = getShopFromRequest(request);
  if (!shop) return Response.json({ error: "Не авторизован" }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  const name = String(body.name || "").trim();
  const duration = Number(body.duration_minutes || 60);
  const price = Math.round(Number(body.price_cents || 0));
  if (!name) return Response.json({ error: "Название услуги обязательно" }, { status: 400 });
  if (!Number.isFinite(duration) || duration <= 0)
    return Response.json({ error: "Длительность должна быть положительной" }, { status: 400 });
  const db = getDb();
  const info = db
    .prepare(
      "INSERT INTO services (shop_id, name, duration_minutes, price_cents) VALUES (?, ?, ?, ?)"
    )
    .run(shop.id, name, duration, price);
  const service = db
    .prepare("SELECT id, name, duration_minutes, price_cents FROM services WHERE id = ?")
    .get(Number(info.lastInsertRowid));
  return Response.json({ service });
}
