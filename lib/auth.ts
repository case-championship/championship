import { getDb } from "./db";
import { NextRequest } from "next/server";

export type Shop = {
  id: number;
  name: string;
  slug: string;
  token: string;
  created_at: string;
};

export function getShopFromRequest(request: NextRequest): Shop | null {
  const header = request.headers.get("authorization") || "";
  const token = header.startsWith("Bearer ")
    ? header.slice("Bearer ".length).trim()
    : request.nextUrl.searchParams.get("token")?.trim() || "";
  if (!token) return null;
  const db = getDb();
  const shop = db
    .prepare("SELECT id, name, slug, token, created_at FROM shops WHERE token = ?")
    .get(token) as Shop | undefined;
  return shop ?? null;
}
