"use client";

export async function deriveRoomKey(secret: string): Promise<CryptoKey | null> {
  if (typeof window === "undefined" || !window.crypto?.subtle || !secret) return null;
  const enc = new TextEncoder().encode(`sentinel-e2ee:${secret}`);
  const digest = await window.crypto.subtle.digest("SHA-256", enc);
  return window.crypto.subtle.importKey("raw", digest, { name: "AES-GCM" }, false, [
    "encrypt",
    "decrypt",
  ]);
}

function toBase64(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function fromBase64(str: string): Uint8Array {
  const bin = atob(str);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export async function encryptText(key: CryptoKey | null, plaintext: string): Promise<string> {
  if (!key) return plaintext;
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(plaintext);
  const cipher = await window.crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    encoded
  );
  const combined = new Uint8Array(iv.length + cipher.byteLength);
  combined.set(iv, 0);
  combined.set(new Uint8Array(cipher), iv.length);
  return `e2ee:${toBase64(combined)}`;
}

export async function decryptText(key: CryptoKey | null, value: string): Promise<string> {
  if (!value.startsWith("e2ee:") || !key) return value;
  try {
    const combined = fromBase64(value.slice(5));
    const iv = combined.slice(0, 12);
    const cipher = combined.slice(12);
    const plain = await window.crypto.subtle.decrypt(
      { name: "AES-GCM", iv },
      key,
      cipher
    );
    return new TextDecoder().decode(plain);
  } catch {
    return "[Encrypted message]";
  }
}

export function supportsEncodedStreams(): boolean {
  if (typeof window === "undefined") return false;
  return (
    typeof RTCRtpSender !== "undefined" &&
    "createEncodedStreams" in RTCRtpSender.prototype &&
    typeof RTCRtpReceiver !== "undefined" &&
    "createEncodedStreams" in RTCRtpReceiver.prototype
  );
}

export function applySenderE2EE(sender: RTCRtpSender, key: CryptoKey) {
  const s = sender as RTCRtpSender & {
    createEncodedStreams?: () => { readable: ReadableStream; writable: WritableStream };
  };
  if (!s.createEncodedStreams) return;
  try {
    const { readable, writable } = s.createEncodedStreams();
    const transform = new TransformStream({
      async transform(frame, controller) {
        try {
          const data = new Uint8Array(frame.data);
          // Leave first 1 byte unencrypted for VP8/H264/Opus header compatibility
          if (data.byteLength <= 4) {
            controller.enqueue(frame);
            return;
          }
          const iv = window.crypto.getRandomValues(new Uint8Array(12));
          const cipher = await window.crypto.subtle.encrypt(
            { name: "AES-GCM", iv },
            key,
            data.slice(1)
          );
          const out = new Uint8Array(1 + 12 + cipher.byteLength + 1);
          out[0] = data[0];
          out.set(iv, 1);
          out.set(new Uint8Array(cipher), 13);
          out[out.length - 1] = 0xa5; // E2EE frame marker
          frame.data = out.buffer;
        } catch {}
        controller.enqueue(frame);
      },
    });
    readable.pipeThrough(transform).pipeTo(writable).catch(() => {});
  } catch {}
}

export function applyReceiverE2EE(receiver: RTCRtpReceiver, key: CryptoKey) {
  const r = receiver as RTCRtpReceiver & {
    createEncodedStreams?: () => { readable: ReadableStream; writable: WritableStream };
  };
  if (!r.createEncodedStreams) return;
  try {
    const { readable, writable } = r.createEncodedStreams();
    const transform = new TransformStream({
      async transform(frame, controller) {
        try {
          const data = new Uint8Array(frame.data);
          if (data.byteLength <= 14 || data[data.length - 1] !== 0xa5) {
            controller.enqueue(frame);
            return;
          }
          const iv = data.slice(1, 13);
          const cipher = data.slice(13, data.length - 1);
          const plain = await window.crypto.subtle.decrypt(
            { name: "AES-GCM", iv },
            key,
            cipher
          );
          const out = new Uint8Array(1 + plain.byteLength);
          out[0] = data[0];
          out.set(new Uint8Array(plain), 1);
          frame.data = out.buffer;
        } catch {}
        controller.enqueue(frame);
      },
    });
    readable.pipeThrough(transform).pipeTo(writable).catch(() => {});
  } catch {}
}
