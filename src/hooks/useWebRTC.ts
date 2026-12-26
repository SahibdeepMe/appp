"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { apiUrl } from "@/lib/api";
import type { SignalMessage } from "./useSignaling";

export type ConnectionState = "connecting" | "live" | "reconnecting" | "disconnected";

export function useWebRTC(
  role: "host" | "viewer",
  sendSignal: (targetId: string, type: "offer" | "answer" | "ice", payload: Record<string, unknown>) => Promise<void>
) {
  const [connState, setConnState] = useState<ConnectionState>("connecting");
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");
  const [audioEnabled, setAudioEnabled] = useState(true);
  const [videoEnabled, setVideoEnabled] = useState(true);

  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const iceConfigRef = useRef<RTCConfiguration>({
    iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
  });

  useEffect(() => {
    fetch(apiUrl("/api/ice-config"))
      .then((r) => r.json())
      .then((data) => {
        if (data.iceServers) iceConfigRef.current = { iceServers: data.iceServers };
      })
      .catch(() => {});
  }, []);

  const createPeer = useCallback(
    (peerId: string) => {
      const existing = peersRef.current.get(peerId);
      if (existing) return existing;

      const pc = new RTCPeerConnection(iceConfigRef.current);

      if (role === "host" && localStream) {
        localStream.getTracks().forEach((track) => pc.addTrack(track, localStream));
      }

      if (role === "viewer") {
        pc.ontrack = (event) => {
          setRemoteStream(event.streams[0] || new MediaStream([event.track]));
          setConnState("live");
        };
      }

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          sendSignal(peerId, "ice", event.candidate.toJSON() as unknown as Record<string, unknown>);
        }
      };

      pc.onconnectionstatechange = () => {
        switch (pc.connectionState) {
          case "connected":
            setConnState("live");
            break;
          case "connecting":
            setConnState("connecting");
            break;
          case "disconnected":
          case "failed":
            setConnState("reconnecting");
            pc.restartIce();
            break;
          case "closed":
            setConnState("disconnected");
            break;
        }
      };

      peersRef.current.set(peerId, pc);
      return pc;
    },
    [role, localStream, sendSignal]
  );

  const startLocalMedia = useCallback(async (mode: "environment" | "user" = "environment") => {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: mode }, width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: { echoCancellation: true, noiseSuppression: true },
    });
    setLocalStream(stream);
    setFacingMode(mode);
    setConnState("live");
    return stream;
  }, []);

  const flipCamera = useCallback(async () => {
    const nextMode = facingMode === "environment" ? "user" : "environment";
    const newStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: nextMode }, width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false,
    });
    const newVideoTrack = newStream.getVideoTracks()[0];

    if (localStream) {
      const oldTrack = localStream.getVideoTracks()[0];
      localStream.removeTrack(oldTrack);
      oldTrack?.stop();
      localStream.addTrack(newVideoTrack);
    }

    peersRef.current.forEach((pc) => {
      const sender = pc.getSenders().find((s) => s.track?.kind === "video");
      if (sender) sender.replaceTrack(newVideoTrack);
    });
    setFacingMode(nextMode);
  }, [facingMode, localStream]);

  const toggleAudio = useCallback(() => {
    localStream?.getAudioTracks().forEach((t) => (t.enabled = !t.enabled));
    setAudioEnabled((v) => !v);
  }, [localStream]);

  const toggleVideo = useCallback(() => {
    localStream?.getVideoTracks().forEach((t) => (t.enabled = !t.enabled));
    setVideoEnabled((v) => !v);
  }, [localStream]);

  const callHost = useCallback(
    async (hostId: string) => {
      const pc = createPeer(hostId);
      pc.addTransceiver("video", { direction: "recvonly" });
      pc.addTransceiver("audio", { direction: "recvonly" });
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await sendSignal(hostId, "offer", offer as unknown as Record<string, unknown>);
    },
    [createPeer, sendSignal]
  );

  const handleSignal = useCallback(
    async (sig: SignalMessage) => {
      const pc = createPeer(sig.senderId);
      if (sig.type === "offer") {
        await pc.setRemoteDescription(new RTCSessionDescription(sig.payload as unknown as RTCSessionDescriptionInit));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        await sendSignal(sig.senderId, "answer", answer as unknown as Record<string, unknown>);
      } else if (sig.type === "answer") {
        await pc.setRemoteDescription(new RTCSessionDescription(sig.payload as unknown as RTCSessionDescriptionInit));
      } else if (sig.type === "ice") {
        try {
          await pc.addIceCandidate(new RTCIceCandidate(sig.payload as unknown as RTCIceCandidateInit));
        } catch {}
      }
    },
    [createPeer, sendSignal]
  );

  useEffect(() => {
    const onOnline = () => peersRef.current.forEach((pc) => pc.restartIce());
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, []);

  const cleanup = useCallback(() => {
    peersRef.current.forEach((pc) => pc.close());
    peersRef.current.clear();
    localStream?.getTracks().forEach((t) => t.stop());
    setConnState("disconnected");
  }, [localStream]);

  return {
    connState, localStream, remoteStream, audioEnabled, videoEnabled,
    startLocalMedia, flipCamera, toggleAudio, toggleVideo, callHost, handleSignal, cleanup,
  };
}
