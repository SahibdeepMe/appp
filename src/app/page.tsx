"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, Eye, LogIn, LogOut, Radio, Trash2, User, RefreshCw } from "lucide-react";
import { apiUrl } from "@/lib/api";
import { parseJoinInput } from "@/lib/utils";
import { AuthModal, type AuthUser } from "@/components/AuthModal";

interface SavedCameraItem {
  roomCode: string;
  shareToken?: string | null;
  title: string;
  thumbnailUrl?: string | null;
  status: "live" | "offline";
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
  const [loading, setLoading] = useState(false);

  const [user, setUser] = useState<AuthUser | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [savedCameras, setSavedCameras] = useState<SavedCameraItem[]>([]);
  const [refreshing, setRefreshing] = useState(false);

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
    fetch(apiUrl("/api/auth/me"), { headers: getAuthHeaders() })
      .then((r) => r.json())
      .then((data) => {
        const u = data.user || null;
        setUser(u);
        loadSavedCameras(u);
      })
      .catch(() => loadSavedCameras(null));
  }, [loadSavedCameras]);

  const startBroadcast = async () => {
    setLoading(true);
    try {
      const res = await fetch(apiUrl("/api/rooms"), {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({
          title: camTitle.trim() || "Security Camera",
          displayName: user?.name || "Camera Host",
        }),
      });
      const data = await res.json();
      sessionStorage.setItem(`host_${data.code}`, data.hostId);
      if (data.shareToken) {
        sessionStorage.setItem(`token_${data.code}`, data.shareToken);
      }
      router.push(`/broadcast/${data.code}`);
    } finally {
      setLoading(false);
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
      className="flex min-h-screen flex-col items-center bg-zinc-950 px-5 py-8 text-white"
      style={{
        paddingTop: "calc(env(safe-area-inset-top, 0px) + 1.5rem)",
        paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 2rem)",
      }}
    >
      <div className="mb-8 flex w-full max-w-md items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Sentinel Cam</h1>
          <p className="text-xs text-zinc-400">Live Security & 2-Way WebRTC</p>
        </div>
        {user ? (
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-zinc-900 px-3 py-1.5 text-xs font-medium text-emerald-400">
              <User size={14} /> {user.name}
            </span>
            <button
              onClick={logout}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-zinc-900 text-zinc-300 hover:text-white"
              aria-label="Sign out"
            >
              <LogOut size={16} />
            </button>
          </div>
        ) : (
          <button
            onClick={() => setAuthOpen(true)}
            className="flex min-h-[40px] items-center gap-1.5 rounded-full bg-zinc-900 px-3.5 text-xs font-semibold text-zinc-200 hover:bg-zinc-800"
          >
            <LogIn size={14} />
            Sign In
          </button>
        )}
      </div>

      <div className="w-full max-w-md space-y-5">
        <div className="space-y-3 rounded-2xl bg-zinc-900 p-4">
          <input
            value={camTitle}
            onChange={(e) => setCamTitle(e.target.value)}
            placeholder="Camera Name (e.g. Front Door)"
            maxLength={60}
            className="min-h-[44px] w-full rounded-xl bg-zinc-800 px-3.5 text-sm text-white outline-none focus:ring-2 focus:ring-emerald-500"
          />
          <button
            onClick={startBroadcast}
            disabled={loading}
            className="flex min-h-[54px] w-full items-center justify-center gap-3 rounded-2xl bg-emerald-600 px-6 py-3.5 text-base font-semibold text-white active:scale-95 transition"
          >
            <Camera size={22} />
            {loading ? "Starting..." : "Start Camera (Broadcast)"}
          </button>
        </div>

        <form onSubmit={joinViewer} className="space-y-3 rounded-2xl bg-zinc-900 p-4">
          <label className="block text-xs font-medium uppercase tracking-wider text-zinc-400">
            Join as Viewer (Code or Share Link)
          </label>
          <input
            value={joinInput}
            onChange={(e) => setJoinInput(e.target.value)}
            placeholder="6-CHAR CODE OR PASTE LINK"
            className="min-h-[48px] w-full rounded-xl bg-zinc-800 px-4 text-center font-mono text-sm tracking-wider text-white outline-none focus:ring-2 focus:ring-emerald-500"
          />
          <button
            type="submit"
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-zinc-100 font-semibold text-zinc-950 active:scale-95 transition"
          >
            <Eye size={20} />
            Watch Live
          </button>
        </form>

        {/* Previously Watched / Saved Cameras */}
        <section className="space-y-3 rounded-2xl bg-zinc-900 p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Previously Watched Cameras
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
              Cameras you watch will appear here with live/offline status.
            </p>
          ) : (
            <div className="space-y-2.5">
              {savedCameras.map((cam) => (
                <div
                  key={cam.roomCode}
                  className="flex items-center gap-3 rounded-xl bg-zinc-800/80 p-2.5"
                >
                  {cam.thumbnailUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={cam.thumbnailUrl}
                      alt={cam.title}
                      className="h-12 w-16 rounded-lg object-cover"
                    />
                  ) : (
                    <div className="flex h-12 w-16 items-center justify-center rounded-lg bg-zinc-700 text-zinc-400">
                      <Camera size={18} />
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
                            : "bg-zinc-700 text-zinc-400"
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
                    <Trash2 size={16} />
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
