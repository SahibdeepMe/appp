import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { rooms, participants } from "@/db/schema";
import { createRoomSchema } from "@/lib/validators";
import { generateId, generateRoomCode } from "@/lib/utils";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = createRoomSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    }

    const now = Date.now();
    const roomId = generateId();
    const hostId = generateId();
    const code = generateRoomCode(6);

    await db.insert(rooms).values({
      id: roomId,
      code,
      title: parsed.data.title,
      hostId,
      status: "live",
      createdAt: now,
    });

    await db.insert(participants).values({
      id: hostId,
      roomId,
      displayName: parsed.data.displayName,
      role: "host",
      lastSeenAt: now,
    });

    return NextResponse.json({ roomId, code, hostId, title: parsed.data.title }, { status: 201 });
  } catch (err) {
    console.error("POST /api/rooms error:", err);
    return NextResponse.json({ error: "Failed to create room" }, { status: 500 });
  }
}
