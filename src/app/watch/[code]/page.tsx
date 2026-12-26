"use client";

import { Suspense, use, useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { useSignaling, type RoomMeta } from "@/hooks/useSignaling";
import { useWebRTC } from "@/hooks/useWebRTC";
import { useRoomChat } from "@/hooks/useRoomChat";
import { useDeviceAspect } from "@/hooks/useDeviceAspect";
import { ConnectionBadge } from "@/components/ConnectionBadge";
import { ControlsBar } from "@/components/ControlsBar";
import { StreamOverlay } from "@/components/StreamOverlay";
import { IncomingCallBanner } from "@/components/IncomingCallBanner";
import { RemoteControlBar } from "@/components/RemoteControlBar";
import { PasswordModal } from "@/components/PasswordModal";
import { apiUrl } from "@/lib/api";

function WatchContent({ code }: { code: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("t") || undefined;

  const videoRef = useRef<HTMLVideoElement>(null);
  const localPipRef = useRef<HTMLVideoElement>(null);

  const [viewerId] = useState(() => (typeof crypto !== "undefined" ? crypto.randomUUID() : ""));
  const [password, setPassword] = useState<string | undefined>(undefined);
  const [needsPassword, setNeedsPassword] = useState(false);
  const [calledHost, setCalledHost] = useState(false);
  const [hasVideoFrames, setHasVideoFrames] = useState(false);
  const [autoplayMuted, setAutoplayMuted] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [chatOpen, setChatOpen] = useState(false);
  const [msgText, setMsgText] = useState("");
  const savedOnceRef = useRef(false);

  const handleSignalRef = useRef<(s: never) => void>(() => {});
  const { sendSignal, hostId, roomMeta, shareToken } = useSignaling({
    roomCode: code,
    participantId: viewerId,
    displayName: "Viewer",
    role: "viewer",
    token,
    password,
    enabled: !!viewerId,
    onSignal: useCallback((sig) => handleSignalRef.current(sig as never), []),
    onRoomEnded: useCallback(() => {
      alert("Stream ended by host.");
      router.push("/");
    }, [router]),
    onTokenRevoked: useCallback(() => {
      alert("Access token was revoked by the host. Please use the new share link.");
      router.push("/");
    }, [router]),
    onPasswordRequired: useCallback(() => {
      setNeedsPassword(true);
    }, []),
  });

  const rtc = useWebRTC("viewer", sendSignal, {
    e2eeSecret: shareToken || token || code,
  });
  handleSignalRef.current = rtc.handleSignal as (s: never) => void;

  const { videoClass, toggleFitMode } = useDeviceAspect(roomMeta?.aspectMode ?? "auto");

  useEffect(() => {
    if (hostId && !calledHost) {
      setCalledHost(true);
      rtc.callHost(hostId);
    }
  }, [hostId, calledHost, rtc]);

  useEffect(() => {
    if (!roomMeta || savedOnceRef.current) return;
    savedOnceRef.current = true;

    const entry = {
      roomCode: code.toUpperCase(),
      shareToken: token ?? shareToken ?? null,
      title: roomMeta.title,
      thumbnailUrl: roomMeta.thumbnailUrl,
    };

    try {
      const raw = localStorage.getItem("sentinel_saved_cameras");
      const list = raw ? JSON.parse(raw) : [];
      const filtered = list.filter((c: { roomCode: string }) => c.roomCode !== entry.roomCode);
      localStorage.setItem("sentinel_saved_cameras", JSON.stringify([entry, ...filtered].slice(0, 20)));
    } catch {}

    const sessionToken =
      typeof window !== "undefined" ? localStorage.getItem("sentinel_session_token") : null;
    fetch(apiUrl("/api/saved-cameras"), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {}),
      },
      body: JSON.stringify(entry),
    }).catch(() => {});
  }, [code, token, shareToken, roomMeta]);

  useEffect(() => {
    const el = videoRef.current;
    if (!el || !rtc.remoteStream) return;
    el.srcObject = rtc.remoteStream;
    el.play().catch(() => {
      // Mobile browsers sometimes block unmuted autoplay; fall back to muted so video renders immediately
      el.muted = true;
      setAutoplayMuted(true);
      el.play().catch(() => {});
    });
  }, [rtc.remoteStream]);

  // Keep retrying WebRTC handshake until actual video frames start arriving
  useEffect(() => {
    if (!hostId || needsPassword || hasVideoFrames) return;
    const timer = setInterval(() => {
      const el = videoRef.current;
      if (el && el.videoWidth > 0) {
        setHasVideoFrames(true);
        return;
      }
      setRetryCount((c) => c + 1);
      rtc.reconnectHost(hostId);
    }, 6000);
    return () => clearInterval(timer);
  }, [hostId, needsPassword, hasVideoFrames, rtc]);

  useEffect(() => {
    if (localPipRef.current && rtc.localStream) {
      localPipRef.current.srcObject = rtc.localStream;
    }
  }, [rtc.localStream]);

  const chat = useRoomChat(code, "Viewer", !!viewerId && !needsPassword, shareToken || token || code);

  const handleTwoWayAction = () => {
    if (rtc.twoWayState === "active" || rtc.twoWayState === "outgoing") {
      rtc.endTwoWayCall();
    } else if (hostId) {
      rtc.requestTwoWayCall(hostId, "Viewer");
    }
  };

  const activeMeta: RoomMeta = roomMeta ?? {
    title: "Live Camera",
    template: "minimal",
    watermarkText: null,
    watermarkLogo: null,
    watermarkPos: "top-left",
    thumbnailUrl: null,
    aspectMode: "auto",
  };

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-black">
      <video
        ref={videoRef}
        autoPlay
        playsInline
        onLoadedData={() => setHasVideoFrames(true)}
        onPlaying={() => setHasVideoFrames(true)}
        className={videoClass}
      />

      {!hasVideoFrames && !needsPassword && (
        <div className="pointer-events-none fixed inset-0 z-10 flex flex-col items-center justify-center gap-2 text-center text-white">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-emerald-400 border-t-transparent" />
          <p className="text-sm font-medium text-zinc-200">
            {retryCount > 0
              ? `Establishing video stream (attempt ${retryCount + 1})...`
              : "Connecting to camera..."}
          </p>
        </div>
      )}

      {autoplayMuted && (
        <button
          onClick={() => {
            if (videoRef.current) {
              videoRef.current.muted = false;
              videoRef.current.play().catch(() => {});
            }
            setAutoplayMuted(false);
          }}
          className="fixed left-1/2 top-20 z-30 -translate-x-1/2 rounded-full bg-amber-500 px-4 py-2 text-xs font-bold text-zinc-950 shadow-lg"
        >
          Tap to Unmute Audio
        </button>
      )}

      <StreamOverlay meta={activeMeta} code={code} />

      <div
        className="fixed left-0 right-0 top-0 z-20 flex items-center justify-between px-4"
        style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 0.75rem)" }}
      >
        <div className="flex items-center gap-1.5">
          <ConnectionBadge state={rtc.connState} />
          <span
            className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 backdrop-blur"
            title="End-to-End Encrypted"
          >
            <ShieldCheck size={12} />
            E2EE
          </span>
        </div>
        <span className="rounded-full border border-white/10 bg-black/55 px-3 py-1 font-mono text-xs font-bold tracking-widest text-white backdrop-blur">
          {code}
        </span>
      </div>

      {hostId && roomMeta?.viewerPermissions && (
        <RemoteControlBar
          permissions={roomMeta.viewerPermissions}
          onAction={(action) => rtc.sendRemoteControl(hostId, action)}
        />
      )}

      {needsPassword && (
        <PasswordModal
          onSubmit={(pw) => {
            setPassword(pw);
            setNeedsPassword(false);
          }}
          onCancel={() => router.push("/")}
        />
      )}

      {rtc.twoWayState === "incoming" && (
        <IncomingCallBanner
          callerName={rtc.incomingCallerName}
          onAccept={rtc.acceptTwoWayCall}
          onDecline={rtc.declineTwoWayCall}
        />
      )}

      {rtc.twoWayState === "active" && rtc.localStream && (
        <div className="fixed right-4 top-20 z-30 h-36 w-28 overflow-hidden rounded-2xl border-2 border-emerald-400 bg-zinc-900 shadow-2xl">
          <video ref={localPipRef} autoPlay playsInline muted className="h-full w-full object-cover" />
        </div>
      )}

      {chatOpen && (
        <div className="fixed bottom-24 left-4 right-4 z-30 mx-auto flex max-h-64 max-w-md flex-col rounded-3xl border border-white/10 bg-zinc-950/85 p-3 text-white backdrop-blur-2xl">
          <div className="mb-2 flex-1 space-y-1 overflow-y-auto text-sm">
            {chat.messages.map((m) => (
              <div key={m.id}>
                <span className="font-semibold text-cyan-400">{m.senderName}: </span>
                <span>{m.content}</span>
              </div>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              chat.sendMessage(msgText);
              setMsgText("");
            }}
            className="flex gap-2"
          >
            <input
              value={msgText}
              onChange={(e) => setMsgText(e.target.value)}
              placeholder="Encrypted message..."
              className="flex-1 rounded-2xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-white outline-none"
            />
            <button type="submit" className="rounded-2xl bg-cyan-500 px-4 text-sm font-bold text-zinc-950">
              Send
            </button>
          </form>
        </div>
      )}

      <ControlsBar
        isHost={false}
        audioEnabled={rtc.audioEnabled}
        videoEnabled={rtc.videoEnabled}
        twoWayState={rtc.twoWayState}
        canStartTwoWay={!!hostId}
        onToggleAudio={rtc.toggleAudio}
        onToggleVideo={rtc.toggleVideo}
        onFlipCamera={rtc.flipCamera}
        onTwoWayAction={handleTwoWayAction}
        onToggleFit={toggleFitMode}
        onReconnect={() => {
          if (hostId) {
            setHasVideoFrames(false);
            rtc.reconnectHost(hostId);
          }
        }}
        onToggleChat={() => setChatOpen((o) => !o)}
        onEnd={() => {
          rtc.cleanup();
          router.push("/");
        }}
      />
    </div>
  );
}

export default function WatchPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = use(params);
  return (
    <Suspense fallback={<div className="h-screen w-screen bg-[#06070a]" />}>
      <WatchContent code={code} />
    </Suspense>
  );
}
