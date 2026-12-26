"use client";

import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  SwitchCamera,
  PhoneOff,
  MessageSquare,
  PhoneCall,
  Palette,
  Maximize2,
} from "lucide-react";
import type { TwoWayCallState } from "@/hooks/useWebRTC";

interface Props {
  isHost: boolean;
  audioEnabled: boolean;
  videoEnabled: boolean;
  twoWayState?: TwoWayCallState;
  canStartTwoWay?: boolean;
  onToggleAudio?: () => void;
  onToggleVideo?: () => void;
  onFlipCamera?: () => void;
  onToggleChat: () => void;
  onTwoWayAction?: () => void;
  onToggleCustomize?: () => void;
  onToggleFit?: () => void;
  onEnd: () => void;
}

export function ControlsBar({
  isHost,
  audioEnabled,
  videoEnabled,
  twoWayState = "idle",
  canStartTwoWay = false,
  onToggleAudio,
  onToggleVideo,
  onFlipCamera,
  onToggleChat,
  onTwoWayAction,
  onToggleCustomize,
  onToggleFit,
  onEnd,
}: Props) {
  const btnBase =
    "flex h-12 w-12 min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-black/60 text-white backdrop-blur active:scale-95 transition";

  const showMediaControls = isHost || twoWayState === "active";

  return (
    <div
      className="fixed bottom-0 left-0 right-0 z-30 flex flex-wrap items-center justify-center gap-2.5 px-3"
      style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 1rem)" }}
    >
      {showMediaControls && (
        <>
          <button onClick={onToggleAudio} className={btnBase} aria-label="Toggle microphone">
            {audioEnabled ? <Mic size={20} /> : <MicOff size={20} className="text-rose-400" />}
          </button>
          <button onClick={onToggleVideo} className={btnBase} aria-label="Toggle video">
            {videoEnabled ? <Video size={20} /> : <VideoOff size={20} className="text-rose-400" />}
          </button>
          <button onClick={onFlipCamera} className={btnBase} aria-label="Flip camera">
            <SwitchCamera size={20} />
          </button>
        </>
      )}

      {(canStartTwoWay || twoWayState !== "idle") && onTwoWayAction && (
        <button
          onClick={onTwoWayAction}
          className={`flex h-12 min-h-[44px] items-center justify-center gap-1.5 rounded-full px-4 text-xs font-semibold text-white backdrop-blur active:scale-95 transition ${
            twoWayState === "active"
              ? "bg-amber-600"
              : twoWayState === "outgoing"
                ? "bg-sky-600 animate-pulse"
                : "bg-emerald-600"
          }`}
          aria-label="Two-way call"
        >
          <PhoneCall size={18} />
          <span>
            {twoWayState === "active"
              ? "End Call"
              : twoWayState === "outgoing"
                ? "Calling..."
                : "2-Way Call"}
          </span>
        </button>
      )}

      {isHost && onToggleCustomize && (
        <button onClick={onToggleCustomize} className={btnBase} aria-label="Customize stream">
          <Palette size={20} />
        </button>
      )}

      {onToggleFit && (
        <button onClick={onToggleFit} className={btnBase} aria-label="Toggle aspect fit">
          <Maximize2 size={18} />
        </button>
      )}

      <button onClick={onToggleChat} className={btnBase} aria-label="Open chat">
        <MessageSquare size={20} />
      </button>

      <button
        onClick={onEnd}
        className="flex h-12 w-12 min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-rose-600 text-white active:scale-95 transition"
        aria-label="End stream"
      >
        <PhoneOff size={20} />
      </button>
    </div>
  );
}
