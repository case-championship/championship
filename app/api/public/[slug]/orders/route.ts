import { getDb } from "@/lib/db";

export async function GET(
  request: Request,
  ctx: RouteContext<"/api/public/[slug]/orders">
) {
  const { slug } = await ctx.params;
  const phone = new URL(request.url).searchParams.get("phone")?.trim() || "";
  if (!phone) {
    return Response.json({ error: "Номер телефона обязателен" }, { status: 400 });
  }

  const db = getDb();
  const shop = db
    .prepare("SELECT id, name, slug FROM shops WHERE slug = ?")
    .get(slug) as { id: number; name: string; slug: string } | undefined;
  if (!shop) return Response.json({ error: "Салон не найден" }, { status: 404 });

  const orders = db
    .prepare(
      `SELECT o.id, o.booking_id, o.datetime, o.status,
              c.name as customer_name, c.phone as customer_phone,
              m.name as master_name, s.name as service_name, s.price_cents, s.duration_minutes
       FROM orders o
       JOIN customers c ON c.id = o.customer_id
       JOIN masters m ON m.id = o.master_id
       JOIN services s ON s.id = o.service_id
       WHERE o.shop_id = ? AND c.phone = ?
       ORDER BY o.datetime DESC, o.id DESC
       LIMIT 200`
    )
    .all(shop.id, phone);

  return Response.json({ shop, orders });
}
