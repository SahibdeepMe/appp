"use client";

import { use, useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useSignaling } from "@/hooks/useSignaling";
import { useWebRTC } from "@/hooks/useWebRTC";
import { useRoomChat } from "@/hooks/useRoomChat";
import { ConnectionBadge } from "@/components/ConnectionBadge";
import { ControlsBar } from "@/components/ControlsBar";

export default function WatchPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = use(params);
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [viewerId] = useState(() => (typeof crypto !== "undefined" ? crypto.randomUUID() : ""));
  const [calledHost, setCalledHost] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [msgText, setMsgText] = useState("");

  const handleSignalRef = useRef<(s: never) => void>(() => {});
  const { sendSignal, hostId } = useSignaling({
    roomCode: code,
    participantId: viewerId,
    displayName: "Viewer",
    role: "viewer",
    enabled: !!viewerId,
    onSignal: useCallback((sig) => handleSignalRef.current(sig as never), []),
    onRoomEnded: useCallback(() => {
      alert("Stream ended by host.");
      router.push("/");
    }, [router]),
  });

  const rtc = useWebRTC("viewer", sendSignal);
  handleSignalRef.current = rtc.handleSignal as (s: never) => void;

  useEffect(() => {
    if (hostId && !calledHost) {
      setCalledHost(true);
      rtc.callHost(hostId);
    }
  }, [hostId, calledHost, rtc]);

  useEffect(() => {
    if (videoRef.current && rtc.remoteStream) {
      videoRef.current.srcObject = rtc.remoteStream;
    }
  }, [rtc.remoteStream]);

  const chat = useRoomChat(code, "Viewer", !!viewerId);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-black">
      <video ref={videoRef} autoPlay playsInline className="h-full w-full object-cover" />
      <div
        className="fixed left-0 right-0 top-0 z-20 flex items-center justify-between px-4"
        style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 0.75rem)" }}
      >
        <ConnectionBadge state={rtc.connState} />
        <span className="rounded-full bg-black/60 px-3 py-1 font-mono text-xs font-bold tracking-widest text-white backdrop-blur">
          {code}
        </span>
      </div>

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
            onSubmit={(e) => { e.preventDefault(); chat.sendMessage(msgText); setMsgText(""); }}
            className="flex gap-2"
          >
            <input
              value={msgText}
              onChange={(e) => setMsgText(e.target.value)}
              placeholder="Message..."
              className="flex-1 rounded-xl bg-zinc-800 px-3 py-2 text-sm text-white outline-none"
            />
            <button type="submit" className="rounded-xl bg-sky-600 px-4 text-sm font-semibold">Send</button>
          </form>
        </div>
      )}

      <ControlsBar
        isHost={false}
        audioEnabled
        videoEnabled
        onToggleChat={() => setChatOpen((o) => !o)}
        onEnd={() => {
          rtc.cleanup();
          router.push("/");
        }}
      />
    </div>
  );
}
