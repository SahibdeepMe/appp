"use client";

import { Mic, MicOff, Video, VideoOff, SwitchCamera, PhoneOff, MessageSquare } from "lucide-react";

interface Props {
  isHost: boolean;
  audioEnabled: boolean;
  videoEnabled: boolean;
  onToggleAudio?: () => void;
  onToggleVideo?: () => void;
  onFlipCamera?: () => void;
  onToggleChat: () => void;
  onEnd: () => void;
}

export function ControlsBar({
  isHost, audioEnabled, videoEnabled, onToggleAudio, onToggleVideo, onFlipCamera, onToggleChat, onEnd,
}: Props) {
  const btnBase =
    "flex h-12 w-12 min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-black/55 text-white backdrop-blur active:scale-95 transition";

  return (
    <div
      className="fixed bottom-0 left-0 right-0 z-30 flex items-center justify-center gap-4 px-4"
      style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 1.25rem)" }}
    >
      {isHost && (
        <>
          <button onClick={onToggleAudio} className={btnBase} aria-label="Toggle microphone">
            {audioEnabled ? <Mic size={22} /> : <MicOff size={22} className="text-rose-400" />}
          </button>
          <button onClick={onToggleVideo} className={btnBase} aria-label="Toggle video">
            {videoEnabled ? <Video size={22} /> : <VideoOff size={22} className="text-rose-400" />}
          </button>
          <button onClick={onFlipCamera} className={btnBase} aria-label="Flip camera">
            <SwitchCamera size={22} />
          </button>
        </>
      )}
      <button onClick={onToggleChat} className={btnBase} aria-label="Open chat">
        <MessageSquare size={22} />
      </button>
      <button
        onClick={onEnd}
        className="flex h-12 w-12 min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-rose-600 text-white active:scale-95 transition"
        aria-label="End stream"
      >
        <PhoneOff size={22} />
      </button>
    </div>
  );
}
