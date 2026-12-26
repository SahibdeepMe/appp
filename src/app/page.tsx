"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, Eye } from "lucide-react";
import { apiUrl } from "@/lib/api";

export default function HomePage() {
  const router = useRouter();
  const [joinCode, setJoinCode] = useState("");
  const [loading, setLoading] = useState(false);

  const startBroadcast = async () => {
    setLoading(true);
    try {
      const res = await fetch(apiUrl("/api/rooms"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Security Camera", displayName: "Camera Host" }),
      });
      const data = await res.json();
      sessionStorage.setItem(`host_${data.code}`, data.hostId);
      router.push(`/broadcast/${data.code}`);
    } finally {
      setLoading(false);
    }
  };

  const joinViewer = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = joinCode.trim().toUpperCase();
    if (cleaned.length >= 4) router.push(`/watch/${cleaned}`);
  };

  return (
    <main
      className="flex min-h-screen flex-col items-center justify-center bg-zinc-950 px-6 text-white"
      style={{
        paddingTop: "env(safe-area-inset-top, 0px)",
        paddingBottom: "env(safe-area-inset-bottom, 0px)",
      }}
    >
      <h1 className="mb-2 text-3xl font-bold tracking-tight">Sentinel Cam</h1>
      <p className="mb-10 text-center text-sm text-zinc-400">
        Turn any phone into a live security camera or viewer
      </p>

      <div className="w-full max-w-sm space-y-6">
        <button
          onClick={startBroadcast}
          disabled={loading}
          className="flex min-h-[56px] w-full items-center justify-center gap-3 rounded-2xl bg-emerald-600 px-6 py-4 text-base font-semibold text-white active:scale-95 transition"
        >
          <Camera size={22} />
          {loading ? "Starting..." : "Start Camera (Broadcast)"}
        </button>

        <form onSubmit={joinViewer} className="space-y-3 rounded-2xl bg-zinc-900 p-4">
          <label className="block text-xs font-medium uppercase tracking-wider text-zinc-400">
            Join as Viewer
          </label>
          <input
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
            placeholder="ENTER 6-CHAR CODE"
            maxLength={6}
            className="min-h-[48px] w-full rounded-xl bg-zinc-800 px-4 text-center font-mono text-lg tracking-widest text-white outline-none focus:ring-2 focus:ring-emerald-500"
          />
          <button
            type="submit"
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-zinc-100 font-semibold text-zinc-950 active:scale-95 transition"
          >
            <Eye size={20} />
            Watch Live
          </button>
        </form>
      </div>
    </main>
  );
}
