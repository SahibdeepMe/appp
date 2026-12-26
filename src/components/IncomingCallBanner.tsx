"use client";

import { PhoneCall, PhoneOff } from "lucide-react";

interface Props {
  callerName: string;
  onAccept: () => void;
  onDecline: () => void;
}

export function IncomingCallBanner({ callerName, onAccept, onDecline }: Props) {
  return (
    <div className="fixed left-4 right-4 top-20 z-50 mx-auto max-w-md rounded-2xl border border-emerald-500/40 bg-zinc-900/95 p-4 text-white shadow-2xl backdrop-blur">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
            Incoming 2-Way Call
          </p>
          <p className="text-sm font-bold">{callerName} wants to talk with camera & mic</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={onDecline}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-rose-600 text-white active:scale-95"
            aria-label="Decline call"
          >
            <PhoneOff size={18} />
          </button>
          <button
            onClick={onAccept}
            className="flex h-11 items-center gap-1.5 rounded-full bg-emerald-600 px-4 text-sm font-semibold text-white active:scale-95"
            aria-label="Accept call"
          >
            <PhoneCall size={18} />
            OK
          </button>
        </div>
      </div>
    </div>
  );
}
