import { NextRequest } from "next/server";
import { getDb } from "@/lib/db";
import { getShopFromRequest } from "@/lib/auth";

export async function POST(request: NextRequest) {
  const shop = getShopFromRequest(request);
  if (!shop) return Response.json({ error: "Не авторизован" }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  const masterId = Number(body.master_id);
  const serviceId = Number(body.service_id);
  const action = String(body.action || "link"); // link | unlink
  if (!masterId || !serviceId) {
    return Response.json({ error: "Требуются master_id и service_id" }, { status: 400 });
  }
  const db = getDb();
  // ownership check
  const master = db.prepare("SELECT id FROM masters WHERE id = ? AND shop_id = ?").get(masterId, shop.id);
  const service = db.prepare("SELECT id FROM services WHERE id = ? AND shop_id = ?").get(serviceId, shop.id);
  if (!master || !service) return Response.json({ error: "Не найдено" }, { status: 404 });

  if (action === "unlink") {
    db.prepare("DELETE FROM master_services WHERE master_id = ? AND service_id = ?").run(masterId, serviceId);
  } else {
    db.prepare("INSERT OR IGNORE INTO master_services (master_id, service_id) VALUES (?, ?)").run(masterId, serviceId);
  }
  return Response.json({ ok: true });
}
