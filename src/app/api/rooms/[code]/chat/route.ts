import { NextRequest, NextResponse } from "next/server";
import { eq, and, gt, asc } from "drizzle-orm";
import { db } from "@/db";
import { rooms, messages } from "@/db/schema";
import { chatSchema } from "@/lib/validators";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ code: string }> }
) {
  const { code } = await params;
  const afterId = Number(req.nextUrl.searchParams.get("afterId") || "0");

  const [room] = await db.select().from(rooms).where(eq(rooms.code, code.toUpperCase())).limit(1);
  if (!room) {
    return NextResponse.json({ error: "Room not found" }, { status: 404 });
  }

  const rows = await db
    .select()
    .from(messages)
    .where(and(eq(messages.roomId, room.id), gt(messages.id, afterId)))
    .orderBy(asc(messages.id));

  return NextResponse.json({ messages: rows });
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ code: string }> }
) {
  const { code } = await params;
  const body = await req.json();
  const parsed = chatSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const [room] = await db.select().from(rooms).where(eq(rooms.code, code.toUpperCase())).limit(1);
  if (!room) {
    return NextResponse.json({ error: "Room not found" }, { status: 404 });
  }

  const [inserted] = await db
    .insert(messages)
    .values({
      roomId: room.id,
      senderName: parsed.data.senderName,
      content: parsed.data.content,
      createdAt: Date.now(),
    })
    .returning();

  return NextResponse.json({ message: inserted }, { status: 201 });
}
