import { NextRequest, NextResponse } from "next/server";
import { lt } from "drizzle-orm";
import { db } from "@/db";
import { signals, participants, rooms } from "@/db/schema";

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const now = Date.now();
  await db.delete(signals).where(lt(signals.createdAt, now - 60_000));
  await db.delete(participants).where(lt(participants.lastSeenAt, now - 120_000));
  await db.delete(rooms).where(lt(rooms.createdAt, now - 24 * 60 * 60 * 1000));

  return NextResponse.json({ ok: true, cleanedAt: now });
}
