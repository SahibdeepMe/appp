import { NextRequest, NextResponse } from "next/server";
import { and, eq, gt, inArray } from "drizzle-orm";
import { db } from "@/db";
import { rooms, participants } from "@/db/schema";
import { statusBulkSchema } from "@/lib/validators";

const ACTIVE_WINDOW_MS = 20_000;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = statusBulkSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    }

    const codes = parsed.data.codes.map((c) => c.toUpperCase());
    if (codes.length === 0) {
      return NextResponse.json({ statuses: {} });
    }

    const roomRows = await db.select().from(rooms).where(inArray(rooms.code, codes));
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

    const statuses: Record<
      string,
      { status: "live" | "offline"; title?: string; thumbnailUrl?: string | null }
    > = {};

    for (const code of codes) {
      const room = roomRows.find((r) => r.code === code);
      const isOnline = Boolean(room && room.status === "live" && activeHostRooms.has(room.id));
      statuses[code] = {
        status: isOnline ? "live" : "offline",
        title: room?.title,
        thumbnailUrl: room?.thumbnailUrl,
      };
    }

    return NextResponse.json({ statuses });
  } catch {
    return NextResponse.json({ error: "Failed to check statuses" }, { status: 500 });
  }
}
