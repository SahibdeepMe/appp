"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { apiUrl } from "@/lib/api";

export interface SignalMessage {
  id: number;
  senderId: string;
  targetId: string;
  type: "offer" | "answer" | "ice";
  payload: Record<string, unknown>;
}

interface Options {
  roomCode: string;
  participantId: string;
  displayName: string;
  role: "host" | "viewer";
  onSignal: (signal: SignalMessage) => void;
  onRoomEnded?: () => void;
  enabled: boolean;
}

export function useSignaling({
  roomCode,
  participantId,
  displayName,
  role,
  onSignal,
  onRoomEnded,
  enabled,
}: Options) {
  const lastSignalIdRef = useRef(0);
  const [viewerCount, setViewerCount] = useState(0);
  const [hostId, setHostId] = useState<string | null>(null);
  const [viewers, setViewers] = useState<Array<{ id: string; displayName: string }>>([]);

  const sendSignal = useCallback(
    async (targetId: string, type: "offer" | "answer" | "ice", payload: Record<string, unknown>) => {
      await fetch(apiUrl(`/api/rooms/${roomCode}/signal`), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ senderId: participantId, targetId, type, payload }),
      });
    },
    [roomCode, participantId]
  );

  useEffect(() => {
    if (!enabled || !roomCode || !participantId) return;
    let active = true;

    const heartbeat = async () => {
      try {
        const res = await fetch(apiUrl(`/api/rooms/${roomCode}/join`), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ participantId, displayName, role }),
        });
        if (res.status === 404) {
          onRoomEnded?.();
          return;
        }
        if (!res.ok) return;
        const data = await res.json();
        if (!active) return;
        setHostId(data.hostId);
        setViewerCount(data.viewerCount ?? 0);
        setViewers(data.viewers ?? []);
      } catch {}
    };

    const pollSignals = async () => {
      try {
        const res = await fetch(
          apiUrl(`/api/rooms/${roomCode}/signal?targetId=${encodeURIComponent(participantId)}&afterId=${lastSignalIdRef.current}`)
        );
        if (!res.ok) return;
        const data = await res.json();
        if (data.status === "ended") {
          onRoomEnded?.();
          return;
        }
        for (const sig of (data.signals || []) as SignalMessage[]) {
          if (sig.id > lastSignalIdRef.current) {
            lastSignalIdRef.current = sig.id;
            onSignal(sig);
          }
        }
      } catch {}
    };

    heartbeat();
    const hbTimer = setInterval(heartbeat, 4000);
    const sigTimer = setInterval(pollSignals, 1000);

    return () => {
      active = false;
      clearInterval(hbTimer);
      clearInterval(sigTimer);
    };
  }, [enabled, roomCode, participantId, displayName, role, onSignal, onRoomEnded]);

  return { sendSignal, viewerCount, hostId, viewers };
}
