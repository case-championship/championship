import { NextRequest } from "next/server";
import { getDb } from "@/lib/db";

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => ({}));
  const token = String(body.token || "").trim();
  if (!token) return Response.json({ error: "Токен обязателен" }, { status: 400 });
  const db = getDb();
  const shop = db
    .prepare("SELECT id, name, slug, token, created_at FROM shops WHERE token = ?")
    .get(token);
  if (!shop) return Response.json({ error: "Неверный токен" }, { status: 401 });
  return Response.json({ shop });
}
