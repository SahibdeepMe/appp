import type { ConnectionState } from "@/hooks/useWebRTC";

const STYLES: Record<ConnectionState, string> = {
  connecting: "bg-amber-500/80 text-white",
  live: "bg-emerald-500/90 text-white",
  reconnecting: "bg-orange-500/90 text-white animate-pulse",
  disconnected: "bg-rose-600/90 text-white",
};

export function ConnectionBadge({ state }: { state: ConnectionState }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-wide backdrop-blur ${STYLES[state]}`}>
      <span className="h-2 w-2 rounded-full bg-white" />
      {state}
    </span>
  );
}
