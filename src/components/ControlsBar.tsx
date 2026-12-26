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
  Flashlight,
  Lock,
  RefreshCcw,
} from "lucide-react";
import type { TwoWayCallState } from "@/hooks/useWebRTC";

interface Props {
  isHost: boolean;
  audioEnabled: boolean;
  videoEnabled: boolean;
  torchEnabled?: boolean;
  twoWayState?: TwoWayCallState;
  canStartTwoWay?: boolean;
  onToggleAudio?: () => void;
  onToggleVideo?: () => void;
  onFlipCamera?: () => void;
  onToggleTorch?: () => void;
  onToggleLockScreen?: () => void;
  onToggleChat: () => void;
  onTwoWayAction?: () => void;
  onToggleCustomize?: () => void;
  onToggleFit?: () => void;
  onReconnect?: () => void;
  onEnd: () => void;
}

export function ControlsBar({
  isHost,
  audioEnabled,
  videoEnabled,
  torchEnabled = false,
  twoWayState = "idle",
  canStartTwoWay = false,
  onToggleAudio,
  onToggleVideo,
  onFlipCamera,
  onToggleTorch,
  onToggleLockScreen,
  onToggleChat,
  onTwoWayAction,
  onToggleCustomize,
  onToggleFit,
  onReconnect,
  onEnd,
}: Props) {
  const btnBase =
    "flex h-11 w-11 min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-white/15 bg-black/50 text-white backdrop-blur-xl hover:bg-white/15 active:scale-95 transition";

  const showMediaControls = isHost || twoWayState === "active";

  return (
    <div
      className="fixed bottom-0 left-0 right-0 z-30 flex justify-center px-3"
      style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 1rem)" }}
    >
      <div className="flex flex-wrap items-center justify-center gap-2 rounded-full border border-white/10 bg-zinc-950/75 p-2 shadow-2xl backdrop-blur-2xl">
        {showMediaControls && (
          <>
            <button onClick={onToggleAudio} className={btnBase} aria-label="Toggle microphone">
              {audioEnabled ? <Mic size={19} /> : <MicOff size={19} className="text-rose-400" />}
            </button>
            <button onClick={onToggleVideo} className={btnBase} aria-label="Toggle video">
              {videoEnabled ? <Video size={19} /> : <VideoOff size={19} className="text-rose-400" />}
            </button>
            <button onClick={onFlipCamera} className={btnBase} aria-label="Flip camera">
              <SwitchCamera size={19} />
            </button>
          </>
        )}

        {isHost && onToggleTorch && (
          <button
            onClick={onToggleTorch}
            className={`${btnBase} ${torchEnabled ? "border-amber-400/50 bg-amber-500/25 text-amber-300" : ""}`}
            aria-label="Toggle flashlight"
          >
            <Flashlight size={19} />
          </button>
        )}

        {isHost && onToggleLockScreen && (
          <button onClick={onToggleLockScreen} className={btnBase} aria-label="Stealth blackout screen">
            <Lock size={18} />
          </button>
        )}

        {(canStartTwoWay || twoWayState !== "idle") && onTwoWayAction && (
          <button
            onClick={onTwoWayAction}
            className={`flex h-11 min-h-[44px] items-center justify-center gap-1.5 rounded-full px-4 text-xs font-semibold text-white shadow-lg active:scale-95 transition ${
              twoWayState === "active"
                ? "bg-gradient-to-r from-amber-500 to-orange-600"
                : twoWayState === "outgoing"
                  ? "bg-gradient-to-r from-sky-500 to-indigo-600 animate-pulse"
                  : "bg-gradient-to-r from-emerald-500 to-teal-500"
            }`}
            aria-label="Two-way call"
          >
            <PhoneCall size={16} />
            <span>
              {twoWayState === "active"
                ? "End Call"
                : twoWayState === "outgoing"
                  ? "Calling..."
                  : "Call"}
            </span>
          </button>
        )}

        {isHost && onToggleCustomize && (
          <button onClick={onToggleCustomize} className={btnBase} aria-label="Customize stream">
            <Palette size={19} />
          </button>
        )}

        {onToggleFit && (
          <button onClick={onToggleFit} className={btnBase} aria-label="Toggle aspect fit">
            <Maximize2 size={17} />
          </button>
        )}

        {onReconnect && (
          <button
            onClick={onReconnect}
            className={btnBase}
            aria-label="Reload connection"
            title="Reload camera & audio connection"
          >
            <RefreshCcw size={17} />
          </button>
        )}

        <button onClick={onToggleChat} className={btnBase} aria-label="Open chat">
          <MessageSquare size={19} />
        </button>

        <button
          onClick={onEnd}
          className="flex h-11 w-11 min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-gradient-to-r from-rose-500 to-pink-600 text-white shadow-lg shadow-rose-500/25 active:scale-95 transition"
          aria-label="End stream"
        >
          <PhoneOff size={19} />
        </button>
      </div>
    </div>
  );
}
