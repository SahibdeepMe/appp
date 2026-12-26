"use client";

import { useEffect, useState } from "react";
import type { RoomMeta } from "@/hooks/useSignaling";

interface Props {
  meta: RoomMeta;
  code: string;
}

export function StreamOverlay({ meta, code }: Props) {
  const [clock, setClock] = useState("");

  useEffect(() => {
    const tick = () => {
      const d = new Date();
      setClock(d.toLocaleTimeString([], { hour12: false }) + " · " + d.toLocaleDateString());
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  const posClasses: Record<RoomMeta["watermarkPos"], string> = {
    "top-left": "top-16 left-4",
    "top-right": "top-16 right-4 items-end text-right",
    "bottom-left": "bottom-24 left-4",
    "bottom-right": "bottom-24 right-4 items-end text-right",
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-10 select-none">
      {/* Custom Watermark / Logo */}
      {(meta.watermarkLogo || meta.watermarkText) && (
        <div className={`fixed flex flex-col gap-1 ${posClasses[meta.watermarkPos]}`}>
          {meta.watermarkLogo && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={meta.watermarkLogo}
              alt="Watermark"
              className="max-h-12 max-w-[140px] rounded-lg object-contain opacity-90 drop-shadow"
            />
          )}
          {meta.watermarkText && (
            <span className="rounded-md bg-black/45 px-2.5 py-1 text-xs font-semibold tracking-wide text-white/95 backdrop-blur-sm">
              {meta.watermarkText}
            </span>
          )}
        </div>
      )}

      {/* Template HUDs */}
      {meta.template === "security" && (
        <>
          <div className="fixed left-4 top-20 flex items-center gap-2 rounded bg-black/50 px-2.5 py-1 font-mono text-[11px] text-emerald-300 backdrop-blur-sm">
            <span className="h-2 w-2 rounded-full bg-rose-500 animate-pulse" />
            <span>REC · {meta.title.toUpperCase()}</span>
          </div>
          <div className="fixed bottom-24 left-4 rounded bg-black/50 px-2.5 py-1 font-mono text-[11px] text-zinc-200 backdrop-blur-sm">
            CAM-{code} · {clock}
          </div>
        </>
      )}

      {meta.template === "studio" && (
        <div className="fixed bottom-24 left-4 right-4 max-w-md rounded-xl border-l-4 border-emerald-500 bg-black/70 px-4 py-2.5 text-white backdrop-blur">
          <p className="text-xs font-bold uppercase tracking-wider text-emerald-400">Live Studio</p>
          <p className="text-sm font-semibold">{meta.title}</p>
        </div>
      )}

      {meta.template === "news" && (
        <div className="fixed bottom-24 left-4 right-4 overflow-hidden rounded-lg bg-rose-700/90 text-white shadow-lg backdrop-blur">
          <div className="flex items-center gap-2 px-3 py-1.5 text-xs font-bold uppercase tracking-wider">
            <span className="rounded bg-white px-1.5 py-0.5 text-[10px] text-rose-700">LIVE</span>
            <span className="truncate">{meta.title} — {clock}</span>
          </div>
        </div>
      )}
    </div>
  );
}
