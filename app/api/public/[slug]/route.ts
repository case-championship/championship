import { getDb } from "@/lib/db";

export async function GET(
  _request: Request,
  ctx: RouteContext<"/api/public/[slug]">
) {
  const { slug } = await ctx.params;
  const db = getDb();
  const shop = db
    .prepare("SELECT id, name, slug FROM shops WHERE slug = ?")
    .get(slug) as { id: number; name: string; slug: string } | undefined;
  if (!shop) return Response.json({ error: "Салон не найден" }, { status: 404 });

  const masters = db
    .prepare("SELECT id, name, phone FROM masters WHERE shop_id = ? ORDER BY name")
    .all(shop.id);
  const services = db
    .prepare("SELECT id, name, duration_minutes, price_cents FROM services WHERE shop_id = ? ORDER BY name")
    .all(shop.id);
  const links = db
    .prepare("SELECT master_id, service_id FROM master_services WHERE master_id IN (SELECT id FROM masters WHERE shop_id = ?)")
    .all(shop.id);

  return Response.json({ shop, masters, services, links });
}
