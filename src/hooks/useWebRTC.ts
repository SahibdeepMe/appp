"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { apiUrl } from "@/lib/api";
import type { SignalMessage, SignalType } from "./useSignaling";

export type ConnectionState = "connecting" | "live" | "reconnecting" | "disconnected";
export type TwoWayCallState = "idle" | "outgoing" | "incoming" | "active";

export function useWebRTC(
  role: "host" | "viewer",
  sendSignal: (targetId: string, type: SignalType, payload: Record<string, unknown>) => Promise<void>
) {
  const [connState, setConnState] = useState<ConnectionState>("connecting");
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");
  const [audioEnabled, setAudioEnabled] = useState(true);
  const [videoEnabled, setVideoEnabled] = useState(true);

  const [twoWayState, setTwoWayState] = useState<TwoWayCallState>("idle");
  const [callPeerId, setCallPeerId] = useState<string | null>(null);
  const [incomingCallerName, setIncomingCallerName] = useState<string>("Caller");

  const localStreamRef = useRef<MediaStream | null>(null);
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
      const stream = localStreamRef.current;

      if (role === "host" && stream) {
        stream.getTracks().forEach((track) => pc.addTrack(track, stream));
      }

      pc.ontrack = (event) => {
        const incoming = event.streams[0] || new MediaStream([event.track]);
        setRemoteStream(incoming);
        if (role === "viewer") {
          setConnState("live");
        }
      };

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
    [role, sendSignal]
  );

  const startLocalMedia = useCallback(
    async (mode: "environment" | "user" = "environment", portraitPreferred?: boolean) => {
      const isPortrait =
        portraitPreferred ??
        (typeof window !== "undefined" ? window.innerHeight > window.innerWidth : false);

      const videoConstraints: MediaTrackConstraints = {
        facingMode: { ideal: mode },
        width: { ideal: isPortrait ? 720 : 1280 },
        height: { ideal: isPortrait ? 1280 : 720 },
      };

      const stream = await navigator.mediaDevices.getUserMedia({
        video: videoConstraints,
        audio: { echoCancellation: true, noiseSuppression: true },
      });

      localStreamRef.current = stream;
      setLocalStream(stream);
      setFacingMode(mode);
      if (role === "host") setConnState("live");
      return stream;
    },
    [role]
  );

  const flipCamera = useCallback(async () => {
    const nextMode = facingMode === "environment" ? "user" : "environment";
    const newStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: nextMode }, width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false,
    });
    const newVideoTrack = newStream.getVideoTracks()[0];

    const current = localStreamRef.current;
    if (current) {
      const oldTrack = current.getVideoTracks()[0];
      if (oldTrack) {
        current.removeTrack(oldTrack);
        oldTrack.stop();
      }
      current.addTrack(newVideoTrack);
    }

    peersRef.current.forEach((pc) => {
      const sender = pc.getSenders().find((s) => s.track?.kind === "video");
      if (sender) sender.replaceTrack(newVideoTrack);
    });
    setFacingMode(nextMode);
  }, [facingMode]);

  const toggleAudio = useCallback(() => {
    localStreamRef.current?.getAudioTracks().forEach((t) => (t.enabled = !t.enabled));
    setAudioEnabled((v) => !v);
  }, []);

  const toggleVideo = useCallback(() => {
    localStreamRef.current?.getVideoTracks().forEach((t) => (t.enabled = !t.enabled));
    setVideoEnabled((v) => !v);
  }, []);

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

  const attachTwoWayTracksAndRenegotiate = useCallback(
    async (targetId: string) => {
      let stream = localStreamRef.current;
      if (!stream) {
        stream = await startLocalMedia("user");
      }
      const pc = createPeer(targetId);

      // Upgrade existing transceivers or add tracks so both video & audio are sent
      const transceivers = pc.getTransceivers();
      const videoTrack = stream.getVideoTracks()[0];
      const audioTrack = stream.getAudioTracks()[0];

      const videoTx = transceivers.find(
        (t) => t.receiver.track?.kind === "video" || t.sender.track?.kind === "video"
      );
      if (videoTx && videoTrack) {
        videoTx.direction = "sendrecv";
        await videoTx.sender.replaceTrack(videoTrack);
      } else if (videoTrack) {
        pc.addTrack(videoTrack, stream);
      }

      const audioTx = transceivers.find(
        (t) => t.receiver.track?.kind === "audio" || t.sender.track?.kind === "audio"
      );
      if (audioTx && audioTrack) {
        audioTx.direction = "sendrecv";
        await audioTx.sender.replaceTrack(audioTrack);
      } else if (audioTrack) {
        pc.addTrack(audioTrack, stream);
      }

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await sendSignal(targetId, "offer", offer as unknown as Record<string, unknown>);
    },
    [createPeer, sendSignal, startLocalMedia]
  );

  const requestTwoWayCall = useCallback(
    async (targetId: string, callerName: string) => {
      setCallPeerId(targetId);
      setTwoWayState("outgoing");
      await sendSignal(targetId, "call_request", { callerName });
    },
    [sendSignal]
  );

  const acceptTwoWayCall = useCallback(async () => {
    if (!callPeerId) return;
    setTwoWayState("active");
    await sendSignal(callPeerId, "call_accept", {});
    if (role === "viewer") {
      await attachTwoWayTracksAndRenegotiate(callPeerId);
    }
  }, [callPeerId, sendSignal, role, attachTwoWayTracksAndRenegotiate]);

  const declineTwoWayCall = useCallback(async () => {
    if (!callPeerId) return;
    await sendSignal(callPeerId, "call_decline", {});
    setTwoWayState("idle");
    setCallPeerId(null);
  }, [callPeerId, sendSignal]);

  const endTwoWayCall = useCallback(async () => {
    if (callPeerId) {
      await sendSignal(callPeerId, "call_end", {}).catch(() => {});
    }
    if (role === "viewer" && localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
      setLocalStream(null);
    }
    if (role === "host") {
      setRemoteStream(null);
    }
    setTwoWayState("idle");
    setCallPeerId(null);
  }, [callPeerId, role, sendSignal]);

  const handleSignal = useCallback(
    async (sig: SignalMessage) => {
      if (sig.type === "call_request") {
        setCallPeerId(sig.senderId);
        setIncomingCallerName(String(sig.payload?.callerName || "User"));
        setTwoWayState("incoming");
        return;
      }
      if (sig.type === "call_accept") {
        setTwoWayState("active");
        if (role === "viewer") {
          await attachTwoWayTracksAndRenegotiate(sig.senderId);
        }
        return;
      }
      if (sig.type === "call_decline" || sig.type === "call_end") {
        if (role === "viewer" && localStreamRef.current) {
          localStreamRef.current.getTracks().forEach((t) => t.stop());
          localStreamRef.current = null;
          setLocalStream(null);
        }
        if (role === "host") {
          setRemoteStream(null);
        }
        setTwoWayState("idle");
        setCallPeerId(null);
        return;
      }

      const pc = createPeer(sig.senderId);
      if (sig.type === "offer") {
        await pc.setRemoteDescription(
          new RTCSessionDescription(sig.payload as unknown as RTCSessionDescriptionInit)
        );
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        await sendSignal(sig.senderId, "answer", answer as unknown as Record<string, unknown>);
      } else if (sig.type === "answer") {
        await pc.setRemoteDescription(
          new RTCSessionDescription(sig.payload as unknown as RTCSessionDescriptionInit)
        );
      } else if (sig.type === "ice") {
        try {
          await pc.addIceCandidate(
            new RTCIceCandidate(sig.payload as unknown as RTCIceCandidateInit)
          );
        } catch {}
      }
    },
    [createPeer, sendSignal, role, attachTwoWayTracksAndRenegotiate]
  );

  useEffect(() => {
    const onOnline = () => peersRef.current.forEach((pc) => pc.restartIce());
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, []);

  const cleanup = useCallback(() => {
    peersRef.current.forEach((pc) => pc.close());
    peersRef.current.clear();
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    localStreamRef.current = null;
    setConnState("disconnected");
  }, []);

  return {
    connState,
    localStream,
    remoteStream,
    audioEnabled,
    videoEnabled,
    twoWayState,
    incomingCallerName,
    callPeerId,
    startLocalMedia,
    flipCamera,
    toggleAudio,
    toggleVideo,
    callHost,
    requestTwoWayCall,
    acceptTwoWayCall,
    declineTwoWayCall,
    endTwoWayCall,
    handleSignal,
    cleanup,
  };
}
