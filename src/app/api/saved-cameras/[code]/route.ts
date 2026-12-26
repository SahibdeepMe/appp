import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { savedCameras } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ code: string }> }
) {
  const user = await getSessionUser(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { code } = await params;
  await db
    .delete(savedCameras)
    .where(and(eq(savedCameras.userId, user.id), eq(savedCameras.roomCode, code.toUpperCase())));

  return NextResponse.json({ ok: true });
}
