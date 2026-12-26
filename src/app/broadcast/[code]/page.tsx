"use client";

import { use, useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Eye } from "lucide-react";
import { useSignaling } from "@/hooks/useSignaling";
import { useWebRTC } from "@/hooks/useWebRTC";
import { useRoomChat } from "@/hooks/useRoomChat";
import { ConnectionBadge } from "@/components/ConnectionBadge";
import { ControlsBar } from "@/components/ControlsBar";
import { apiUrl } from "@/lib/api";

export default function BroadcastPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = use(params);
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [hostId, setHostId] = useState("");
  const [chatOpen, setChatOpen] = useState(false);
  const [msgText, setMsgText] = useState("");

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
  });

  const handleSignalRef = useRef<(s: never) => void>(() => {});
  const { sendSignal, viewerCount } = useSignaling({
    roomCode: code,
    participantId: hostId,
    displayName: "Camera Host",
    role: "host",
    enabled: !!hostId,
    onSignal: useCallback((sig) => handleSignalRef.current(sig as never), []),
  });

  const rtc = useWebRTC("host", sendSignal);
  handleSignalRef.current = rtc.handleSignal as (s: never) => void;

  useEffect(() => {
    rtc.startLocalMedia("environment").catch((err) => {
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

  const chat = useRoomChat(code, "Camera Host", !!hostId);

  const endStream = async () => {
    await fetch(apiUrl(`/api/rooms/${code}`), { method: "PATCH" }).catch(() => {});
    rtc.cleanup();
    router.push("/");
  };

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-black">
      <video ref={videoRef} autoPlay playsInline muted className="h-full w-full object-cover" />
      <div
        className="fixed left-0 right-0 top-0 z-20 flex items-center justify-between px-4"
        style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 0.75rem)" }}
      >
        <ConnectionBadge state={rtc.connState} />
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-black/60 px-3 py-1 font-mono text-xs font-bold tracking-widest text-white backdrop-blur">
            {code}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-black/60 px-2.5 py-1 text-xs font-semibold text-white backdrop-blur">
            <Eye size={14} /> {viewerCount}
          </span>
        </div>
      </div>

      {chatOpen && (
        <div className="fixed bottom-24 left-4 right-4 z-30 flex max-h-64 flex-col rounded-2xl bg-black/80 p-3 text-white backdrop-blur">
          <div className="mb-2 flex-1 space-y-1 overflow-y-auto text-sm">
            {chat.messages.map((m) => (
              <div key={m.id}>
                <span className="font-semibold text-emerald-400">{m.senderName}: </span>
                <span>{m.content}</span>
              </div>
            ))}
          </div>
          <form
            onSubmit={(e) => { e.preventDefault(); chat.sendMessage(msgText); setMsgText(""); }}
            className="flex gap-2"
          >
            <input
              value={msgText}
              onChange={(e) => setMsgText(e.target.value)}
              placeholder="Message..."
              className="flex-1 rounded-xl bg-zinc-800 px-3 py-2 text-sm text-white outline-none"
            />
            <button type="submit" className="rounded-xl bg-emerald-600 px-4 text-sm font-semibold">Send</button>
          </form>
        </div>
      )}

      <ControlsBar
        isHost
        audioEnabled={rtc.audioEnabled}
        videoEnabled={rtc.videoEnabled}
        onToggleAudio={rtc.toggleAudio}
        onToggleVideo={rtc.toggleVideo}
        onFlipCamera={rtc.flipCamera}
        onToggleChat={() => setChatOpen((o) => !o)}
        onEnd={endStream}
      />
    </div>
  );
}
