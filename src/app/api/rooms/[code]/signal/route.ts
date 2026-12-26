import { NextRequest, NextResponse } from "next/server";
import { eq, and, gt, lt, asc } from "drizzle-orm";
import { db } from "@/db";
import { rooms, signals } from "@/db/schema";
import { signalSchema } from "@/lib/validators";

const SIGNAL_TTL_MS = 60_000;

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ code: string }> }
) {
  const { code } = await params;
  const body = await req.json();
  const parsed = signalSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const [room] = await db.select().from(rooms).where(eq(rooms.code, code.toUpperCase())).limit(1);
  if (!room || room.status === "ended") {
    return NextResponse.json({ error: "Room unavailable" }, { status: 404 });
  }

  const now = Date.now();
  await db.insert(signals).values({
    roomId: room.id,
    senderId: parsed.data.senderId,
    targetId: parsed.data.targetId,
    type: parsed.data.type,
    payload: JSON.stringify(parsed.data.payload),
    createdAt: now,
  });

  await db.delete(signals).where(lt(signals.createdAt, now - SIGNAL_TTL_MS));
  return NextResponse.json({ ok: true });
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ code: string }> }
) {
  const { code } = await params;
  const targetId = req.nextUrl.searchParams.get("targetId");
  const afterId = Number(req.nextUrl.searchParams.get("afterId") || "0");
  const token = req.nextUrl.searchParams.get("token");

  if (!targetId) {
    return NextResponse.json({ error: "targetId is required" }, { status: 400 });
  }

  const [room] = await db.select().from(rooms).where(eq(rooms.code, code.toUpperCase())).limit(1);
  if (!room) {
    return NextResponse.json({ error: "Room not found" }, { status: 404 });
  }

  if (targetId !== room.hostId && room.shareToken && token && token !== room.shareToken) {
    return NextResponse.json({ error: "TOKEN_REVOKED" }, { status: 403 });
  }

  const rows = await db
    .select()
    .from(signals)
    .where(and(eq(signals.roomId, room.id), eq(signals.targetId, targetId), gt(signals.id, afterId)))
    .orderBy(asc(signals.id));

  return NextResponse.json({
    signals: rows.map((r) => ({ ...r, payload: JSON.parse(r.payload) })),
    status: room.status,
  });
}
