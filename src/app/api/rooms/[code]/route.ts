import { NextRequest, NextResponse } from "next/server";
import { eq, and, gt } from "drizzle-orm";
import { db } from "@/db";
import { rooms, participants } from "@/db/schema";
import { patchRoomSchema } from "@/lib/validators";
import { generateShareToken } from "@/lib/utils";
import { hashPassword } from "@/lib/auth";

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
  const { shareToken: _omit, passwordHash, ...safeRoom } = room;
  return NextResponse.json({
    room: {
      ...safeRoom,
      hasPassword: Boolean(passwordHash),
      viewerPermissions: JSON.parse(room.viewerPermissions),
    },
    activeParticipants: active,
    viewerCount,
  });
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ code: string }> }
) {
  const { code } = await params;
  const upperCode = code.toUpperCase();
  const [room] = await db.select().from(rooms).where(eq(rooms.code, upperCode)).limit(1);
  if (!room) {
    return NextResponse.json({ error: "Room not found" }, { status: 404 });
  }

  let rawBody: unknown = {};
  try {
    const text = await req.text();
    if (text) rawBody = JSON.parse(text);
  } catch {}

  const parsed = patchRoomSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const data = parsed.data;

  if (data.action === "resume") {
    if (!data.hostId || data.hostId !== room.hostId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    await db.update(rooms).set({ status: "live" }).where(eq(rooms.id, room.id));
    return NextResponse.json({ ok: true, status: "live", shareToken: room.shareToken });
  }

  if (data.action === "rotate_token") {
    if (!data.hostId || data.hostId !== room.hostId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const newToken = generateShareToken(20);
    await db.update(rooms).set({ shareToken: newToken }).where(eq(rooms.id, room.id));
    return NextResponse.json({ ok: true, shareToken: newToken });
  }

  if (data.action === "customize") {
    if (!data.hostId || data.hostId !== room.hostId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const nextPasswordHash =
      data.password === null
        ? null
        : data.password && data.password.length > 0
          ? hashPassword(data.password)
          : undefined;

    await db
      .update(rooms)
      .set({
        ...(data.title !== undefined ? { title: data.title } : {}),
        ...(nextPasswordHash !== undefined ? { passwordHash: nextPasswordHash } : {}),
        ...(data.viewerPermissions !== undefined
          ? { viewerPermissions: JSON.stringify(data.viewerPermissions) }
          : {}),
        ...(data.template !== undefined ? { template: data.template } : {}),
        ...(data.watermarkText !== undefined ? { watermarkText: data.watermarkText } : {}),
        ...(data.watermarkLogo !== undefined ? { watermarkLogo: data.watermarkLogo } : {}),
        ...(data.watermarkPos !== undefined ? { watermarkPos: data.watermarkPos } : {}),
        ...(data.thumbnailUrl !== undefined ? { thumbnailUrl: data.thumbnailUrl } : {}),
        ...(data.aspectMode !== undefined ? { aspectMode: data.aspectMode } : {}),
      })
      .where(eq(rooms.id, room.id));
    return NextResponse.json({ ok: true });
  }

  await db.update(rooms).set({ status: "ended" }).where(eq(rooms.id, room.id));
  return NextResponse.json({ status: "ended" });
}
