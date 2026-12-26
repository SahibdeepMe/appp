"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { apiUrl } from "@/lib/api";
import { decryptText, deriveRoomKey, encryptText } from "@/lib/e2ee";

export interface ChatMessage {
  id: number;
  senderName: string;
  content: string;
  createdAt: number;
}

export function useRoomChat(
  roomCode: string,
  senderName: string,
  enabled = true,
  e2eeSecret?: string | null
) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const lastIdRef = useRef(0);
  const keyRef = useRef<CryptoKey | null>(null);

  useEffect(() => {
    if (!e2eeSecret) {
      keyRef.current = null;
      return;
    }
    deriveRoomKey(e2eeSecret)
      .then((k) => {
        keyRef.current = k;
      })
      .catch(() => {});
  }, [e2eeSecret]);

  useEffect(() => {
    if (!enabled || !roomCode) return;
    const poll = async () => {
      try {
        const res = await fetch(
          apiUrl(`/api/rooms/${roomCode}/chat?afterId=${lastIdRef.current}`)
        );
        if (!res.ok) return;
        const data = await res.json();
        const incoming: ChatMessage[] = data.messages || [];
        if (incoming.length > 0) {
          lastIdRef.current = incoming[incoming.length - 1].id;
          const decrypted = await Promise.all(
            incoming.map(async (m) => ({
              ...m,
              content: await decryptText(keyRef.current, m.content),
            }))
          );
          setMessages((prev) => [...prev, ...decrypted]);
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
      const encrypted = await encryptText(keyRef.current, content.trim());
      await fetch(apiUrl(`/api/rooms/${roomCode}/chat`), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ senderName, content: encrypted }),
      });
    },
    [roomCode, senderName]
  );

  return { messages, sendMessage };
}
