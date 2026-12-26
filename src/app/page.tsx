"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Camera,
  Eye,
  LogIn,
  LogOut,
  Radio,
  Trash2,
  User,
  RefreshCw,
  Lock,
  Play,
  ShieldCheck,
  Sliders,
} from "lucide-react";
import { apiUrl } from "@/lib/api";
import { parseJoinInput } from "@/lib/utils";
import { AuthModal, type AuthUser } from "@/components/AuthModal";
import type { ViewerPermissions } from "@/lib/validators";

interface SavedCameraItem {
  roomCode: string;
  shareToken?: string | null;
  title: string;
  thumbnailUrl?: string | null;
  status: "live" | "offline";
}

interface MyBroadcastItem {
  code: string;
  hostId: string;
  shareToken: string;
  title: string;
  endedAt: number;
}

function getAuthHeaders(): Record<string, string> {
  if (typeof window === "undefined") return {};
  const token = localStorage.getItem("sentinel_session_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export default function HomePage() {
  const router = useRouter();
  const [joinInput, setJoinInput] = useState("");
  const [camTitle, setCamTitle] = useState("Security Camera");
  const [camPassword, setCamPassword] = useState("");
  const [controlPreset, setControlPreset] = useState<"none" | "standard" | "full">("none");
  const [showOptions, setShowOptions] = useState(false);
  const [loading, setLoading] = useState(false);
  const [resumingCode, setResumingCode] = useState<string | null>(null);

  const [user, setUser] = useState<AuthUser | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [savedCameras, setSavedCameras] = useState<SavedCameraItem[]>([]);
  const [recentBroadcasts, setRecentBroadcasts] = useState<MyBroadcastItem[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const loadRecentBroadcasts = useCallback(() => {
    try {
      const raw = localStorage.getItem("sentinel_my_broadcasts");
      setRecentBroadcasts(raw ? JSON.parse(raw) : []);
    } catch {}
  }, []);

  const loadSavedCameras = useCallback(async (currentUser: AuthUser | null) => {
    setRefreshing(true);
    try {
      if (currentUser) {
        const res = await fetch(apiUrl("/api/saved-cameras"), {
          headers: getAuthHeaders(),
        });
        if (res.ok) {
          const data = await res.json();
          setSavedCameras(data.cameras || []);
          return;
        }
      }

      const raw = localStorage.getItem("sentinel_saved_cameras");
      const localList: Array<{
        roomCode: string;
        shareToken?: string | null;
        title: string;
        thumbnailUrl?: string | null;
      }> = raw ? JSON.parse(raw) : [];

      if (localList.length === 0) {
        setSavedCameras([]);
        return;
      }

      const statusRes = await fetch(apiUrl("/api/rooms/status"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ codes: localList.map((c) => c.roomCode) }),
      });
      const statusData = statusRes.ok ? await statusRes.json() : { statuses: {} };
      const statuses = statusData.statuses || {};

      setSavedCameras(
        localList.map((item) => {
          const st = statuses[item.roomCode.toUpperCase()];
          return {
            ...item,
            title: st?.title || item.title,
            thumbnailUrl: st?.thumbnailUrl || item.thumbnailUrl,
            status: st?.status === "live" ? "live" : "offline",
          };
        })
      );
    } catch {
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadRecentBroadcasts();
    fetch(apiUrl("/api/auth/me"), { headers: getAuthHeaders() })
      .then((r) => r.json())
      .then((data) => {
        const u = data.user || null;
        setUser(u);
        loadSavedCameras(u);
      })
      .catch(() => loadSavedCameras(null));
  }, [loadSavedCameras, loadRecentBroadcasts]);

  const buildPermissions = (): ViewerPermissions => {
    if (controlPreset === "full") {
      return {
        allowFlip: true,
        allowTorch: true,
        allowMicControl: true,
        allowVideoControl: true,
        allowLockScreen: true,
      };
    }
    if (controlPreset === "standard") {
      return {
        allowFlip: true,
        allowTorch: true,
        allowMicControl: false,
        allowVideoControl: false,
        allowLockScreen: false,
      };
    }
    return {
      allowFlip: false,
      allowTorch: false,
      allowMicControl: false,
      allowVideoControl: false,
      allowLockScreen: false,
    };
  };

  const startBroadcast = async () => {
    setLoading(true);
    try {
      const res = await fetch(apiUrl("/api/rooms"), {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({
          title: camTitle.trim() || "Security Camera",
          displayName: user?.name || "Camera Host",
          password: camPassword.trim() || null,
          viewerPermissions: buildPermissions(),
        }),
      });
      const data = await res.json();
      sessionStorage.setItem(`host_${data.code}`, data.hostId);
      if (data.shareToken) {
        sessionStorage.setItem(`token_${data.code}`, data.shareToken);
      }
      const entry: MyBroadcastItem = {
        code: data.code,
        hostId: data.hostId,
        shareToken: data.shareToken || "",
        title: data.title,
        endedAt: Date.now(),
      };
      const next = [entry, ...recentBroadcasts.filter((b) => b.code !== data.code)].slice(0, 6);
      localStorage.setItem("sentinel_my_broadcasts", JSON.stringify(next));
      router.push(`/broadcast/${data.code}`);
    } finally {
      setLoading(false);
    }
  };

  const resumeBroadcast = async (item: MyBroadcastItem) => {
    setResumingCode(item.code);
    try {
      const res = await fetch(apiUrl(`/api/rooms/${item.code}`), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "resume", hostId: item.hostId }),
      });
      if (!res.ok) {
        alert("This room expired and is no longer available. Start a new stream instead.");
        const filtered = recentBroadcasts.filter((b) => b.code !== item.code);
        setRecentBroadcasts(filtered);
        localStorage.setItem("sentinel_my_broadcasts", JSON.stringify(filtered));
        return;
      }
      sessionStorage.setItem(`host_${item.code}`, item.hostId);
      if (item.shareToken) {
        sessionStorage.setItem(`token_${item.code}`, item.shareToken);
      }
      router.push(`/broadcast/${item.code}`);
    } finally {
      setResumingCode(null);
    }
  };

  const joinViewer = (e: React.FormEvent) => {
    e.preventDefault();
    const { code, token } = parseJoinInput(joinInput);
    if (code.length >= 4) {
      router.push(token ? `/watch/${code}?t=${encodeURIComponent(token)}` : `/watch/${code}`);
    }
  };

  const removeSaved = async (code: string) => {
    if (user) {
      await fetch(apiUrl(`/api/saved-cameras/${code}`), {
        method: "DELETE",
        headers: getAuthHeaders(),
      }).catch(() => {});
    } else {
      const raw = localStorage.getItem("sentinel_saved_cameras");
      const list = raw ? JSON.parse(raw) : [];
      localStorage.setItem(
        "sentinel_saved_cameras",
        JSON.stringify(list.filter((c: { roomCode: string }) => c.roomCode !== code))
      );
    }
    setSavedCameras((prev) => prev.filter((c) => c.roomCode !== code));
  };

  const logout = async () => {
    await fetch(apiUrl("/api/auth/logout"), {
      method: "POST",
      headers: getAuthHeaders(),
    }).catch(() => {});
    localStorage.removeItem("sentinel_session_token");
    setUser(null);
    loadSavedCameras(null);
  };

  return (
    <main
      className="relative flex min-h-screen flex-col items-center overflow-x-hidden bg-[#06070a] px-5 py-8 text-white"
      style={{
        paddingTop: "calc(env(safe-area-inset-top, 0px) + 1.5rem)",
        paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 2.5rem)",
      }}
    >
      {/* Subtle vibrant ambient glow */}
      <div className="pointer-events-none fixed -top-32 left-1/2 h-72 w-72 -translate-x-1/2 rounded-full bg-emerald-500/15 blur-[110px]" />
      <div className="pointer-events-none fixed bottom-0 right-0 h-64 w-64 rounded-full bg-cyan-500/10 blur-[120px]" />

      {/* Header */}
      <div className="relative z-10 mb-8 flex w-full max-w-md items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-600 shadow-lg shadow-emerald-500/25">
            <Camera size={20} className="text-zinc-950" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight">Sentinel Cam</h1>
            <p className="flex items-center gap-1 text-[11px] text-emerald-400/90">
              <ShieldCheck size={12} /> E2EE Live & 2-Way Control
            </p>
          </div>
        </div>

        {user ? (
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-emerald-300 backdrop-blur">
              <User size={13} /> {user.name}
            </span>
            <button
              onClick={logout}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-white/5 text-zinc-300 hover:text-white"
              aria-label="Sign out"
            >
              <LogOut size={15} />
            </button>
          </div>
        ) : (
          <button
            onClick={() => setAuthOpen(true)}
            className="flex min-h-[38px] items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3.5 text-xs font-semibold text-zinc-200 backdrop-blur hover:bg-white/10"
          >
            <LogIn size={13} />
            Sign In
          </button>
        )}
      </div>

      <div className="relative z-10 w-full max-w-md space-y-4">
        {/* Broadcast Card */}
        <div className="space-y-3 rounded-3xl border border-white/10 bg-white/[0.04] p-4 backdrop-blur-xl">
          <div className="flex items-center gap-2">
            <input
              value={camTitle}
              onChange={(e) => setCamTitle(e.target.value)}
              placeholder="Camera Name (e.g. Front Door)"
              maxLength={60}
              className="min-h-[44px] flex-1 rounded-2xl border border-white/10 bg-black/40 px-3.5 text-sm text-white outline-none focus:border-emerald-500"
            />
            <button
              type="button"
              onClick={() => setShowOptions((s) => !s)}
              className={`flex h-11 w-11 items-center justify-center rounded-2xl border transition ${
                showOptions
                  ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
                  : "border-white/10 bg-black/40 text-zinc-400 hover:text-white"
              }`}
              title="Password & Viewer Permissions"
            >
              <Sliders size={18} />
            </button>
          </div>

          {showOptions && (
            <div className="space-y-3 rounded-2xl border border-white/10 bg-black/35 p-3">
              <div className="flex items-center gap-2">
                <Lock size={14} className="text-zinc-400" />
                <input
                  type="password"
                  value={camPassword}
                  onChange={(e) => setCamPassword(e.target.value)}
                  placeholder="Optional Room Password"
                  className="min-h-[38px] flex-1 bg-transparent text-xs text-white outline-none placeholder:text-zinc-500"
                />
              </div>

              <div>
                <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  Viewer Remote Control
                </p>
                <div className="grid grid-cols-3 gap-1.5 text-[11px] font-semibold">
                  {(
                    [
                      ["none", "View Only"],
                      ["standard", "Flip + Torch"],
                      ["full", "Complete"],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setControlPreset(id)}
                      className={`min-h-[36px] rounded-xl border transition ${
                        controlPreset === id
                          ? "border-emerald-500 bg-emerald-500/20 text-emerald-300"
                          : "border-white/10 bg-white/5 text-zinc-400"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          <button
            onClick={startBroadcast}
            disabled={loading}
            className="flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-500 px-6 text-sm font-bold text-zinc-950 shadow-lg shadow-emerald-500/25 active:scale-[0.98] transition"
          >
            <Camera size={19} />
            {loading ? "Starting Stream..." : "Go Live (Camera)"}
          </button>
        </div>

        {/* Recently Ended Streams (1-Tap Resume with same code & token!) */}
        {recentBroadcasts.length > 0 && (
          <section className="space-y-2.5 rounded-3xl border border-white/10 bg-white/[0.04] p-4 backdrop-blur-xl">
            <h2 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Recently Ended (Same Link & Token)
            </h2>
            <div className="space-y-2">
              {recentBroadcasts.map((item) => (
                <div
                  key={item.code}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-white/5 bg-black/35 px-3.5 py-2.5"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-white">{item.title}</p>
                    <p className="font-mono text-[11px] text-zinc-400">Code: {item.code}</p>
                  </div>
                  <button
                    onClick={() => resumeBroadcast(item)}
                    disabled={resumingCode === item.code}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-emerald-500/20 px-3 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/30 active:scale-95"
                  >
                    <Play size={13} />
                    {resumingCode === item.code ? "Resuming..." : "Resume Live"}
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Join Viewer */}
        <form
          onSubmit={joinViewer}
          className="space-y-3 rounded-3xl border border-white/10 bg-white/[0.04] p-4 backdrop-blur-xl"
        >
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            Watch Stream (Code or Share Link)
          </label>
          <input
            value={joinInput}
            onChange={(e) => setJoinInput(e.target.value)}
            placeholder="6-CHAR CODE OR PASTE LINK"
            className="min-h-[46px] w-full rounded-2xl border border-white/10 bg-black/40 px-4 text-center font-mono text-sm tracking-wider text-white outline-none focus:border-cyan-400"
          />
          <button
            type="submit"
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-white font-semibold text-zinc-950 active:scale-[0.98] transition"
          >
            <Eye size={18} />
            Watch Live
          </button>
        </form>

        {/* Previously Watched / Saved Cameras */}
        <section className="space-y-2.5 rounded-3xl border border-white/10 bg-white/[0.04] p-4 backdrop-blur-xl">
          <div className="flex items-center justify-between">
            <h2 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Saved Cameras
            </h2>
            <button
              onClick={() => loadSavedCameras(user)}
              className="flex items-center gap-1 text-xs text-zinc-400 hover:text-white"
            >
              <RefreshCw size={12} className={refreshing ? "animate-spin" : ""} />
              Refresh
            </button>
          </div>

          {savedCameras.length === 0 ? (
            <p className="py-3 text-center text-xs text-zinc-500">
              Cameras you watch appear here with live/offline status.
            </p>
          ) : (
            <div className="space-y-2">
              {savedCameras.map((cam) => (
                <div
                  key={cam.roomCode}
                  className="flex items-center gap-3 rounded-2xl border border-white/5 bg-black/35 p-2.5"
                >
                  {cam.thumbnailUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={cam.thumbnailUrl}
                      alt={cam.title}
                      className="h-11 w-14 rounded-xl object-cover"
                    />
                  ) : (
                    <div className="flex h-11 w-14 items-center justify-center rounded-xl bg-white/5 text-zinc-400">
                      <Camera size={17} />
                    </div>
                  )}

                  <button
                    onClick={() =>
                      router.push(
                        cam.shareToken
                          ? `/watch/${cam.roomCode}?t=${encodeURIComponent(cam.shareToken)}`
                          : `/watch/${cam.roomCode}`
                      )
                    }
                    className="flex flex-1 flex-col text-left"
                  >
                    <span className="text-sm font-semibold text-white">{cam.title}</span>
                    <div className="mt-0.5 flex items-center gap-2">
                      <span className="font-mono text-[11px] text-zinc-400">{cam.roomCode}</span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                          cam.status === "live"
                            ? "bg-emerald-500/20 text-emerald-300"
                            : "bg-white/5 text-zinc-500"
                        }`}
                      >
                        <Radio size={10} />
                        {cam.status}
                      </span>
                    </div>
                  </button>

                  <button
                    onClick={() => removeSaved(cam.roomCode)}
                    className="p-2 text-zinc-500 hover:text-rose-400"
                    aria-label="Remove saved camera"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {authOpen && (
        <AuthModal
          onSuccess={(u) => {
            setUser(u);
            loadSavedCameras(u);
          }}
          onClose={() => setAuthOpen(false)}
        />
      )}
    </main>
  );
}
