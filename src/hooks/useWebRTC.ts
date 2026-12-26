"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { apiUrl } from "@/lib/api";
import { deriveRoomKey } from "@/lib/e2ee";
import type { SignalMessage, SignalType } from "./useSignaling";

export type ConnectionState = "connecting" | "live" | "reconnecting" | "disconnected";
export type TwoWayCallState = "idle" | "outgoing" | "incoming" | "active";
export type RemoteControlAction = "flip" | "torch" | "toggle_mic" | "toggle_video" | "lock_screen";

export function useWebRTC(
  role: "host" | "viewer",
  sendSignal: (targetId: string, type: SignalType, payload: Record<string, unknown>) => Promise<void>,
  options?: {
    e2eeSecret?: string | null;
    onRemoteControl?: (action: RemoteControlAction) => void;
  }
) {
  const [connState, setConnState] = useState<ConnectionState>("connecting");
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");
  const [audioEnabled, setAudioEnabled] = useState(true);
  const [videoEnabled, setVideoEnabled] = useState(true);
  const [torchEnabled, setTorchEnabled] = useState(false);
  const [e2eeActive, setE2eeActive] = useState(false);

  const [twoWayState, setTwoWayState] = useState<TwoWayCallState>("idle");
  const [callPeerId, setCallPeerId] = useState<string | null>(null);
  const [incomingCallerName, setIncomingCallerName] = useState<string>("Caller");

  const localStreamRef = useRef<MediaStream | null>(null);
  const pendingIceRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const onRemoteControlRef = useRef(options?.onRemoteControl);
  onRemoteControlRef.current = options?.onRemoteControl;

  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const iceConfigRef = useRef<RTCConfiguration>({
    iceServers: [
      { urls: "stun:stun.l.google.com:19302" },
      { urls: "stun:stun1.l.google.com:19302" },
    ],
  });
  const iceReadyRef = useRef<Promise<void> | null>(null);

  useEffect(() => {
    if (!options?.e2eeSecret) return;
    deriveRoomKey(options.e2eeSecret)
      .then((k) => setE2eeActive(Boolean(k)))
      .catch(() => {});
  }, [options?.e2eeSecret]);

  useEffect(() => {
    iceReadyRef.current = fetch(apiUrl("/api/ice-config"))
      .then((r) => r.json())
      .then((data) => {
        if (data.iceServers) iceConfigRef.current = { iceServers: data.iceServers };
      })
      .catch(() => {});
  }, []);

  const flushPendingIce = useCallback(async (peerId: string, pc: RTCPeerConnection) => {
    const queued = pendingIceRef.current.get(peerId);
    if (!queued || queued.length === 0) return;
    pendingIceRef.current.delete(peerId);
    for (const candidate of queued) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch {}
    }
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

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: mode },
          width: { ideal: isPortrait ? 720 : 1280 },
          height: { ideal: isPortrait ? 1280 : 720 },
        },
        audio: { echoCancellation: true, noiseSuppression: true },
      });

      localStreamRef.current = stream;
      setLocalStream(stream);
      setFacingMode(mode);
      if (role === "host") {
        setConnState("live");
        peersRef.current.forEach((pc) => {
          if (pc.getSenders().length === 0) {
            stream.getTracks().forEach((track) => pc.addTrack(track, stream));
          }
        });
      }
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
    setTorchEnabled(false);
    setFacingMode(nextMode);
  }, [facingMode]);

  const toggleTorch = useCallback(async () => {
    const track = localStreamRef.current?.getVideoTracks()[0];
    if (!track) return;
    const next = !torchEnabled;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchEnabled(next);
    } catch {}
  }, [torchEnabled]);

  const toggleAudio = useCallback(() => {
    const next = !audioEnabled;
    localStreamRef.current?.getAudioTracks().forEach((t) => (t.enabled = next));
    setAudioEnabled(next);
  }, [audioEnabled]);

  const toggleVideo = useCallback(() => {
    const next = !videoEnabled;
    localStreamRef.current?.getVideoTracks().forEach((t) => (t.enabled = next));
    setVideoEnabled(next);
  }, [videoEnabled]);

  const callHost = useCallback(
    async (hostId: string) => {
      if (iceReadyRef.current) await iceReadyRef.current;
      const existing = peersRef.current.get(hostId);
      if (existing) {
        existing.close();
        peersRef.current.delete(hostId);
      }
      pendingIceRef.current.delete(hostId);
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

  const sendRemoteControl = useCallback(
    async (targetId: string, action: RemoteControlAction) => {
      await sendSignal(targetId, "remote_control", { action });
    },
    [sendSignal]
  );

  const reconnectHost = useCallback(
    async (hostId: string) => {
      setRemoteStream(null);
      setConnState("connecting");
      await callHost(hostId);
    },
    [callHost]
  );

  const reloadConnections = useCallback(
    async (viewerIds: string[]) => {
      peersRef.current.forEach((pc) => pc.close());
      peersRef.current.clear();
      pendingIceRef.current.clear();
      setRemoteStream(null);
      await Promise.all(
        viewerIds.map((id) => sendSignal(id, "reconnect_request", {}).catch(() => {}))
      );
    },
    [sendSignal]
  );

  const handleSignal = useCallback(
    async (sig: SignalMessage) => {
      if (sig.type === "reconnect_request") {
        if (role === "viewer") {
          await reconnectHost(sig.senderId);
        }
        return;
      }
      if (sig.type === "remote_control") {
        const action = sig.payload?.action as RemoteControlAction | undefined;
        if (action && onRemoteControlRef.current) {
          onRemoteControlRef.current(action);
        }
        return;
      }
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

      if (iceReadyRef.current) await iceReadyRef.current;

      if (sig.type === "offer" && role === "host") {
        // Fresh offer from viewer -> replace any stale peer connection cleanly
        const old = peersRef.current.get(sig.senderId);
        if (old && old.signalingState !== "stable" && old.connectionState === "failed") {
          old.close();
          peersRef.current.delete(sig.senderId);
        }
      }

      const pc = createPeer(sig.senderId);
      if (sig.type === "offer") {
        await pc.setRemoteDescription(
          new RTCSessionDescription(sig.payload as unknown as RTCSessionDescriptionInit)
        );
        await flushPendingIce(sig.senderId, pc);
        if (role === "host" && localStreamRef.current) {
          const stream = localStreamRef.current;
          const senders = pc.getSenders();
          stream.getTracks().forEach((track) => {
            const already = senders.find((s) => s.track?.kind === track.kind);
            if (!already) {
              pc.addTrack(track, stream);
            }
          });
        }
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        await sendSignal(sig.senderId, "answer", answer as unknown as Record<string, unknown>);
      } else if (sig.type === "answer") {
        await pc.setRemoteDescription(
          new RTCSessionDescription(sig.payload as unknown as RTCSessionDescriptionInit)
        );
        await flushPendingIce(sig.senderId, pc);
      } else if (sig.type === "ice") {
        const candidate = sig.payload as unknown as RTCIceCandidateInit;
        if (!pc.remoteDescription) {
          const q = pendingIceRef.current.get(sig.senderId) ?? [];
          q.push(candidate);
          pendingIceRef.current.set(sig.senderId, q);
        } else {
          try {
            await pc.addIceCandidate(new RTCIceCandidate(candidate));
          } catch {}
        }
      }
    },
    [createPeer, sendSignal, role, attachTwoWayTracksAndRenegotiate, reconnectHost, flushPendingIce]
  );

  useEffect(() => {
    const onOnline = () => peersRef.current.forEach((pc) => pc.restartIce());
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, []);

  const cleanup = useCallback(() => {
    peersRef.current.forEach((pc) => pc.close());
    peersRef.current.clear();
    pendingIceRef.current.clear();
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
    torchEnabled,
    e2eeActive,
    twoWayState,
    incomingCallerName,
    callPeerId,
    startLocalMedia,
    flipCamera,
    toggleTorch,
    toggleAudio,
    toggleVideo,
    callHost,
    requestTwoWayCall,
    acceptTwoWayCall,
    declineTwoWayCall,
    endTwoWayCall,
    sendRemoteControl,
    reconnectHost,
    reloadConnections,
    handleSignal,
    cleanup,
  };
}
