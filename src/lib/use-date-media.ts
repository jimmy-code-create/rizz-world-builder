import { useCallback, useEffect, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { subscribeSafely } from "@/lib/realtime";
import { getRoomIceConfiguration } from "@/lib/webrtc";

const STUN_ONLY: RTCIceServer[] = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
];

export type DateMediaStatus = "idle" | "requesting" | "connecting" | "connected" | "failed";

type SignalPayload = {
  from?: unknown;
  to?: unknown;
  sdp?: unknown;
  candidate?: unknown;
  on?: unknown;
};

function mediaErrorMessage(error: unknown): string {
  const name = (error as { name?: string } | null)?.name ?? "";
  if (name === "NotAllowedError" || name === "PermissionDeniedError") {
    return "Allow camera and microphone access, then try a video date again. You can still chat.";
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError") {
    return "No camera or microphone was found. You can still chat.";
  }
  if (name === "NotReadableError" || name === "TrackStartError") {
    return "Your camera or microphone is in use by another app. You can still chat.";
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    return "This browser can't open video here. Open RIZZ in a browser with camera support over HTTPS.";
  }
  return "Couldn't start your camera or microphone. You can still chat.";
}

/**
 * WebRTC for one video date.
 *
 * The room channel already carries chat and spark votes. This hook opens its
 * own tiny signalling channel per offer, runs a single caller-only offer (so
 * there is no glare to resolve), and keeps media local if permissions fail:
 * the date falls back to chat instead of dead-ending.
 */
export function useDateMedia(params: {
  roomId: string;
  selfId: string;
  peerId: string;
  enabled: boolean;
}) {
  const { roomId, selfId, peerId, enabled } = params;

  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [status, setStatus] = useState<DateMediaStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [cameraOn, setCameraOn] = useState(true);
  const [remoteCameraOn, setRemoteCameraOn] = useState(true);
  const [facing, setFacing] = useState<"user" | "environment">("user");

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localRef = useRef<MediaStream | null>(null);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const mutedRef = useRef(false);
  const cameraOnRef = useRef(true);
  const facingRef = useRef<"user" | "environment">("user");
  const flippingRef = useRef(false);
  const selfIdRef = useRef(selfId);
  const peerIdRef = useRef(peerId);
  selfIdRef.current = selfId;
  peerIdRef.current = peerId;

  useEffect(() => {
    if (!enabled || !roomId || !selfId || !peerId) {
      setLocalStream(null);
      setRemoteStream(null);
      setStatus("idle");
      setError(null);
      return;
    }

    let cancelled = false;
    let localReady = false;
    let channelSubscribed = false;
    let peerPresent = false;
    let hasSentOffer = false;
    let makingOffer = false;

    setLocalStream(null);
    setRemoteStream(null);
    setMuted(false);
    mutedRef.current = false;
    setCameraOn(true);
    cameraOnRef.current = true;
    setRemoteCameraOn(true);
    setFacing("user");
    facingRef.current = "user";
    setError(null);
    setStatus("requesting");

    const pc = new RTCPeerConnection({
      iceServers: STUN_ONLY,
      bundlePolicy: "max-bundle",
      iceCandidatePoolSize: 2,
    });
    pcRef.current = pc;
    const remote = new MediaStream();
    const pendingIce: RTCIceCandidateInit[] = [];
    const isCaller = selfId < peerId;

    const channel = supabase.channel(`rizz:date:rtc:${roomId}`, {
      config: {
        presence: { key: selfId },
        broadcast: { self: false, ack: false },
      },
    });
    channelRef.current = channel;

    const failSoftly = (message: string) => {
      if (cancelled) return;
      setError((previous) => previous ?? message);
      setStatus((previous) => (previous === "connected" ? previous : "failed"));
    };

    // Ask for a relay in the background. If it arrives after the offer, STUN
    // still gives most home networks a direct path.
    void (async () => {
      try {
        const { data } = await supabase.auth.getSession();
        const token = data.session?.access_token;
        if (!token || cancelled) return;
        const ice = await getRoomIceConfiguration(token);
        if (cancelled || pc.signalingState === "closed") return;
        if (ice.iceServers?.length) {
          pc.setConfiguration({
            iceServers: ice.iceServers,
            bundlePolicy: "max-bundle",
            iceCandidatePoolSize: 2,
          });
        }
      } catch (iceError) {
        console.debug("Date relay credentials unavailable; using STUN", iceError);
      }
    })();

    const applyPendingIce = async () => {
      const queued = pendingIce.splice(0);
      for (const candidate of queued) {
        try {
          await pc.addIceCandidate(candidate);
        } catch (iceError) {
          console.debug("Queued date ICE candidate failed", iceError);
        }
      }
    };

    const sendSignal = (event: string, payload: Record<string, unknown>) => {
      void Promise.resolve(
        channel.send({ type: "broadcast", event, payload: { from: selfId, to: peerId, ...payload } }),
      ).catch((sendError) => console.debug("Date signal failed", sendError));
    };

    const sendOffer = async () => {
      if (
        cancelled ||
        !isCaller ||
        !localReady ||
        !channelSubscribed ||
        !peerPresent ||
        hasSentOffer ||
        makingOffer ||
        pc.signalingState !== "stable"
      ) {
        return;
      }
      makingOffer = true;
      try {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        sendSignal("rtc-offer", { sdp: pc.localDescription ?? offer });
        hasSentOffer = true;
        if (!cancelled) setStatus("connecting");
      } catch (offerError) {
        console.debug("Date offer failed", offerError);
        failSoftly("Video setup failed. You can keep chatting.");
      } finally {
        makingOffer = false;
      }
    };

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        sendSignal("rtc-ice", { candidate: event.candidate.toJSON() });
      }
    };

    pc.ontrack = (event) => {
      const tracks = event.streams[0]?.getTracks() ?? [event.track];
      for (const track of tracks) {
        if (!remote.getTracks().some((existing) => existing.id === track.id)) {
          remote.addTrack(track);
        }
      }
      if (!cancelled) {
        setRemoteStream(new MediaStream(remote.getTracks()));
        setStatus((previous) => (previous === "connected" ? previous : "connecting"));
      }
    };

    pc.onconnectionstatechange = () => {
      if (cancelled) return;
      if (pc.connectionState === "connected") {
        setError(null);
        setStatus("connected");
        return;
      }
      if (pc.connectionState === "failed") {
        failSoftly("Video couldn't connect. You can keep chatting.");
        return;
      }
      if (pc.connectionState === "disconnected") {
        setStatus((previous) => (previous === "connected" ? "connecting" : previous));
      }
    };

    channel
      .on("broadcast", { event: "rtc-offer" }, async ({ payload }) => {
        const data = (payload ?? {}) as SignalPayload;
        if (cancelled || data.from !== peerId || typeof data.sdp !== "object" || !data.sdp) return;
        try {
          setStatus("connecting");
          await pc.setRemoteDescription(new RTCSessionDescription(data.sdp as RTCSessionDescriptionInit));
          await applyPendingIce();
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          sendSignal("rtc-answer", { sdp: pc.localDescription ?? answer });
        } catch (offerError) {
          console.debug("Date offer handling failed", offerError);
          failSoftly("Video setup failed. You can keep chatting.");
        }
      })
      .on("broadcast", { event: "rtc-answer" }, async ({ payload }) => {
        const data = (payload ?? {}) as SignalPayload;
        if (cancelled || data.from !== peerId || typeof data.sdp !== "object" || !data.sdp) return;
        try {
          if (pc.signalingState === "have-local-offer") {
            await pc.setRemoteDescription(new RTCSessionDescription(data.sdp as RTCSessionDescriptionInit));
            await applyPendingIce();
          }
        } catch (answerError) {
          console.debug("Date answer handling failed", answerError);
          failSoftly("Video setup failed. You can keep chatting.");
        }
      })
      .on("broadcast", { event: "rtc-ice" }, async ({ payload }) => {
        const data = (payload ?? {}) as SignalPayload;
        if (cancelled || data.from !== peerId || !data.candidate) return;
        const candidate = data.candidate as RTCIceCandidateInit;
        if (!pc.remoteDescription) {
          pendingIce.push(candidate);
          return;
        }
        try {
          await pc.addIceCandidate(candidate);
        } catch (iceError) {
          console.debug("Date ICE candidate failed", iceError);
        }
      })
      .on("broadcast", { event: "rtc-cam" }, ({ payload }) => {
        const data = (payload ?? {}) as SignalPayload;
        if (cancelled || data.from !== peerId) return;
        setRemoteCameraOn(data.on !== false);
      })
      .on("broadcast", { event: "rtc-nomedia" }, ({ payload }) => {
        const data = (payload ?? {}) as SignalPayload;
        if (cancelled || data.from !== peerId) return;
        failSoftly("Their camera or mic is unavailable, but chat works.");
      })
      .on("presence", { event: "sync" }, () => {
        if (cancelled) return;
        try {
          const state = channel.presenceState() as Record<string, unknown>;
          peerPresent = Object.keys(state).some((key) => key !== selfId);
        } catch {
          peerPresent = false;
        }
        void sendOffer();
      });

    subscribeSafely(channel, (state) => {
      if (state === "SUBSCRIBED") {
        channelSubscribed = true;
        void channel.track({ id: selfId, at: Date.now() }).catch(() => {});
        void sendOffer();
      } else if (state === "CHANNEL_ERROR" || state === "TIMED_OUT") {
        failSoftly("Video signalling is unavailable. You can keep chatting.");
      }
    });

    void (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error("getUserMedia unavailable");
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
            channelCount: 1,
          },
          video: {
            facingMode: "user",
            width: { ideal: 960 },
            height: { ideal: 540 },
            frameRate: { ideal: 24, max: 30 },
          },
        });
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        localRef.current = stream;
        setLocalStream(stream);
        stream.getTracks().forEach((track) => pc.addTrack(track, stream));
        localReady = true;
        if (!cancelled) setStatus("connecting");
        void sendOffer();
      } catch (mediaError) {
        if (cancelled) return;
        failSoftly(mediaErrorMessage(mediaError));
        sendSignal("rtc-nomedia", {});
      }
    })();

    return () => {
      cancelled = true;
      if (channelRef.current === channel) channelRef.current = null;
      if (pcRef.current === pc) pcRef.current = null;
      localRef.current?.getTracks().forEach((track) => track.stop());
      localRef.current = null;
      remote.getTracks().forEach((track) => track.stop());
      try {
        pc.close();
      } catch {
        /* already closed */
      }
      void supabase.removeChannel(channel);
      setLocalStream(null);
      setRemoteStream(null);
      setStatus("idle");
      setError(null);
      setMuted(false);
      mutedRef.current = false;
      setCameraOn(true);
      cameraOnRef.current = true;
      setRemoteCameraOn(true);
      setFacing("user");
      facingRef.current = "user";
    };
  }, [enabled, roomId, selfId, peerId]);

  const toggleMute = useCallback(() => {
    const stream = localRef.current;
    if (!stream) return;
    const next = !mutedRef.current;
    mutedRef.current = next;
    setMuted(next);
    stream.getAudioTracks().forEach((track) => {
      track.enabled = !next;
    });
  }, []);

  const toggleCamera = useCallback(() => {
    const stream = localRef.current;
    const tracks = stream?.getVideoTracks() ?? [];
    if (!tracks.length) return;
    const next = !cameraOnRef.current;
    cameraOnRef.current = next;
    setCameraOn(next);
    tracks.forEach((track) => {
      track.enabled = next;
    });
    const channel = channelRef.current;
    if (channel) {
      void Promise.resolve(
        channel.send({
          type: "broadcast",
          event: "rtc-cam",
          payload: { from: selfIdRef.current, to: peerIdRef.current, on: next },
        }),
      ).catch(() => {});
    }
  }, []);

  const flipCamera = useCallback(async () => {
    if (flippingRef.current) return;
    const stream = localRef.current;
    const pc = pcRef.current;
    const oldTrack = stream?.getVideoTracks()[0];
    if (!stream || !pc || !oldTrack) return;
    flippingRef.current = true;
    const nextFacing = facingRef.current === "user" ? "environment" : "user";
    try {
      if (!navigator.mediaDevices?.getUserMedia) return;
      const fresh = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: nextFacing,
          width: { ideal: 960 },
          height: { ideal: 540 },
          frameRate: { ideal: 24, max: 30 },
        },
      });
      const newTrack = fresh.getVideoTracks()[0];
      if (!newTrack) return;
      const sender = pc.getSenders().find((item) => item.track === oldTrack);
      if (sender) await sender.replaceTrack(newTrack);
      newTrack.enabled = cameraOnRef.current;
      stream.removeTrack(oldTrack);
      oldTrack.stop();
      stream.addTrack(newTrack);
      facingRef.current = nextFacing;
      setFacing(nextFacing);
      setLocalStream(new MediaStream(stream.getTracks()));
    } catch (error) {
      console.debug("Could not flip the date camera", error);
    } finally {
      flippingRef.current = false;
    }
  }, []);

  return {
    localStream,
    remoteStream,
    status,
    error,
    muted,
    cameraOn,
    remoteCameraOn,
    facing,
    toggleMute,
    toggleCamera,
    flipCamera,
  };
}
