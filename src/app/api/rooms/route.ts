import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { rooms, participants } from "@/db/schema";
import { createRoomSchema } from "@/lib/validators";
import { generateId, generateRoomCode, generateShareToken } from "@/lib/utils";
import { getSessionUser, hashPassword } from "@/lib/auth";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = createRoomSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    }

    const user = await getSessionUser(req);
    const now = Date.now();
    const roomId = generateId();
    const hostId = generateId();
    const code = generateRoomCode(6);
    const shareToken = generateShareToken(20);
    const passwordHash =
      parsed.data.password && parsed.data.password.length > 0
        ? hashPassword(parsed.data.password)
        : null;

    const perms = parsed.data.viewerPermissions ?? {
      allowFlip: false,
      allowTorch: false,
      allowMicControl: false,
      allowVideoControl: false,
      allowLockScreen: false,
    };

    await db.insert(rooms).values({
      id: roomId,
      code,
      title: parsed.data.title,
      hostId,
      ownerId: user?.id ?? null,
      shareToken,
      passwordHash,
      viewerPermissions: JSON.stringify(perms),
      template: parsed.data.template ?? "minimal",
      watermarkText: parsed.data.watermarkText ?? null,
      watermarkLogo: parsed.data.watermarkLogo ?? null,
      watermarkPos: parsed.data.watermarkPos ?? "top-left",
      thumbnailUrl: parsed.data.thumbnailUrl ?? null,
      aspectMode: parsed.data.aspectMode ?? "auto",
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

    return NextResponse.json(
      {
        roomId,
        code,
        hostId,
        shareToken,
        title: parsed.data.title,
        hasPassword: Boolean(passwordHash),
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/rooms error:", err);
    return NextResponse.json({ error: "Failed to create room" }, { status: 500 });
  }
}
