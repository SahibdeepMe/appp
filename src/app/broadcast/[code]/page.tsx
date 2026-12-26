"use client";

import { use, useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, Share2, RefreshCw, Check, ShieldCheck, Lock } from "lucide-react";
import { useSignaling, type RoomMeta } from "@/hooks/useSignaling";
import { useWebRTC, type RemoteControlAction } from "@/hooks/useWebRTC";
import { useRoomChat } from "@/hooks/useRoomChat";
import { useDeviceAspect } from "@/hooks/useDeviceAspect";
import { ConnectionBadge } from "@/components/ConnectionBadge";
import { ControlsBar } from "@/components/ControlsBar";
import { StreamOverlay } from "@/components/StreamOverlay";
import { CustomizeDrawer } from "@/components/CustomizeDrawer";
import { IncomingCallBanner } from "@/components/IncomingCallBanner";
import { apiUrl } from "@/lib/api";

export default function BroadcastPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = use(params);
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement>(null);
  const remotePipRef = useRef<HTMLVideoElement>(null);

  const [hostId, setHostId] = useState("");
  const [chatOpen, setChatOpen] = useState(false);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [screenLocked, setScreenLocked] = useState(false);
  const [msgText, setMsgText] = useState("");
  const [copiedLink, setCopiedLink] = useState(false);
  const [rotatingToken, setRotatingToken] = useState(false);

  useEffect(() => {
    setHostId(sessionStorage.getItem(`host_${code}`) || crypto.randomUUID());
  }, [code]);

  useEffect(() => {
    let wakeLock: WakeLockSentinel | null = null;
    if ("wakeLock" in navigator) {
      navigator.wakeLock.request("screen").then((wl) => (wakeLock = wl)).catch(() => {});
    }
    return () => {
      wakeLock?.release().catch(() => {});
    };
  }, []);

  const handleSignalRef = useRef<(s: never) => void>(() => {});
  const {
    sendSignal,
    viewerCount,
    viewers,
    roomMeta,
    shareToken,
    setShareToken,
  } = useSignaling({
    roomCode: code,
    participantId: hostId,
    displayName: "Camera Host",
    role: "host",
    enabled: !!hostId,
    onSignal: useCallback((sig) => handleSignalRef.current(sig as never), []),
  });

  const rtcRef = useRef<ReturnType<typeof useWebRTC> | null>(null);
  const roomMetaRef = useRef<RoomMeta | null>(null);
  roomMetaRef.current = roomMeta;

  const handleRemoteControl = useCallback((action: RemoteControlAction) => {
    const perms = roomMetaRef.current?.viewerPermissions;
    if (!perms) return;
    if (action === "flip" && perms.allowFlip) rtcRef.current?.flipCamera();
    if (action === "torch" && perms.allowTorch) rtcRef.current?.toggleTorch();
    if (action === "toggle_mic" && perms.allowMicControl) rtcRef.current?.toggleAudio();
    if (action === "toggle_video" && perms.allowVideoControl) rtcRef.current?.toggleVideo();
    if (action === "lock_screen" && perms.allowLockScreen) setScreenLocked((v) => !v);
  }, []);

  const rtc = useWebRTC("host", sendSignal, {
    e2eeSecret: shareToken || code,
    onRemoteControl: handleRemoteControl,
  });
  rtcRef.current = rtc;
  handleSignalRef.current = rtc.handleSignal as (s: never) => void;

  const { videoClass, toggleFitMode, isPortraitViewport } = useDeviceAspect(
    roomMeta?.aspectMode ?? "auto"
  );

  useEffect(() => {
    rtc.startLocalMedia("environment", isPortraitViewport).catch((err) => {
      alert("Camera/Mic permission required: " + err.message);
    });
    return () => rtc.cleanup();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (videoRef.current && rtc.localStream) {
      videoRef.current.srcObject = rtc.localStream;
    }
  }, [rtc.localStream]);

  useEffect(() => {
    if (remotePipRef.current && rtc.remoteStream) {
      remotePipRef.current.srcObject = rtc.remoteStream;
    }
  }, [rtc.remoteStream]);

  const chat = useRoomChat(code, "Camera Host", !!hostId, shareToken || code);

  const endStream = useCallback(async () => {
    await fetch(apiUrl(`/api/rooms/${code}`), {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "end" }),
    }).catch(() => {});
    rtc.cleanup();
    router.push("/");
  }, [code, rtc, router]);

  useEffect(() => {
    window.history.pushState(null, "", window.location.href);
    const onPopState = () => {
      if (confirm("End live stream and leave?")) {
        endStream();
      } else {
        window.history.pushState(null, "", window.location.href);
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [endStream]);

  const shareUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/watch/${code}${shareToken ? `?t=${shareToken}` : ""}`
      : "";

  const handleShareLink = async () => {
    if (!shareUrl) return;
    if (navigator.share) {
      try {
        await navigator.share({
          title: roomMeta?.title || "Sentinel Cam Live",
          text: `Watch my live camera (${code})`,
          url: shareUrl,
        });
        return;
      } catch {}
    }
    await navigator.clipboard.writeText(shareUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleRotateToken = async () => {
    if (!hostId || rotatingToken) return;
    setRotatingToken(true);
    try {
      const res = await fetch(apiUrl(`/api/rooms/${code}`), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "rotate_token", hostId }),
      });
      if (res.ok) {
        const data = await res.json();
        setShareToken(data.shareToken);
        alert("Access token rotated! Previous share links are now revoked.");
      }
    } finally {
      setRotatingToken(false);
    }
  };

  const handleSaveCustomize = async (next: Partial<RoomMeta> & { password?: string | null }) => {
    await fetch(apiUrl(`/api/rooms/${code}`), {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "customize", hostId, ...next }),
    });
  };

  const handleTwoWayAction = () => {
    if (rtc.twoWayState === "active" || rtc.twoWayState === "outgoing") {
      rtc.endTwoWayCall();
    } else if (viewers.length > 0) {
      rtc.requestTwoWayCall(viewers[0].id, roomMeta?.title || "Camera Host");
    }
  };

  const activeMeta: RoomMeta = roomMeta ?? {
    title: "Security Camera",
    template: "minimal",
    watermarkText: null,
    watermarkLogo: null,
    watermarkPos: "top-left",
    thumbnailUrl: null,
    aspectMode: "auto",
  };

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-black">
      <video ref={videoRef} autoPlay playsInline muted className={videoClass} />

      <StreamOverlay meta={activeMeta} code={code} />

      {/* Stealth Blackout Lock Screen */}
      {screenLocked && (
        <div
          onDoubleClick={() => setScreenLocked(false)}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black text-zinc-700"
        >
          <Lock size={24} className="mb-2 opacity-40" />
          <p className="text-xs opacity-40">Stealth Mode Active · Double-tap to unlock</p>
        </div>
      )}

      {/* Top Minimal Glass HUD */}
      <div
        className="fixed left-0 right-0 top-0 z-20 flex items-center justify-between gap-2 px-4"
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

        <div className="flex items-center gap-1.5">
          <button
            onClick={handleShareLink}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 px-3 py-1 text-xs font-bold text-zinc-950 shadow active:scale-95"
            title="Copy or Share direct viewer link"
          >
            {copiedLink ? <Check size={14} /> : <Share2 size={14} />}
            <span>{copiedLink ? "Copied" : "Share"}</span>
          </button>

          <button
            onClick={handleRotateToken}
            disabled={rotatingToken}
            className="inline-flex min-h-[34px] items-center gap-1 rounded-full border border-white/15 bg-black/55 px-2.5 py-1 text-xs font-semibold text-amber-300 backdrop-blur active:scale-95"
            title="Revoke old link and generate new access token"
          >
            <RefreshCw size={13} className={rotatingToken ? "animate-spin" : ""} />
            <span className="hidden sm:inline">Revoke</span>
          </button>

          <span className="rounded-full border border-white/10 bg-black/55 px-2.5 py-1 font-mono text-xs font-bold tracking-widest text-white backdrop-blur">
            {code}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-black/55 px-2.5 py-1 text-xs font-semibold text-white backdrop-blur">
            <Eye size={13} /> {viewerCount}
          </span>
        </div>
      </div>

      {rtc.twoWayState === "incoming" && (
        <IncomingCallBanner
          callerName={rtc.incomingCallerName}
          onAccept={rtc.acceptTwoWayCall}
          onDecline={rtc.declineTwoWayCall}
        />
      )}

      {rtc.twoWayState === "active" && rtc.remoteStream && (
        <div className="fixed right-4 top-20 z-30 h-36 w-28 overflow-hidden rounded-2xl border-2 border-emerald-400 bg-zinc-900 shadow-2xl">
          <video ref={remotePipRef} autoPlay playsInline className="h-full w-full object-cover" />
        </div>
      )}

      {chatOpen && (
        <div className="fixed bottom-24 left-4 right-4 z-30 mx-auto flex max-h-64 max-w-md flex-col rounded-3xl border border-white/10 bg-zinc-950/85 p-3 text-white backdrop-blur-2xl">
          <div className="mb-2 flex-1 space-y-1 overflow-y-auto text-sm">
            {chat.messages.map((m) => (
              <div key={m.id}>
                <span className="font-semibold text-emerald-400">{m.senderName}: </span>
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
            <button type="submit" className="rounded-2xl bg-emerald-500 px-4 text-sm font-bold text-zinc-950">
              Send
            </button>
          </form>
        </div>
      )}

      {customizeOpen && (
        <CustomizeDrawer
          meta={activeMeta}
          videoEl={videoRef.current}
          onSave={handleSaveCustomize}
          onClose={() => setCustomizeOpen(false)}
        />
      )}

      <ControlsBar
        isHost
        audioEnabled={rtc.audioEnabled}
        videoEnabled={rtc.videoEnabled}
        torchEnabled={rtc.torchEnabled}
        twoWayState={rtc.twoWayState}
        canStartTwoWay={viewers.length > 0}
        onToggleAudio={rtc.toggleAudio}
        onToggleVideo={rtc.toggleVideo}
        onFlipCamera={rtc.flipCamera}
        onToggleTorch={rtc.toggleTorch}
        onToggleLockScreen={() => setScreenLocked((v) => !v)}
        onTwoWayAction={handleTwoWayAction}
        onToggleCustomize={() => setCustomizeOpen(true)}
        onToggleFit={toggleFitMode}
        onReconnect={() => rtc.reloadConnections(viewers.map((v) => v.id))}
        onToggleChat={() => setChatOpen((o) => !o)}
        onEnd={endStream}
      />
    </div>
  );
}
