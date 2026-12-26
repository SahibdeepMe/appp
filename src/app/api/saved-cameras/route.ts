import { NextRequest, NextResponse } from "next/server";
import { eq, and, desc, inArray, gt } from "drizzle-orm";
import { db } from "@/db";
import { savedCameras, rooms, participants } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { saveCameraSchema } from "@/lib/validators";
import { generateId } from "@/lib/utils";

const ACTIVE_WINDOW_MS = 20_000;

export async function GET(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const saved = await db
    .select()
    .from(savedCameras)
    .where(eq(savedCameras.userId, user.id))
    .orderBy(desc(savedCameras.lastWatchedAt));

  if (saved.length === 0) {
    return NextResponse.json({ cameras: [] });
  }

  const codes = saved.map((c) => c.roomCode.toUpperCase());
  const roomRows = await db.select().from(rooms).where(inArray(rooms.code, codes));
  const roomByCode = new Map(roomRows.map((r) => [r.code, r]));

  const liveRoomIds = roomRows.filter((r) => r.status === "live").map((r) => r.id);
  const cutoff = Date.now() - ACTIVE_WINDOW_MS;
  const activeHosts =
    liveRoomIds.length > 0
      ? await db
          .select()
          .from(participants)
          .where(
            and(
              inArray(participants.roomId, liveRoomIds),
              eq(participants.role, "host"),
              gt(participants.lastSeenAt, cutoff)
            )
          )
      : [];
  const activeHostRooms = new Set(activeHosts.map((h) => h.roomId));

  const enriched = saved.map((cam) => {
    const room = roomByCode.get(cam.roomCode.toUpperCase());
    const isOnline = Boolean(room && room.status === "live" && activeHostRooms.has(room.id));
    return {
      ...cam,
      title: room?.title || cam.title,
      thumbnailUrl: room?.thumbnailUrl || cam.thumbnailUrl,
      status: isOnline ? ("live" as const) : ("offline" as const),
    };
  });

  return NextResponse.json({ cameras: enriched });
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const parsed = saveCameraSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const code = parsed.data.roomCode.toUpperCase();
  const now = Date.now();

  const existing = await db
    .select()
    .from(savedCameras)
    .where(and(eq(savedCameras.userId, user.id), eq(savedCameras.roomCode, code)))
    .limit(1);

  if (existing.length > 0) {
    await db
      .update(savedCameras)
      .set({
        shareToken: parsed.data.shareToken ?? existing[0].shareToken,
        title: parsed.data.title,
        thumbnailUrl: parsed.data.thumbnailUrl ?? existing[0].thumbnailUrl,
        lastWatchedAt: now,
      })
      .where(eq(savedCameras.id, existing[0].id));
    return NextResponse.json({ ok: true, id: existing[0].id });
  }

  const id = generateId();
  await db.insert(savedCameras).values({
    id,
    userId: user.id,
    roomCode: code,
    shareToken: parsed.data.shareToken ?? null,
    title: parsed.data.title,
    thumbnailUrl: parsed.data.thumbnailUrl ?? null,
    lastWatchedAt: now,
  });

  return NextResponse.json({ ok: true, id }, { status: 201 });
}
