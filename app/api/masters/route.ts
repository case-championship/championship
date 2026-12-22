import { NextRequest } from "next/server";
import { getDb } from "@/lib/db";
import { getShopFromRequest } from "@/lib/auth";

export async function POST(request: NextRequest) {
  const shop = getShopFromRequest(request);
  if (!shop) return Response.json({ error: "Не авторизован" }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  const name = String(body.name || "").trim();
  const phone = String(body.phone || "").trim();
  if (!name) return Response.json({ error: "Имя мастера обязательно" }, { status: 400 });
  const db = getDb();
  const info = db
    .prepare("INSERT INTO masters (shop_id, name, phone) VALUES (?, ?, ?)")
    .run(shop.id, name, phone);
  const master = db
    .prepare("SELECT id, name, phone FROM masters WHERE id = ?")
    .get(Number(info.lastInsertRowid));
  return Response.json({ master });
}
