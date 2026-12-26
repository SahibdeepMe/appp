import { NextRequest, NextResponse } from "next/server";
import { eq, and, gt } from "drizzle-orm";
import { db } from "@/db";
import { rooms, participants } from "@/db/schema";
import { joinRoomSchema } from "@/lib/validators";
import { verifyPassword } from "@/lib/auth";

const ACTIVE_WINDOW_MS = 15_000;

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ code: string }> }
) {
  const { code } = await params;
  const body = await req.json();
  const parsed = joinRoomSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const [room] = await db.select().from(rooms).where(eq(rooms.code, code.toUpperCase())).limit(1);
  if (!room || room.status === "ended") {
    return NextResponse.json({ error: "Room unavailable or ended" }, { status: 404 });
  }

  if (parsed.data.role === "viewer" && room.shareToken) {
    if (parsed.data.token && parsed.data.token !== room.shareToken) {
      return NextResponse.json({ error: "TOKEN_REVOKED" }, { status: 403 });
    }
  }

  if (parsed.data.role === "viewer" && room.passwordHash) {
    if (!parsed.data.password || !verifyPassword(parsed.data.password, room.passwordHash)) {
      return NextResponse.json({ error: "PASSWORD_REQUIRED" }, { status: 401 });
    }
  }

  const now = Date.now();
  await db
    .insert(participants)
    .values({
      id: parsed.data.participantId,
      roomId: room.id,
      displayName: parsed.data.displayName,
      role: parsed.data.role,
      lastSeenAt: now,
    })
    .onConflictDoUpdate({
      target: participants.id,
      set: { lastSeenAt: now, displayName: parsed.data.displayName },
    });

  const active = await db
    .select()
    .from(participants)
    .where(and(eq(participants.roomId, room.id), gt(participants.lastSeenAt, now - ACTIVE_WINDOW_MS)));

  let viewerPermissions = {
    allowFlip: false,
    allowTorch: false,
    allowMicControl: false,
    allowVideoControl: false,
    allowLockScreen: false,
  };
  try {
    viewerPermissions = JSON.parse(room.viewerPermissions);
  } catch {}

  return NextResponse.json({
    roomId: room.id,
    hostId: room.hostId,
    status: room.status,
    shareToken: room.shareToken,
    roomMeta: {
      title: room.title,
      template: room.template,
      watermarkText: room.watermarkText,
      watermarkLogo: room.watermarkLogo,
      watermarkPos: room.watermarkPos,
      thumbnailUrl: room.thumbnailUrl,
      aspectMode: room.aspectMode,
      hasPassword: Boolean(room.passwordHash),
      viewerPermissions,
    },
    viewers: active.filter((p) => p.role === "viewer"),
    viewerCount: active.filter((p) => p.role === "viewer").length,
  });
}
