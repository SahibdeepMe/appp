import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { registerSchema } from "@/lib/validators";
import { createSession, hashPassword, SESSION_COOKIE_NAME } from "@/lib/auth";
import { generateId } from "@/lib/utils";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid registration details" }, { status: 400 });
    }

    const email = parsed.data.email.toLowerCase();
    const existing = await db.select().from(users).where(eq(users.email, email)).limit(1);
    if (existing.length > 0) {
      return NextResponse.json({ error: "Email already registered" }, { status: 409 });
    }

    const id = generateId();
    const now = Date.now();
    await db.insert(users).values({
      id,
      email,
      name: parsed.data.name,
      passwordHash: hashPassword(parsed.data.password),
      createdAt: now,
    });

    const session = await createSession(id);
    const res = NextResponse.json(
      { user: { id, email, name: parsed.data.name }, sessionToken: session.token },
      { status: 201 }
    );
    res.cookies.set(SESSION_COOKIE_NAME, session.token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      expires: new Date(session.expiresAt),
    });
    return res;
  } catch (err) {
    console.error("POST /api/auth/register error:", err);
    return NextResponse.json({ error: "Failed to register" }, { status: 500 });
  }
}
