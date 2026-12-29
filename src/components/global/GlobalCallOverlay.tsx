/**
 * GlobalCallOverlay — renders a full-screen call UI as a Modal
 * on top of whatever screen is active. Uses WebRTC via react-native-webrtc.
 * Handles both outgoing (isOutgoing=true) and incoming (isOutgoing=false) calls.
 *
 * Audio:
 *   - Outgoing ringback: gentle repeating beep via Vibration + audio URL
 *   - Incoming ringtone: repeating vibration pattern
 */
import React, {
  useEffect,
  useRef,
  useState,
  useCallback,
} from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  SafeAreaView,
  Alert,
  Animated,
  Easing,
  Vibration,
  Platform,
  PermissionsAndroid,
  Dimensions,
} from 'react-native';
import {
  RTCPeerConnection,
  RTCView,
  mediaDevices,
  RTCSessionDescription,
  RTCIceCandidate,
  MediaStream,
} from 'react-native-webrtc';
import Video from 'react-native-video';
import InCallManager from 'react-native-incall-manager';
import Icon from 'react-native-vector-icons/Feather';
import { useCallStore } from '../../store/callStore';
import { useChatStore } from '../../store/chatStore';
import { useAuthStore } from '../../store/authStore';
import { useActingUserId } from '../../hooks/useAccount';
import { Fonts, Colors } from '../../theme';
import { markScheduledCallConnected } from '../../api/scheduledCallsApi';

const { width: W, height: H } = Dimensions.get('window');

// ── ICE/STUN/TURN Configuration ────────────────────────────────────────────
const RTC_CONFIG = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    {
      urls: 'turn:openrelay.metered.ca:80',
      username: 'openrelayproject',
      credential: 'openrelayproject',
    },
    {
      urls: 'turn:openrelay.metered.ca:443',
      username: 'openrelayproject',
      credential: 'openrelayproject',
    },
    {
      urls: 'turn:openrelay.metered.ca:443?transport=tcp',
      username: 'openrelayproject',
      credential: 'openrelayproject',
    },
  ],
};

/** An unanswered call stops ringing after this long (same as the website). */
const RING_TIMEOUT_MS = 45_000;

// Audio URLs (MP3 streamed over internet — gracefully silent if offline)
const RINGTONE_URL =
  'https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3'; // incoming
const RINGBACK_URL =
  'https://assets.mixkit.co/active_storage/sfx/1233/1233-preview.mp3'; // outgoing ringback

// ── Pulse animation hook ────────────────────────────────────────────────────
function useRingPulse(active: boolean) {
  const scale = useRef(new Animated.Value(1)).current;
  const opacity = useRef(new Animated.Value(0.6)).current;

  useEffect(() => {
    if (!active) {
      scale.setValue(1);
      opacity.setValue(0.6);
      return;
    }
    const loop = Animated.loop(
      Animated.parallel([
        Animated.sequence([
          Animated.timing(scale, { toValue: 1.35, duration: 800, easing: Easing.linear, useNativeDriver: true }),
          Animated.timing(scale, { toValue: 1, duration: 800, easing: Easing.linear, useNativeDriver: true }),
        ]),
        Animated.sequence([
          Animated.timing(opacity, { toValue: 0.1, duration: 800, useNativeDriver: true }),
          Animated.timing(opacity, { toValue: 0.6, duration: 800, useNativeDriver: true }),
        ]),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [active]);

  return { scale, opacity };
}

// ── Main overlay component ──────────────────────────────────────────────────
export default function GlobalCallOverlay() {
  const activeCall = useCallStore(s => s.activeCall);
  const endCallStore = useCallStore(s => s.endCall);
  const socket = useChatStore(s => s.socket);
  const { user } = useAuthStore();
  // Agency mode: calls are the agency's (website VideoCallModal localUserId).
  const me = useActingUserId();

  const [callState, setCallState] = useState<'calling' | 'incoming' | 'connected' | 'ended'>('calling');
  const [localStream, setLocalStream] = useState<any>(null);
  const [remoteStream, setRemoteStream] = useState<any>(null);
  // The peer's camera, in a stream of its own: their video slot is created
  // without a stream, so its track never joins their audio stream.
  const [remoteVideoStream, setRemoteVideoStream] = useState<any>(null);
  const [micMuted, setMicMuted] = useState(false);
  // Calls are audio-first: the camera starts OFF and is opt-in mid-call.
  const [camOff, setCamOff] = useState(true);
  const [remoteCamOn, setRemoteCamOn] = useState(false);
  const [peerSharing, setPeerSharing] = useState(false);
  const [speakerOn, setSpeakerOn] = useState(false);
  // Bumped whenever a remote video track arrives, to force RTCView to remount
  // (mutating an existing stream does not refresh the native view).
  const [remoteTrackVersion, setRemoteTrackVersion] = useState(0);
  const [camError, setCamError] = useState<string | null>(null);
  // The camera's OWN getUserMedia stream — what the local preview renders.
  const [localCamStream, setLocalCamStream] = useState<any>(null);
  const [camBusy, setCamBusy] = useState(false);
  const [callDuration, setCallDuration] = useState(0);

  const pcRef = useRef<any>(null);
  const localStreamRef = useRef<any>(null);
  const videoTransceiverRef = useRef<any>(null);
  const camStreamRef = useRef<any>(null);
  const remoteStreamRef = useRef<any>(null); // persists across renders
  const iceCandidatesBuffer = useRef<any[]>([]);
  const callTimerRef = useRef<any>(null);
  const didEndRef = useRef(false); // guard against double-close
  const audioSessionRef = useRef(false); // InCallManager started for this call

  const [isLandscape, setIsLandscape] = useState(
    Dimensions.get('window').width > Dimensions.get('window').height
  );

  // Monitor orientation changes
  useEffect(() => {
    const sub = Dimensions.addEventListener('change', ({ window }) => {
      setIsLandscape(window.width > window.height);
    });
    return () => sub.remove();
  }, []);

  // Read inside long-lived socket listeners.
  const callStateRef = useRef(callState);
  callStateRef.current = callState;

  const isRinging = callState === 'calling' || callState === 'incoming';
  const { scale, opacity } = useRingPulse(isRinging);

  // ── Reset all state when a new call begins ──────────────────────────────
  useEffect(() => {
    if (!activeCall) return;
    // Simultaneous calls: this call replaced our own outgoing one (useSocket).
    // Drop that attempt's peer connection quietly, without ending the new call.
    if (pcRef.current) {
      const old = pcRef.current;
      pcRef.current = null;
      old.onconnectionstatechange = null;
      old.onicecandidate = null;
      try { old.close(); } catch (_) {}
    }
    localStreamRef.current?.getTracks?.().forEach((t: any) => t.stop());
    localStreamRef.current = null;
    // Reset everything for the new call
    didEndRef.current = false;
    remoteStreamRef.current = null;
    setCallState(activeCall.isOutgoing ? 'calling' : 'incoming');
    setLocalStream(null);
    setRemoteStream(null);
    setRemoteVideoStream(null);
    setMicMuted(false);
    // Audio-first: the camera is off until the user turns it on.
    setCamOff(true);
    setPeerSharing(false);
    setSpeakerOn(false);
    setCallDuration(0);
  }, [activeCall?.chatId, activeCall?.isOutgoing]);

  // ── Vibration on incoming call ───────────────────────────────────────────
  useEffect(() => {
    if (!activeCall) return;
    if (callState === 'incoming') {
      Vibration.vibrate([500, 1000, 500, 1000], true);
      return () => Vibration.cancel();
    }
    Vibration.cancel();
  }, [callState, activeCall]);

  // ── Call timer when connected ────────────────────────────────────────────
  useEffect(() => {
    if (callState === 'connected') {
      useCallStore.getState().markConnected();
      Vibration.cancel();
      callTimerRef.current = setInterval(() => setCallDuration(d => d + 1), 1000);
      startAudioSession();
      // A scheduled call counts as held once a call in its chat connects.
      if (activeCall?.chatId) markScheduledCallConnected(activeCall.chatId).catch(() => {});
    }
    return () => { if (callTimerRef.current) clearInterval(callTimerRef.current); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [callState]);

  const formatDuration = (s: number) =>
    `${Math.floor(s / 60).toString().padStart(2, '0')}:${(s % 60).toString().padStart(2, '0')}`;

  // ── Cleanup media & peer connection ─────────────────────────────────────
  const cleanup = useCallback(() => {
    Vibration.cancel();
    if (callTimerRef.current) clearInterval(callTimerRef.current);
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t: any) => t.stop());
      localStreamRef.current = null;
    }
    setLocalStream(null);
    setRemoteStream(null);
    setRemoteVideoStream(null);
    if (pcRef.current) {
      pcRef.current.close();
      pcRef.current = null;
    }
    videoTransceiverRef.current = null;
    iceCandidatesBuffer.current = [];
    if (audioSessionRef.current) {
      audioSessionRef.current = false;
      try {
        InCallManager.stop();
      } catch (_) { /* never started */ }
    }
    camStreamRef.current?.getTracks?.().forEach((t: any) => {
      try { t.stop(); } catch (_) {}
    });
    camStreamRef.current = null;
    setLocalCamStream(null);
    // Next call starts audio-only again.
    setCamOff(true);
    setRemoteCamOn(false);
    setPeerSharing(false);
    setSpeakerOn(false);
    setRemoteTrackVersion(0);
    setCamError(null);
    setCamBusy(false);
  }, []);

  const closeOverlay = useCallback(() => {
    if (didEndRef.current) return;
    didEndRef.current = true;
    cleanup();
    endCallStore();
  }, [cleanup, endCallStore]);

  // ── Permissions (Android) ────────────────────────────────────────────────
  // Calls are audio-first, so only the microphone is required to start one.
  // Camera permission is requested lazily, the first time the user turns their
  // camera on — denying it must never block an audio call.
  const requestPermissions = async () => {
    if (Platform.OS !== 'android') return true;
    try {
      const res = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
      );
      return res === PermissionsAndroid.RESULTS.GRANTED;
    } catch {
      return false;
    }
  };

  const requestCameraPermission = async () => {
    if (Platform.OS !== 'android') return true;
    try {
      const res = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.CAMERA,
      );
      return res === PermissionsAndroid.RESULTS.GRANTED;
    } catch {
      return false;
    }
  };

  // Call audio mode (earpiece, proximity) BEFORE the microphone opens: on many
  // Android phones the built-in echo canceller only engages when the mic is
  // opened in call mode. Opening it first is what let each side hear itself.
  const startAudioSession = () => {
    if (audioSessionRef.current) return;
    try {
      InCallManager.start({ media: 'audio' });
      InCallManager.setForceSpeakerphoneOn(false);
      audioSessionRef.current = true;
    } catch (e) {
      console.warn('[Call] InCallManager.start failed:', e);
    }
  };

  // ── Get local media stream ────────────────────────────────────────────────
  const getLocalStream = async () => {
    const ok = await requestPermissions();
    if (!ok) {
      Alert.alert('Microphone Required', 'Please allow microphone access to make and answer calls.');
      throw new Error('permissions-denied');
    }
    // ── AUDIO ONLY ──
    // Calls start as audio, exactly like the website's VideoCallModal. The
    // camera is never requested up front, so no camera permission prompt and
    // no camera light until the user explicitly turns video on mid-call.
    startAudioSession();
    const stream = await mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
      video: false,
    } as any);
    localStreamRef.current = stream;
    setLocalStream(stream);
    return stream;
  };

  // ── Create RTCPeerConnection ──────────────────────────────────────────────
  // The caller reserves the video slot. The callee must NOT: a transceiver added
  // before the offer is applied is never matched to the offer's video line, so
  // a camera put on it sends nothing. The callee uses the offer's slot instead.
  const createPC = (stream: any, reserveVideo = true) => {
    const pc = new RTCPeerConnection(RTC_CONFIG) as any;
    pcRef.current = pc;

    // Add local tracks to the peer connection
    const tracks = stream.getTracks ? stream.getTracks() : [];
    if (tracks.length > 0 && typeof pc.addTrack === 'function') {
      tracks.forEach((t: any) => {
        try { pc.addTrack(t, stream); } catch (_) {}
      });
      console.log('[RTC] Added', tracks.length, 'tracks via addTrack');
    } else if (typeof pc.addStream === 'function') {
      try { pc.addStream(stream); } catch (_) {}
      console.log('[RTC] Added stream via addStream');
    }

    // Reserve a video slot up front even though no camera is attached yet.
    // Because the m-line already exists, turning the camera on later is a plain
    // replaceTrack() — no re-offer, no interruption to the audio. Same trick the
    // website uses.
    try {
      if (reserveVideo && typeof pc.addTransceiver === 'function') {
        videoTransceiverRef.current = pc.addTransceiver('video', {
          direction: 'sendrecv',
        });
      }
    } catch (e) {
      console.warn('[RTC] Could not pre-create video transceiver:', e);
    }

    // Bind the remote stream. This must NOT latch on the first stream: the call
    // starts audio-only, so the peer's VIDEO track arrives later (when they turn
    // their camera on). Latching meant their camera never appeared.
    const handleRemoteStream = (remoteSt: any) => {
      if (!remoteSt) return;
      const changed = remoteStreamRef.current?.id !== remoteSt.id;
      remoteStreamRef.current = remoteSt;
      if (changed) {
        console.log('[RTC] Remote stream bound:', remoteSt?.id);
        setRemoteStream(remoteSt);
      }
      setCallState('connected');
    };

    // react-native-webrtc fires onaddstream reliably
    pc.onaddstream = (e: any) => {
      if (e?.stream) handleRemoteStream(e.stream);
    };

    // ontrack fires on newer versions — use e.streams[0] if available.
    // The reserved video slot fires this at setup, before anyone has a camera
    // on, so a track arriving here doesn't mean video. Only the peer's
    // call:camera signal shows their video (same as the website).
    pc.ontrack = (e: any) => {
      if (e?.streams?.[0]) handleRemoteStream(e.streams[0]);
      if (e?.track?.kind === 'video') {
        // Render the peer's video track on its own. It arrives without a stream
        // (their reserved slot has none), so it is never part of the stream
        // above — rendering that one showed a blank screen.
        try {
          setRemoteVideoStream(new MediaStream([e.track]));
        } catch (err) {
          console.warn('[RTC] Could not wrap the remote video track:', err);
        }
        setRemoteTrackVersion(v => v + 1);
      }
    };

    pc.onicecandidate = (e: any) => {
      if (e.candidate && socket && activeCall) {
        socket.emit('call:ice', {
          toUserId: activeCall.otherUserId,
          candidate: e.candidate.toJSON(),
        });
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        closeOverlay();
      }
    };

    return pc;
  };

  // A stale or malformed candidate must not fail the whole call.
  const flushIceCandidates = async (pc: any) => {
    const buffered = iceCandidatesBuffer.current;
    iceCandidatesBuffer.current = [];
    for (const c of buffered) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(c));
      } catch (e) {
        console.warn('[Call] addIceCandidate failed:', e);
      }
    }
  };

  // ── Initiate outgoing call ────────────────────────────────────────────────
  const initCall = async () => {
    if (!activeCall || !socket) return;
    try {
      const stream = await getLocalStream();
      const pc = createPC(stream);
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      socket.emit('call:offer', {
        toUserId: activeCall.otherUserId,
        fromUserId: me,
        fromName: user!.name,
        chatId: activeCall.chatId,
        callType: 'audio',
        offer,
      });
    } catch (err: any) {
      if (err?.message !== 'permissions-denied') {
        Alert.alert('Call Failed', 'Could not start call. Please try again.');
      }
      closeOverlay();
    }
  };

  // ── Accept incoming call ──────────────────────────────────────────────────
  const handleAccept = async () => {
    if (!activeCall || !socket) return;
    try {
      Vibration.cancel();
      setCallState('calling');
      const stream = await getLocalStream();
      const pc = createPC(stream, false);
      await pc.setRemoteDescription(new RTCSessionDescription(activeCall.offer));
      // Send on the offer's own video slot, so turning the camera on later is
      // a replaceTrack() the caller actually receives.
      try {
        const videoSlot = pc
          .getTransceivers?.()
          .find((t: any) => t?.receiver?.track?.kind === 'video');
        if (videoSlot) {
          videoSlot.direction = 'sendrecv';
          videoTransceiverRef.current = videoSlot;
        }
      } catch (e) {
        console.warn('[RTC] Could not use the offer video slot:', e);
      }
      await flushIceCandidates(pc);
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      socket.emit('call:answer', { toUserId: activeCall.otherUserId, answer });
      // connected state will be set when ontrack fires
    } catch (err: any) {
      // Stop the caller's ringing now; otherwise it rings on for 45 s and then
      // leaves this user a missed call they never missed.
      socket.emit('call:reject', { toUserId: activeCall.otherUserId, reason: 'unavailable' });
      // A denied microphone has already been explained by getLocalStream.
      if (err?.message !== 'permissions-denied') {
        Alert.alert('Call Failed', 'Could not accept call. Please try again.');
      }
      closeOverlay();
    }
  };

  const toggleSpeaker = () => {
    const next = !speakerOn;
    try {
      InCallManager.setForceSpeakerphoneOn(next);
      setSpeakerOn(next);
    } catch (e) {
      console.warn('[Call] Speaker toggle failed:', e);
    }
  };

  const handleHangup = useCallback(() => {
    if (socket && activeCall) socket.emit('call:end', { toUserId: activeCall.otherUserId });
    closeOverlay();
  }, [socket, activeCall, closeOverlay]);

  const handleReject = useCallback(() => {
    if (socket && activeCall) socket.emit('call:reject', { toUserId: activeCall.otherUserId, reason: 'declined' });
    closeOverlay();
  }, [socket, activeCall, closeOverlay]);

  // Android back: declines a ringing call; during a call it asks first, as an
  // accidental back press must not hang up.
  const handleBackPress = useCallback(() => {
    if (callStateRef.current === 'incoming') {
      handleReject();
      return;
    }
    Alert.alert('End call?', 'The call will end for both of you.', [
      { text: 'Stay', style: 'cancel' },
      { text: 'End call', style: 'destructive', onPress: handleHangup },
    ]);
  }, [handleReject, handleHangup]);

  // ── ICE candidates ────────────────────────────────────────────────────────
  // Always listening: candidates can arrive right behind the offer, before the
  // peer connection exists (or before this user accepts). They wait in the buffer.
  useEffect(() => {
    if (!socket) return;
    const onIce = async ({ candidate }: any) => {
      if (!candidate || !candidate.candidate) return; // skip empty candidate
      try {
        if (pcRef.current?.remoteDescription) {
          await pcRef.current.addIceCandidate(new RTCIceCandidate(candidate));
        } else {
          iceCandidatesBuffer.current.push(candidate);
        }
      } catch (e) {
        console.warn('[Call] addIceCandidate failed:', e);
      }
    };
    socket.on('call:ice', onIce);
    return () => {
      socket.off('call:ice', onIce);
    };
  }, [socket]);

  // ── Ring timeout ──────────────────────────────────────────────────────────
  // The server stops the callee's ringing and leaves them a missed-call notification.
  useEffect(() => {
    if (callState !== 'calling' || !activeCall?.isOutgoing) return;
    const timer = setTimeout(() => {
      socket?.emit('call:missed', {
        toUserId: activeCall.otherUserId,
        chatId: activeCall.chatId,
        fromName: user?.name,
      });
      Alert.alert('No Answer', `${activeCall.otherUserName} didn't answer. They'll see a missed call.`);
      closeOverlay();
    }, RING_TIMEOUT_MS);
    return () => clearTimeout(timer);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [callState, activeCall?.isOutgoing, activeCall?.chatId]);

  // ── Socket listener setup ─────────────────────────────────────────────────
  useEffect(() => {
    if (!activeCall || !socket) return;

    if (activeCall.isOutgoing) initCall();

    const onAnswered = async ({ answer }: any) => {
      try {
        if (pcRef.current) {
          await pcRef.current.setRemoteDescription(new RTCSessionDescription(answer));

          await flushIceCandidates(pcRef.current);
          setCallState('connected');
        }
      } catch (e) {
        console.warn('[Call] setRemoteDescription failed:', e);
      }
    };

    const onRejected = ({ reason }: { reason?: string } = {}) => {
      const name = activeCall.otherUserName;
      if (reason === 'offline') {
        Alert.alert('Offline', `${name} is offline right now. They'll see a missed call.`);
      } else if (reason === 'unavailable') {
        Alert.alert('Unavailable', `${name} is unavailable.`);
      } else {
        Alert.alert('Call Declined', `${name} declined the call.`);
      }
      closeOverlay();
    };

    // Answered on another device or by a teammate: stop ringing here.
    const onTaken = ({ fromUserId }: { fromUserId?: string } = {}) => {
      if (callStateRef.current !== 'incoming') return;
      if (!fromUserId || fromUserId === activeCall.otherUserId) closeOverlay();
    };

    const onPeerScreen = ({ isSharing }: { isSharing?: boolean }) => setPeerSharing(!!isSharing);

    const onEnded = () => closeOverlay();

    // Peer turned their camera on/off mid-call (website emits the same event).
    const onPeerCamera = ({ cameraOn }: any) => setRemoteCamOn(!!cameraOn);

    socket.on('call:answered', onAnswered);
    socket.on('call:rejected', onRejected);
    socket.on('call:taken', onTaken);
    socket.on('call:screen_share', onPeerScreen);
    socket.on('call:ended', onEnded);
    socket.on('call:camera', onPeerCamera);

    return () => {
      socket.off('call:answered', onAnswered);
      socket.off('call:rejected', onRejected);
      socket.off('call:taken', onTaken);
      socket.off('call:screen_share', onPeerScreen);
      socket.off('call:ended', onEnded);
      socket.off('call:camera', onPeerCamera);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCall?.chatId]);

  // ── Toggle controls ───────────────────────────────────────────────────────
  const toggleMic = () => {
    if (localStream) {
      localStream.getAudioTracks().forEach((t: any) => { t.enabled = micMuted; });
      setMicMuted(v => !v);
    }
  };
  // ── Camera toggle (mirrors the website's VideoCallModal) ──────────────────
  // Audio-only call by default; the camera track is acquired on demand and
  // swapped into the pre-created video transceiver, so no renegotiation and no
  // break in the audio.
  /**
   * Fallback path: if the video transceiver could not be pre-created, adding a
   * camera track mid-call changes the SDP and needs a fresh offer. The peer
   * answers over the existing call:answer channel.
   */
  const renegotiate = async (reason: string) => {
    const pc = pcRef.current;
    if (!pc || !socket || !activeCall) return;
    try {
      console.log('[RTC] Renegotiating:', reason);
      const offer = await pc.createOffer({});
      await pc.setLocalDescription(offer);
      socket.emit('call:offer', {
        toUserId: activeCall.otherUserId,
        fromUserId: me,
        fromName: user?.name,
        chatId: activeCall.chatId,
        offer,
        renegotiation: true,
      });
    } catch (err) {
      console.warn('[RTC] Renegotiation failed:', err);
    }
  };

  const toggleCam = async () => {
    const pc = pcRef.current;
    if (!pc || camBusy) return;
    setCamBusy(true);
    setCamError(null);

    try {
      const sender =
        videoTransceiverRef.current?.sender ??
        pc.getSenders?.().find((s: any) => s.track?.kind === 'video') ??
        pc.getSenders?.().find((s: any) => !s.track);

      if (camOff) {
        // ── Turn camera ON ──
        const granted = await requestCameraPermission();
        if (!granted) {
          setCamError('Camera permission denied');
          setTimeout(() => setCamError(null), 4000);
          return;
        }
        const camStream = await mediaDevices.getUserMedia({
          video: {facingMode: 'user'},
          audio: false,
        } as any);
        const camTrack = camStream.getVideoTracks()[0];
        if (!camTrack) throw new Error('No camera track available');

        // IMPORTANT (react-native-webrtc): RTCView resolves streamURL to a
        // NATIVE stream. The camera track belongs to `camStream`'s native
        // stream, so adding it to the audio-only localStream (a different
        // native stream) does NOT make it render — that is what produced the
        // black preview. Render the camera's own stream instead, and keep a
        // ref so we can stop it later.
        camStreamRef.current = camStream;
        setLocalCamStream(camStream);

        if (sender?.replaceTrack) {
          await sender.replaceTrack(camTrack);
        } else if (typeof pc.addTrack === 'function') {
          // No pre-created transceiver: adding a track needs renegotiation.
          pc.addTrack(camTrack, camStream);
          await renegotiate('camera-on');
        }
        try {
          if (videoTransceiverRef.current) {
            videoTransceiverRef.current.direction = 'sendrecv';
          }
        } catch (_) { /* not fatal */ }

        setCamOff(false);
        // Video calls are held away from the ear: switch to the speaker.
        if (!speakerOn) {
          try {
            InCallManager.setForceSpeakerphoneOn(true);
            setSpeakerOn(true);
          } catch (_) { /* keep the earpiece */ }
        }
        socket?.emit('call:camera', {
          toUserId: activeCall?.otherUserId,
          cameraOn: true,
        });
      } else {
        // ── Turn camera OFF ──
        if (sender?.replaceTrack) {
          await sender.replaceTrack(null);
        }
        // Stop the camera's own stream (releases the hardware / turns the LED off).
        camStreamRef.current?.getTracks?.().forEach((t: any) => {
          try { t.stop(); } catch (_) {}
        });
        camStreamRef.current = null;
        setLocalCamStream(null);

        setCamOff(true);
        socket?.emit('call:camera', {
          toUserId: activeCall?.otherUserId,
          cameraOn: false,
        });
      }
    } catch (err: any) {
      console.error('[RTC] Camera toggle failed:', err);
      setCamError(
        err?.name === 'NotAllowedError'
          ? 'Camera permission denied'
          : 'Could not start the camera',
      );
      setTimeout(() => setCamError(null), 4000);
    } finally {
      setCamBusy(false);
    }
  };

  // ── Initials ──────────────────────────────────────────────────────────────
  const initials = (activeCall?.otherUserName || '?')
    .split(' ')
    .slice(0, 2)
    .map((w: string) => w[0] || '')
    .join('')
    .toUpperCase();

  // Don't render anything if no active call
  if (!activeCall) return null;

  // A shared screen plays on the same video surface as the camera.
  const showRemoteVideo = remoteCamOn || peerSharing;
  // The peer's video: its own stream, else (older peers) their main stream.
  const remoteView = remoteVideoStream || remoteStream;
  const isVideoCall = !camOff || showRemoteVideo;

  return (
    <Modal
      visible={!!activeCall}
      animationType="slide"
      presentationStyle="fullScreen"
      statusBarTranslucent
      onRequestClose={handleBackPress}
    >
      <SafeAreaView style={styles.container}>
        {/* ── Audio: ring / ringback ── */}

        {isRinging && (() => {
          const VideoAudio = Video as any;
          return (
            <VideoAudio
              source={{ uri: activeCall.isOutgoing ? RINGBACK_URL : RINGTONE_URL }}
              audioOnly
              repeat
              playInBackground
              ignoreSilentSwitch="ignore"
              style={styles.hiddenAudio}
              onError={() => {/* silent */}}
            />
          );
        })()}


        {/* ── Remote and Local Video Layout (Connected State) ── */}
        {callState === 'connected' && (
          isLandscape ? (
            /* Landscape mode: Side-by-Side Zoom-style */
            <View style={styles.landscapeVideoContainer}>
              <View style={styles.landscapeVideoPane}>
                {remoteView && showRemoteVideo ? (
                  <RTCView
                    key={`remote-${remoteView.id}-${remoteTrackVersion}`}
                    streamURL={remoteView.toURL()}
                    style={styles.fill}
                    objectFit="cover"
                    mirror={false}
                  />
                ) : (
                  <View style={[styles.avatarBackground, { position: 'relative' }]}>
                    <View style={styles.avatarCircleSmall}>
                      <Text style={styles.avatarTextSmall}>{initials}</Text>
                    </View>
                  </View>
                )}
                <View style={styles.videoPaneLabel}>
                  <Text style={styles.videoPaneLabelText}>{activeCall.otherUserName}</Text>
                </View>
              </View>

              <View style={styles.landscapeVideoPane}>
                {localCamStream && !camOff ? (
                  <RTCView
                    key={`local-${localCamStream.id}`}
                    streamURL={localCamStream.toURL()}
                    style={styles.fill}
                    objectFit="cover"
                    mirror
                  />
                ) : (
                  <View style={[styles.avatarBackground, { position: 'relative' }]}>
                    <View style={styles.avatarCircleSmall}>
                      <Text style={styles.avatarTextSmall}>You</Text>
                    </View>
                  </View>
                )}
                <View style={styles.videoPaneLabel}>
                  <Text style={styles.videoPaneLabelText}>You</Text>
                </View>
              </View>
            </View>
          ) : (
            /* Portrait mode: Background Remote + PiP Local */
            <>
              {/* Audio-first: only show the peer's video once they turn their
                  camera on, otherwise their avatar (their stream is audio-only). */}
              {remoteView && showRemoteVideo ? (
                <RTCView
                  key={`remote-bg-${remoteView.id}-${remoteTrackVersion}`}
                  streamURL={remoteView.toURL()}
                  style={styles.remoteVideo}
                  objectFit="cover"
                  mirror={false}
                />
              ) : (
                <View style={styles.avatarBackground}>
                  <View style={styles.avatarCircle}>
                    <Text style={styles.avatarText}>{initials}</Text>
                  </View>
                </View>
              )}

              {localCamStream && !camOff && (
                <RTCView
                  key={`local-pip-${localCamStream.id}`}
                  streamURL={localCamStream.toURL()}
                  style={styles.localVideo}
                  objectFit="cover"
                  mirror
                  zOrder={1}
                />
              )}
            </>
          )
        )}

        {/* ── Ringing / Calling Background state ── */}
        {callState !== 'connected' && (
          <View style={styles.avatarBackground}>
            <Animated.View
              style={[
                styles.avatarRing,
                { transform: [{ scale }], opacity },
              ]}
            />
            <View style={styles.avatarCircle}>
              <Text style={styles.avatarText}>{initials}</Text>
            </View>
          </View>
        )}

        {/* ── Call info overlay ── */}
        <View style={styles.infoOverlay}>
          <Text style={styles.callerName}>{activeCall.otherUserName}</Text>
          <Text style={styles.callStatus}>
            {callState === 'calling' && (activeCall.isOutgoing ? 'Ringing…' : 'Connecting…')}
            {callState === 'incoming' && 'Incoming Audio Call'}
            {callState === 'connected' && formatDuration(callDuration)}
          </Text>
          {callState === 'connected' && (
            <View style={styles.tagRow}>
              <View style={styles.tag}>
                <Text style={styles.tagText}>{isVideoCall ? 'Video' : 'Audio'}</Text>
              </View>
              {!showRemoteVideo && (
                <Text style={styles.cameraOffText}>Camera off · audio call</Text>
              )}
            </View>
          )}
          {callState === 'connected' && peerSharing && (
            <View style={styles.sharingTag}>
              <Icon name="monitor" size={13} color="#fff" />
              <Text style={styles.sharingTagText}>{activeCall.otherUserName} is sharing screen</Text>
            </View>
          )}
          {callState === 'incoming' && (
            <Text style={styles.audioHint}>
              Answering starts audio only — you can turn your camera on later.
            </Text>
          )}
          {!!camError && <Text style={styles.camError}>{camError}</Text>}
        </View>

        {/* ── Controls ── */}
        {callState === 'incoming' ? (
          /* Incoming: Accept / Reject */
          <View style={styles.incomingControls}>
            <View style={styles.incomingControlCol}>
              <TouchableOpacity style={[styles.ctrlBtn, styles.rejectBtn]} onPress={handleReject}>
                <Icon name="phone-off" size={28} color="#fff" />
              </TouchableOpacity>
              <Text style={styles.ctrlLabel}>Decline</Text>
            </View>
            <View style={styles.incomingControlCol}>
              <TouchableOpacity style={[styles.ctrlBtn, styles.acceptBtn]} onPress={handleAccept}>
                {/* Calls are audio-first — a camera icon here was misleading. */}
                <Icon name="phone" size={28} color="#fff" />
              </TouchableOpacity>
              <Text style={styles.ctrlLabel}>Accept</Text>
            </View>
          </View>
        ) : (
          /* Outgoing / Connected: Mute / Cam / Hangup */
          <View style={styles.callControls}>
            {callState === 'connected' && (
              <>
                <View style={styles.ctrlCol}>
                  <TouchableOpacity
                    style={[styles.ctrlBtn, micMuted && styles.ctrlBtnActive]}
                    onPress={toggleMic}
                  >
                    <Icon name={micMuted ? 'mic-off' : 'mic'} size={22} color="#fff" />
                  </TouchableOpacity>
                  <Text style={styles.ctrlLabel}>{micMuted ? 'Unmute' : 'Mute'}</Text>
                </View>
                <View style={styles.ctrlCol}>
                  <TouchableOpacity
                    style={[styles.ctrlBtn, speakerOn && styles.ctrlBtnOn]}
                    onPress={toggleSpeaker}
                  >
                    <Icon name={speakerOn ? 'volume-2' : 'volume-1'} size={22} color={speakerOn ? Colors.text : '#fff'} />
                  </TouchableOpacity>
                  <Text style={styles.ctrlLabel}>Speaker</Text>
                </View>
                <View style={styles.ctrlCol}>
                  <TouchableOpacity
                    style={[styles.ctrlBtn, camOff && styles.ctrlBtnActive]}
                    onPress={toggleCam}
                    disabled={camBusy}
                  >
                    <Icon name={camOff ? 'video-off' : 'video'} size={22} color="#fff" />
                  </TouchableOpacity>
                  <Text style={styles.ctrlLabel}>
                    {camBusy ? '…' : camOff ? 'Camera On' : 'Camera Off'}
                  </Text>
                </View>
              </>
            )}
            <View style={styles.ctrlCol}>
              <TouchableOpacity style={[styles.ctrlBtn, styles.rejectBtn]} onPress={handleHangup}>
                <Icon name="phone-off" size={26} color="#fff" />
              </TouchableOpacity>
              <Text style={styles.ctrlLabel}>
                {callState === 'calling' ? 'Cancel' : 'End'}
              </Text>
            </View>
          </View>
        )}
      </SafeAreaView>
    </Modal>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0D1B2A',
  },
  tagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 6,
  },
  tag: {
    backgroundColor: 'rgba(0,0,0,0.5)',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  tagText: {
    fontFamily: Fonts.family,
    fontSize: 11,
    color: 'rgba(255,255,255,0.8)',
  },
  cameraOffText: {
    fontFamily: Fonts.family,
    fontSize: 11,
    color: 'rgba(255,255,255,0.55)',
  },
  sharingTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 14,
    backgroundColor: 'rgba(27,54,93,0.85)',
  },
  sharingTagText: {
    fontFamily: Fonts.family,
    fontSize: 12,
    color: '#fff',
  },
  audioHint: {
    fontFamily: Fonts.family,
    fontSize: 12,
    color: 'rgba(255,255,255,0.6)',
    textAlign: 'center',
    marginTop: 8,
    paddingHorizontal: 32,
  },
  ctrlBtnOn: {
    backgroundColor: '#fff',
  },
  hiddenAudio: {
    width: 0,
    height: 0,
    position: 'absolute',
  },
  fill: {
    flex: 1,
    width: '100%',
    height: '100%',
  },
  landscapeVideoContainer: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: '#070F18',
    padding: 8,
    gap: 8,
  },
  landscapeVideoPane: {
    flex: 1,
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.15)',
    backgroundColor: '#0D1B2A',
  },
  avatarCircleSmall: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#1B365D',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarTextSmall: {
    fontFamily: Fonts.family,
    fontSize: 20,
    fontWeight: '700',
    color: '#fff',
  },
  videoPaneLabel: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    backgroundColor: 'rgba(0,0,0,0.5)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
  },
  videoPaneLabelText: {
    color: '#fff',
    fontFamily: Fonts.family,
    fontSize: 12,
    fontWeight: '500',
  },
  remoteVideo: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  avatarBackground: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#0D1B2A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarRing: {
    position: 'absolute',
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: 'rgba(30, 100, 200, 0.35)',
  },
  avatarCircle: {
    width: 110,
    height: 110,
    borderRadius: 55,
    backgroundColor: '#1B365D',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: 'rgba(255,255,255,0.15)',
  },
  avatarText: {
    fontFamily: Fonts.family,
    fontSize: 40,
    fontWeight: '700',
    color: '#fff',
    letterSpacing: 2,
  },
  localVideo: {
    position: 'absolute',
    top: 60,
    right: 16,
    width: 100,
    height: 140,
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  infoOverlay: {
    position: 'absolute',
    top: 90,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  callerName: {
    fontFamily: Fonts.family,
    fontSize: 26,
    fontWeight: '700',
    color: '#fff',
    marginBottom: 6,
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  camError: {
    marginTop: 6,
    color: '#FCA5A5',
    fontFamily: Fonts.family,
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
  },
  callStatus: {
    fontFamily: Fonts.family,
    fontSize: 15,
    color: 'rgba(255,255,255,0.75)',
  },
  // Incoming controls
  incomingControls: {
    position: 'absolute',
    bottom: 80,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingHorizontal: 40,
  },
  incomingControlCol: {
    alignItems: 'center',
    gap: 8,
  },
  // Connected / calling controls
  callControls: {
    position: 'absolute',
    bottom: 80,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 28,
    paddingHorizontal: 24,
  },
  ctrlCol: {
    alignItems: 'center',
    gap: 8,
  },
  ctrlBtn: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctrlBtnActive: {
    backgroundColor: 'rgba(255,255,255,0.35)',
  },
  acceptBtn: {
    backgroundColor: '#22C55E',
  },
  rejectBtn: {
    backgroundColor: '#EF4444',
  },
  ctrlLabel: {
    color: 'rgba(255,255,255,0.8)',
    fontFamily: Fonts.family,
    fontSize: 12,
    fontWeight: '500',
  },
});
