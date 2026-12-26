"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { apiUrl } from "@/lib/api";
import type { ViewerPermissions } from "@/lib/validators";

export type SignalType =
  | "offer"
  | "answer"
  | "ice"
  | "call_request"
  | "call_accept"
  | "call_decline"
  | "call_end"
  | "remote_control"
  | "reconnect_request";

export interface SignalMessage {
  id: number;
  senderId: string;
  targetId: string;
  type: SignalType;
  payload: Record<string, unknown>;
}

export interface RoomMeta {
  title: string;
  template: "security" | "minimal" | "studio" | "news";
  watermarkText: string | null;
  watermarkLogo: string | null;
  watermarkPos: "top-left" | "top-right" | "bottom-left" | "bottom-right";
  thumbnailUrl: string | null;
  aspectMode: "auto" | "portrait" | "landscape";
  hasPassword?: boolean;
  viewerPermissions?: ViewerPermissions;
}

interface Options {
  roomCode: string;
  participantId: string;
  displayName: string;
  role: "host" | "viewer";
  token?: string;
  password?: string;
  onSignal: (signal: SignalMessage) => void;
  onRoomEnded?: () => void;
  onTokenRevoked?: () => void;
  onPasswordRequired?: () => void;
  enabled: boolean;
}

export function useSignaling({
  roomCode,
  participantId,
  displayName,
  role,
  token,
  password,
  onSignal,
  onRoomEnded,
  onTokenRevoked,
  onPasswordRequired,
  enabled,
}: Options) {
  const lastSignalIdRef = useRef(0);
  const [viewerCount, setViewerCount] = useState(0);
  const [hostId, setHostId] = useState<string | null>(null);
  const [shareToken, setShareToken] = useState<string | null>(token ?? null);
  const [roomMeta, setRoomMeta] = useState<RoomMeta | null>(null);
  const [viewers, setViewers] = useState<Array<{ id: string; displayName: string }>>([]);

  const sendSignal = useCallback(
    async (targetId: string, type: SignalType, payload: Record<string, unknown>) => {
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
          body: JSON.stringify({ participantId, displayName, role, token, password }),
        });
        if (res.status === 401) {
          onPasswordRequired?.();
          return;
        }
        if (res.status === 403) {
          onTokenRevoked?.();
          return;
        }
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
        if (data.shareToken) setShareToken(data.shareToken);
        if (data.roomMeta) setRoomMeta(data.roomMeta);
      } catch {}
    };

    const pollSignals = async () => {
      try {
        const tokenParam = token ? `&token=${encodeURIComponent(token)}` : "";
        const res = await fetch(
          apiUrl(
            `/api/rooms/${roomCode}/signal?targetId=${encodeURIComponent(participantId)}&afterId=${lastSignalIdRef.current}${tokenParam}`
          )
        );
        if (res.status === 403) {
          onTokenRevoked?.();
          return;
        }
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
  }, [
    enabled,
    roomCode,
    participantId,
    displayName,
    role,
    token,
    password,
    onSignal,
    onRoomEnded,
    onTokenRevoked,
    onPasswordRequired,
  ]);

  return { sendSignal, viewerCount, hostId, viewers, roomMeta, shareToken, setShareToken };
}
