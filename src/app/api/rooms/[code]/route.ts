import { NextRequest, NextResponse } from "next/server";
import { eq, and, gt } from "drizzle-orm";
import { db } from "@/db";
import { rooms, participants } from "@/db/schema";

const ACTIVE_WINDOW_MS = 15_000;

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ code: string }> }
) {
  const { code } = await params;
  const upperCode = code.toUpperCase();

  const [room] = await db.select().from(rooms).where(eq(rooms.code, upperCode)).limit(1);
  if (!room) {
    return NextResponse.json({ error: "Room not found" }, { status: 404 });
  }

  const cutoff = Date.now() - ACTIVE_WINDOW_MS;
  const active = await db
    .select()
    .from(participants)
    .where(and(eq(participants.roomId, room.id), gt(participants.lastSeenAt, cutoff)));

  const viewerCount = active.filter((p) => p.role === "viewer").length;
  return NextResponse.json({ room, activeParticipants: active, viewerCount });
}

export async function PATCH(
  _req: NextRequest,
  { params }: { params: Promise<{ code: string }> }
) {
  const { code } = await params;
  await db.update(rooms).set({ status: "ended" }).where(eq(rooms.code, code.toUpperCase()));
  return NextResponse.json({ status: "ended" });
}
