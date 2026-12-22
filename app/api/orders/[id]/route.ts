import { NextRequest } from "next/server";
import { getDb } from "@/lib/db";
import { getShopFromRequest } from "@/lib/auth";

export async function PATCH(
  request: NextRequest,
  ctx: RouteContext<"/api/orders/[id]">
) {
  const { id } = await ctx.params;
  const orderId = Number(id);
  if (!orderId) return Response.json({ error: "Некорректный идентификатор записи" }, { status: 400 });

  const body = await request.json().catch(() => ({}));
  const action = String(body.action || "").trim();
  if (action !== "cancel") {
    return Response.json({ error: "Неизвестное действие" }, { status: 400 });
  }

  const db = getDb();
  const order = db
    .prepare(
      `SELECT o.id, o.shop_id, o.status, c.phone as customer_phone, s.slug as shop_slug
       FROM orders o
       JOIN customers c ON c.id = o.customer_id
       JOIN shops s ON s.id = o.shop_id
       WHERE o.id = ?`
    )
    .get(orderId) as
    | { id: number; shop_id: number; status: string; customer_phone: string; shop_slug: string }
    | undefined;

  if (!order) return Response.json({ error: "Запись не найдена" }, { status: 404 });

  // Auth: shop employee (bearer token) OR customer (phone + slug)
  const shop = getShopFromRequest(request);
  let authorized = false;
  if (shop && shop.id === order.shop_id) {
    authorized = true;
  } else {
    const phone = String(body.phone || "").trim();
    const slug = String(body.slug || "").trim();
    if (phone && slug && phone === order.customer_phone && slug === order.shop_slug) {
      authorized = true;
    }
  }

  if (!authorized) return Response.json({ error: "Недостаточно прав для отмены этой записи" }, { status: 403 });

  if (order.status === "cancelled") {
    return Response.json({ ok: true, order: { ...order, status: "cancelled" } });
  }

  db.prepare("UPDATE orders SET status = 'cancelled' WHERE id = ?").run(orderId);
  const updated = db.prepare("SELECT id, status FROM orders WHERE id = ?").get(orderId);
  return Response.json({ ok: true, order: updated });
}
