"use client";

import { Flashlight, SwitchCamera, MicOff, VideoOff, Lock } from "lucide-react";
import type { ViewerPermissions } from "@/lib/validators";
import type { RemoteControlAction } from "@/hooks/useWebRTC";

interface Props {
  permissions: ViewerPermissions;
  onAction: (action: RemoteControlAction) => void;
}

export function RemoteControlBar({ permissions, onAction }: Props) {
  const hasAny =
    permissions.allowTorch ||
    permissions.allowFlip ||
    permissions.allowMicControl ||
    permissions.allowVideoControl ||
    permissions.allowLockScreen;

  if (!hasAny) return null;

  const btn =
    "flex h-10 min-w-[40px] items-center gap-1.5 rounded-full border border-white/15 bg-black/55 px-3 text-xs font-medium text-white backdrop-blur-xl hover:bg-white/15 active:scale-95 transition";

  return (
    <div className="fixed left-4 top-16 z-20 flex flex-wrap gap-1.5">
      {permissions.allowTorch && (
        <button onClick={() => onAction("torch")} className={btn} title="Toggle Host Flashlight">
          <Flashlight size={14} className="text-amber-300" />
          <span>Torch</span>
        </button>
      )}
      {permissions.allowFlip && (
        <button onClick={() => onAction("flip")} className={btn} title="Flip Host Camera">
          <SwitchCamera size={14} className="text-sky-300" />
          <span>Flip</span>
        </button>
      )}
      {permissions.allowMicControl && (
        <button onClick={() => onAction("toggle_mic")} className={btn} title="Mute/Unmute Host Mic">
          <MicOff size={14} className="text-emerald-300" />
          <span>Mic</span>
        </button>
      )}
      {permissions.allowVideoControl && (
        <button onClick={() => onAction("toggle_video")} className={btn} title="Pause/Resume Host Video">
          <VideoOff size={14} className="text-violet-300" />
          <span>Cam</span>
        </button>
      )}
      {permissions.allowLockScreen && (
        <button onClick={() => onAction("lock_screen")} className={btn} title="Toggle Host Blackout Lock">
          <Lock size={14} className="text-rose-300" />
          <span>Lock</span>
        </button>
      )}
    </div>
  );
}
