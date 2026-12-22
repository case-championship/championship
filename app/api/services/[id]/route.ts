import { NextRequest } from "next/server";
import { getDb } from "@/lib/db";
import { getShopFromRequest } from "@/lib/auth";

export async function DELETE(
  request: NextRequest,
  ctx: RouteContext<"/api/services/[id]">
) {
  const shop = getShopFromRequest(request);
  if (!shop) return Response.json({ error: "Не авторизован" }, { status: 401 });
  const { id } = await ctx.params;
  const db = getDb();
  const res = db
    .prepare("DELETE FROM services WHERE id = ? AND shop_id = ?")
    .run(Number(id), shop.id);
  return Response.json({ ok: res.changes > 0 });
}
