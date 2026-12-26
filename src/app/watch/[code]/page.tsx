"use client";

import { Suspense, use, useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useSignaling, type RoomMeta } from "@/hooks/useSignaling";
import { useWebRTC } from "@/hooks/useWebRTC";
import { useRoomChat } from "@/hooks/useRoomChat";
import { useDeviceAspect } from "@/hooks/useDeviceAspect";
import { ConnectionBadge } from "@/components/ConnectionBadge";
import { ControlsBar } from "@/components/ControlsBar";
import { StreamOverlay } from "@/components/StreamOverlay";
import { IncomingCallBanner } from "@/components/IncomingCallBanner";
import { apiUrl } from "@/lib/api";

function WatchContent({ code }: { code: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("t") || undefined;

  const videoRef = useRef<HTMLVideoElement>(null);
  const localPipRef = useRef<HTMLVideoElement>(null);

  const [viewerId] = useState(() => (typeof crypto !== "undefined" ? crypto.randomUUID() : ""));
  const [calledHost, setCalledHost] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [msgText, setMsgText] = useState("");
  const savedOnceRef = useRef(false);

  const handleSignalRef = useRef<(s: never) => void>(() => {});
  const { sendSignal, hostId, roomMeta } = useSignaling({
    roomCode: code,
    participantId: viewerId,
    displayName: "Viewer",
    role: "viewer",
    token,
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
  });

  const rtc = useWebRTC("viewer", sendSignal);
  handleSignalRef.current = rtc.handleSignal as (s: never) => void;

  const { videoClass, toggleFitMode } = useDeviceAspect(roomMeta?.aspectMode ?? "auto");

  useEffect(() => {
    if (hostId && !calledHost) {
      setCalledHost(true);
      rtc.callHost(hostId);
    }
  }, [hostId, calledHost, rtc]);

  // Save to Previously Watched Cameras (DB if logged in + localStorage fallback)
  useEffect(() => {
    if (!roomMeta || savedOnceRef.current) return;
    savedOnceRef.current = true;

    const entry = {
      roomCode: code.toUpperCase(),
      shareToken: token ?? null,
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
  }, [code, token, roomMeta]);

  useEffect(() => {
    if (videoRef.current && rtc.remoteStream) {
      videoRef.current.srcObject = rtc.remoteStream;
    }
  }, [rtc.remoteStream]);

  useEffect(() => {
    if (localPipRef.current && rtc.localStream) {
      localPipRef.current.srcObject = rtc.localStream;
    }
  }, [rtc.localStream]);

  const chat = useRoomChat(code, "Viewer", !!viewerId);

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
      <video ref={videoRef} autoPlay playsInline className={videoClass} />

      <StreamOverlay meta={activeMeta} code={code} />

      <div
        className="fixed left-0 right-0 top-0 z-20 flex items-center justify-between px-4"
        style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 0.75rem)" }}
      >
        <ConnectionBadge state={rtc.connState} />
        <span className="rounded-full bg-black/60 px-3 py-1 font-mono text-xs font-bold tracking-widest text-white backdrop-blur">
          {code}
        </span>
      </div>

      {rtc.twoWayState === "incoming" && (
        <IncomingCallBanner
          callerName={rtc.incomingCallerName}
          onAccept={rtc.acceptTwoWayCall}
          onDecline={rtc.declineTwoWayCall}
        />
      )}

      {rtc.twoWayState === "active" && rtc.localStream && (
        <div className="fixed right-4 top-20 z-30 h-36 w-28 overflow-hidden rounded-2xl border-2 border-emerald-500 bg-zinc-900 shadow-2xl">
          <video ref={localPipRef} autoPlay playsInline muted className="h-full w-full object-cover" />
        </div>
      )}

      {chatOpen && (
        <div className="fixed bottom-24 left-4 right-4 z-30 flex max-h-64 flex-col rounded-2xl bg-black/80 p-3 text-white backdrop-blur">
          <div className="mb-2 flex-1 space-y-1 overflow-y-auto text-sm">
            {chat.messages.map((m) => (
              <div key={m.id}>
                <span className="font-semibold text-sky-400">{m.senderName}: </span>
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
              placeholder="Message..."
              className="flex-1 rounded-xl bg-zinc-800 px-3 py-2 text-sm text-white outline-none"
            />
            <button type="submit" className="rounded-xl bg-sky-600 px-4 text-sm font-semibold">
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
    <Suspense fallback={<div className="h-screen w-screen bg-black" />}>
      <WatchContent code={code} />
    </Suspense>
  );
}
