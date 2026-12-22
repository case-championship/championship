import { NextRequest } from "next/server";
import { getDb, slugify, uid } from "@/lib/db";

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => ({}));
  const name = String(body.name || "").trim();
  if (!name) {
    return Response.json({ error: "Название салона обязательно" }, { status: 400 });
  }
  const db = getDb();
  const token = uid("shp_");
  const slug = slugify(name);
  const stmt = db.prepare(
    "INSERT INTO shops (name, slug, token) VALUES (?, ?, ?)"
  );
  const info = stmt.run(name, slug, token);
  const shop = db
    .prepare("SELECT id, name, slug, token, created_at FROM shops WHERE id = ?")
    .get(Number(info.lastInsertRowid));
  return Response.json({ shop });
}
