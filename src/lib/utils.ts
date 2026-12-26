export function generateRoomCode(length = 6): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < length; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export function generateId(): string {
  return crypto.randomUUID();
}

export function generateShareToken(length = 20): string {
  const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = "";
  for (let i = 0; i < length; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}

export function parseJoinInput(input: string): { code: string; token?: string } {
  const trimmed = input.trim();
  try {
    if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
      const u = new URL(trimmed);
      const parts = u.pathname.split("/").filter(Boolean);
      const watchIdx = parts.indexOf("watch");
      const code = (watchIdx >= 0 ? parts[watchIdx + 1] : parts[parts.length - 1] || "").toUpperCase();
      const token = u.searchParams.get("t") || undefined;
      return { code, token };
    }
  } catch {}
  return { code: trimmed.toUpperCase() };
}
