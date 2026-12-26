"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { apiUrl } from "@/lib/api";

export interface ChatMessage {
  id: number;
  senderName: string;
  content: string;
  createdAt: number;
}

export function useRoomChat(roomCode: string, senderName: string, enabled = true) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const lastIdRef = useRef(0);

  useEffect(() => {
    if (!enabled || !roomCode) return;
    const poll = async () => {
      try {
        const res = await fetch(apiUrl(`/api/rooms/${roomCode}/chat?afterId=${lastIdRef.current}`));
        if (!res.ok) return;
        const data = await res.json();
        const incoming: ChatMessage[] = data.messages || [];
        if (incoming.length > 0) {
          lastIdRef.current = incoming[incoming.length - 1].id;
          setMessages((prev) => [...prev, ...incoming]);
        }
      } catch {}
    };

    poll();
    const timer = setInterval(poll, 2500);
    return () => clearInterval(timer);
  }, [roomCode, enabled]);

  const sendMessage = useCallback(
    async (content: string) => {
      if (!content.trim()) return;
      await fetch(apiUrl(`/api/rooms/${roomCode}/chat`), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ senderName, content }),
      });
    },
    [roomCode, senderName]
  );

  return { messages, sendMessage };
}
