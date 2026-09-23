/**
 * VideoCallScreen — WebRTC video calling
 * Handles both outgoing (isOutgoing=true) and incoming (isOutgoing=false) calls.
 * Uses react-native-webrtc for peer connections.
 */
import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  SafeAreaView,
  Alert,
  Animated,
  Easing,
  Vibration,
  Platform,
  PermissionsAndroid,
} from 'react-native';
import {
  RTCPeerConnection,
  RTCView,
  mediaDevices,
  RTCSessionDescription,
  RTCIceCandidate,
} from 'react-native-webrtc';
import Icon from 'react-native-vector-icons/Feather';
import { useRoute, useNavigation } from '@react-navigation/native';
import { useChatStore } from '../../store/chatStore';
import { useAuthStore } from '../../store/authStore';
import { Fonts, Colors } from '../../theme';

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
  ],
  iceCandidatePoolSize: 10,
};

// Ring animation pulse loop
function useRingPulse(active: boolean) {
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const opacityAnim = useRef(new Animated.Value(0.7)).current;

  useEffect(() => {
    if (!active) {
      scaleAnim.setValue(1);
      opacityAnim.setValue(0.7);
      return;
    }
    const loop = Animated.loop(
      Animated.parallel([
        Animated.sequence([
          Animated.timing(scaleAnim, { toValue: 1.35, duration: 700, easing: Easing.linear, useNativeDriver: true }),
          Animated.timing(scaleAnim, { toValue: 1, duration: 700, easing: Easing.linear, useNativeDriver: true }),
        ]),
        Animated.sequence([
          Animated.timing(opacityAnim, { toValue: 0.15, duration: 700, useNativeDriver: true }),
          Animated.timing(opacityAnim, { toValue: 0.7, duration: 700, useNativeDriver: true }),
        ]),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [active, scaleAnim, opacityAnim]);

  return { scaleAnim, opacityAnim };
}

export default function VideoCallScreen() {
  const route = useRoute<any>();
  const navigation = useNavigation<any>();
  const { user } = useAuthStore();
  const socket = useChatStore(state => state.socket);

  const { chatId, otherUserId, otherUserName, isOutgoing, offer } = route.params;

  const [callState, setCallState] = useState<'idle' | 'calling' | 'incoming' | 'connected' | 'ended'>(
    isOutgoing ? 'calling' : 'incoming',
  );
  const [localStream, setLocalStream] = useState<any>(null);
  const [remoteStream, setRemoteStream] = useState<any>(null);
  const [micMuted, setMicMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const [callDuration, setCallDuration] = useState(0);

  const pcRef = useRef<any>(null);
  const localStreamRef = useRef<any>(null);
  const iceCandidatesBuffer = useRef<any[]>([]);
  const callTimerRef = useRef<any>(null);
  const vibrationRef = useRef<any>(null);
  const navigatedBackRef = useRef(false);

  const goBackSafe = useCallback(() => {
    if (!navigatedBackRef.current) {
      navigatedBackRef.current = true;
      navigation.goBack();
    }
  }, [navigation]);

  // Pulse animation while ringing/calling
  const isRinging = callState === 'calling' || callState === 'incoming';
  const { scaleAnim, opacityAnim } = useRingPulse(isRinging);

  // Vibration on incoming call
  useEffect(() => {
    if (callState === 'incoming') {
      // Vibrate: 500ms on, 1000ms off, repeat
      const pattern = [500, 1000, 500, 1000];
      Vibration.vibrate(pattern, true);
      return () => Vibration.cancel();
    }
  }, [callState]);

  // Call timer when connected
  useEffect(() => {
    if (callState === 'connected') {
      Vibration.cancel();
      callTimerRef.current = setInterval(() => {
        setCallDuration(prev => prev + 1);
      }, 1000);
    }
    return () => {
      if (callTimerRef.current) clearInterval(callTimerRef.current);
    };
  }, [callState]);

  const formatDuration = (secs: number) => {
    const m = Math.floor(secs / 60).toString().padStart(2, '0');
    const s = (secs % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  // Cleanup media & peer connection
  const cleanup = useCallback(() => {
    Vibration.cancel();
    if (callTimerRef.current) clearInterval(callTimerRef.current);
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track: any) => track.stop());
      localStreamRef.current = null;
    }
    setLocalStream(null);
    setRemoteStream(null);
    if (pcRef.current) {
      pcRef.current.close();
      pcRef.current = null;
    }
    setCallState('ended');
  }, []);

  const handleHangup = useCallback(() => {
    if (socket) socket.emit('call:end', { toUserId: otherUserId });
    cleanup();
    goBackSafe();
  }, [socket, otherUserId, cleanup, goBackSafe]);

  const handleReject = useCallback(() => {
    if (socket) socket.emit('call:reject', { toUserId: otherUserId });
    cleanup();
    goBackSafe();
  }, [socket, otherUserId, cleanup, goBackSafe]);

  // Get local user media
  const getLocalMediaStream = async () => {
    try {
      if (Platform.OS === 'android') {
        const granted = await PermissionsAndroid.requestMultiple([
          PermissionsAndroid.PERMISSIONS.CAMERA,
          PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
        ]);
        if (
          granted['android.permission.CAMERA'] !== PermissionsAndroid.RESULTS.GRANTED ||
          granted['android.permission.RECORD_AUDIO'] !== PermissionsAndroid.RESULTS.GRANTED
        ) {
          Alert.alert(
            'Permissions Required',
            'Please grant Camera and Microphone permissions to place a video call.'
          );
          throw new Error('Permissions not granted');
        }
      }

      const sourceInfos = (await mediaDevices.enumerateDevices()) as any[];
      let videoSourceId: string | undefined;
      for (const info of sourceInfos) {
        if (info.kind === 'videoinput' && info.facing === 'front') {
          videoSourceId = info.deviceId;
        }
      }
      const constraints: any = {
        audio: true,
        video: {
          mandatory: { minWidth: 640, minHeight: 480, minFrameRate: 30 },
          facingMode: 'user',
          optional: videoSourceId ? [{ sourceId: videoSourceId }] : [],
        },
      };
      const stream = await mediaDevices.getUserMedia(constraints);
      localStreamRef.current = stream;
      setLocalStream(stream);
      return stream;
    } catch (err) {
      console.warn('Failed to obtain user media stream:', err);
      Alert.alert('Media Error', 'Failed to access camera or microphone.');
      throw err;
    }
  };

  // Create and configure RTCPeerConnection
  const createPeerConnection = (stream: any) => {
    const pc = new RTCPeerConnection(RTC_CONFIG) as any;
    pcRef.current = pc;

    // Add local tracks
    stream.getTracks().forEach((track: any) => pc.addTrack(track, stream));

    // Remote track received
    pc.ontrack = (event: any) => {
      if (event.streams && event.streams[0]) {
        setRemoteStream(event.streams[0]);
        setCallState('connected');
      }
    };

    // ICE candidate
    pc.onicecandidate = (event: any) => {
      if (event.candidate && socket) {
        socket.emit('call:ice', {
          toUserId: otherUserId,
          candidate: event.candidate.toJSON(),
        });
      }
    };

    // Connection state
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        cleanup();
        goBackSafe();
      }
    };

    return pc;
  };

  // Initiate outgoing call
  const initCall = async () => {
    try {
      const stream = await getLocalMediaStream();
      const pc = createPeerConnection(stream);
      const sdpOffer = await pc.createOffer();
      await pc.setLocalDescription(sdpOffer);
      if (socket) {
        socket.emit('call:offer', {
          toUserId: otherUserId,
          fromUserId: user!.id,
          fromName: user!.name,
          chatId,
          offer: sdpOffer,
        });
      }
    } catch (err) {
      cleanup();
      goBackSafe();
    }
  };

  // Accept incoming call
  const handleAccept = async () => {
    try {
      Vibration.cancel();
      setCallState('calling');
      const stream = await getLocalMediaStream();
      const pc = createPeerConnection(stream);
      await pc.setRemoteDescription(new RTCSessionDescription(offer));

      // Flush buffered ICE candidates
      iceCandidatesBuffer.current.forEach((candidate) => {
        pc.addIceCandidate(new RTCIceCandidate(candidate));
      });
      iceCandidatesBuffer.current = [];

      const sdpAnswer = await pc.createAnswer();
      await pc.setLocalDescription(sdpAnswer);
      if (socket) {
        socket.emit('call:answer', { toUserId: otherUserId, answer: sdpAnswer });
      }
      setCallState('connected');
    } catch (err) {
      cleanup();
      goBackSafe();
    }
  };

  const toggleMute = () => {
    if (localStream) {
      localStream.getAudioTracks().forEach((track: any) => { track.enabled = micMuted; });
      setMicMuted(!micMuted);
    }
  };

  const toggleCamera = () => {
    if (localStream) {
      localStream.getVideoTracks().forEach((track: any) => { track.enabled = camOff; });
      setCamOff(!camOff);
    }
  };

  // Socket event listeners
  useEffect(() => {
    if (!socket) {
      Alert.alert('Connection Error', 'Socket is not connected.');
      goBackSafe();
      return;
    }

    if (isOutgoing) initCall();

    socket.on('call:answered', async ({ answer }: any) => {
      try {
        if (pcRef.current) {
          await pcRef.current.setRemoteDescription(new RTCSessionDescription(answer));
          setCallState('connected');
        }
      } catch (err) {
        console.warn('Failed to set remote answer:', err);
      }
    });

    socket.on('call:ice', async ({ candidate }: any) => {
      try {
        if (pcRef.current && pcRef.current.remoteDescription) {
          await pcRef.current.addIceCandidate(new RTCIceCandidate(candidate));
        } else {
          iceCandidatesBuffer.current.push(candidate);
        }
      } catch (err) {
        console.warn('Failed to add ICE candidate:', err);
      }
    });

    socket.on('call:rejected', () => {
      Alert.alert('Call Declined', `${otherUserName} declined the call.`);
      cleanup();
      goBackSafe();
    });

    socket.on('call:ended', () => {
      cleanup();
      goBackSafe();
    });

    return () => {
      socket.off('call:answered');
      socket.off('call:ice');
      socket.off('call:rejected');
      socket.off('call:ended');
      cleanup();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const initials = otherUserName
    .split(' ')
    .slice(0, 2)
    .map((w: string) => w[0] || '')
    .join('')
    .toUpperCase();

  return (
    <SafeAreaView style={styles.container}>
      {/* Background: remote video or avatar */}
      {callState === 'connected' && remoteStream ? (
        <RTCView
          streamURL={remoteStream.toURL()}
          style={styles.absoluteFill}
          objectFit="cover"
        />
      ) : (
        <View style={styles.avatarBackground}>
          {/* Pulsing ring */}
          {isRinging && (
            <>
              <Animated.View
                style={[
                  styles.ringOuter,
                  { transform: [{ scale: scaleAnim }], opacity: opacityAnim },
                ]}
              />
              <Animated.View
                style={[
                  styles.ringMiddle,
                  {
                    transform: [{ scale: scaleAnim }],
                    opacity: opacityAnim,
                  },
                ]}
              />
            </>
          )}
          <View style={styles.avatarLarge}>
            <Text style={styles.avatarLargeText}>{initials || '?'}</Text>
          </View>
          <Text style={styles.nameLabel}>{otherUserName}</Text>
          <Text style={styles.statusLabel}>
            {callState === 'incoming'
              ? '📲 Incoming Video Call...'
              : callState === 'calling'
              ? '🔔 Ringing...'
              : '⏳ Connecting...'}
          </Text>
        </View>
      )}

      {/* Local PIP or preview */}
      {localStream && !camOff && (
        <View style={callState === 'connected' ? styles.localPip : styles.localFull}>
          <RTCView
            streamURL={localStream.toURL()}
            style={styles.fill}
            objectFit="cover"
          />
        </View>
      )}

      {/* Call duration */}
      {callState === 'connected' && (
        <View style={styles.durationBadge}>
          <Text style={styles.durationText}>{formatDuration(callDuration)}</Text>
        </View>
      )}

      {/* Controls */}
      <View style={styles.controlsWrap}>
        {callState === 'incoming' ? (
          // Incoming call controls
          <View style={styles.incomingWrap}>
            <Text style={styles.incomingLabel}>Incoming Video Call</Text>
            <View style={styles.actionsRow}>
              <View style={styles.actionItem}>
                <TouchableOpacity style={[styles.controlBtn, styles.declineBtn]} onPress={handleReject}>
                  <Icon name="phone-off" size={26} color={Colors.white} />
                </TouchableOpacity>
                <Text style={styles.actionLabel}>Decline</Text>
              </View>
              <View style={styles.actionItem}>
                <TouchableOpacity style={[styles.controlBtn, styles.acceptBtn]} onPress={handleAccept}>
                  <Icon name="video" size={26} color={Colors.white} />
                </TouchableOpacity>
                <Text style={styles.actionLabel}>Accept</Text>
              </View>
            </View>
          </View>
        ) : (
          // Active call controls
          <View style={styles.actionsRow}>
            <View style={styles.actionItem}>
              <TouchableOpacity
                style={[styles.controlBtn, micMuted && styles.controlBtnActive]}
                onPress={toggleMute}
              >
                <Icon name={micMuted ? 'mic-off' : 'mic'} size={22} color={micMuted ? Colors.white : Colors.accentNavy} />
              </TouchableOpacity>
              <Text style={styles.actionLabel}>{micMuted ? 'Unmute' : 'Mute'}</Text>
            </View>

            <View style={styles.actionItem}>
              <TouchableOpacity style={[styles.controlBtn, styles.hangupBtn]} onPress={handleHangup}>
                <Icon name="phone-off" size={24} color={Colors.white} />
              </TouchableOpacity>
              <Text style={styles.actionLabel}>End</Text>
            </View>

            <View style={styles.actionItem}>
              <TouchableOpacity
                style={[styles.controlBtn, camOff && styles.controlBtnActive]}
                onPress={toggleCamera}
              >
                <Icon name={camOff ? 'video-off' : 'video'} size={22} color={camOff ? Colors.white : Colors.accentNavy} />
              </TouchableOpacity>
              <Text style={styles.actionLabel}>{camOff ? 'Start Cam' : 'Stop Cam'}</Text>
            </View>
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0C1017',
  },
  absoluteFill: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  fill: {
    flex: 1,
  },
  avatarBackground: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#0F172A',
  },
  ringOuter: {
    position: 'absolute',
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: 'rgba(27, 54, 93, 0.35)',
  },
  ringMiddle: {
    position: 'absolute',
    width: 145,
    height: 145,
    borderRadius: 72.5,
    backgroundColor: 'rgba(27, 54, 93, 0.55)',
  },
  avatarLarge: {
    width: 110,
    height: 110,
    borderRadius: 55,
    backgroundColor: Colors.accentNavy,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
    zIndex: 2,
  },
  avatarLargeText: {
    fontFamily: Fonts.family,
    fontSize: 42,
    fontWeight: 'bold',
    color: Colors.white,
  },
  nameLabel: {
    fontFamily: Fonts.family,
    fontSize: 24,
    fontWeight: 'bold',
    color: Colors.white,
    marginBottom: 10,
    zIndex: 2,
  },
  statusLabel: {
    fontFamily: Fonts.family,
    fontSize: 15,
    color: 'rgba(255,255,255,0.6)',
    zIndex: 2,
  },
  localFull: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 1,
    opacity: 0.12,
  },
  localPip: {
    position: 'absolute',
    top: 50,
    right: 20,
    width: 110,
    height: 160,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.3)',
    backgroundColor: '#1E293B',
    zIndex: 10,
  },
  durationBadge: {
    position: 'absolute',
    top: 50,
    alignSelf: 'center',
    backgroundColor: 'rgba(0,0,0,0.5)',
    paddingHorizontal: 16,
    paddingVertical: 5,
    borderRadius: 20,
    zIndex: 20,
  },
  durationText: {
    color: Colors.white,
    fontFamily: Fonts.family,
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: 1,
  },
  controlsWrap: {
    position: 'absolute',
    bottom: 50,
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 20,
  },
  incomingWrap: {
    alignItems: 'center',
    gap: 24,
  },
  incomingLabel: {
    color: 'rgba(255,255,255,0.75)',
    fontFamily: Fonts.family,
    fontSize: 14,
    fontWeight: '500',
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 36,
  },
  actionItem: {
    alignItems: 'center',
    gap: 8,
  },
  actionLabel: {
    color: 'rgba(255,255,255,0.7)',
    fontFamily: Fonts.family,
    fontSize: 12,
  },
  controlBtn: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: Colors.white,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.4,
    shadowRadius: 4,
  },
  controlBtnActive: {
    backgroundColor: '#334155',
  },
  hangupBtn: {
    backgroundColor: '#EF4444',
    width: 70,
    height: 70,
    borderRadius: 35,
  },
  declineBtn: {
    backgroundColor: '#EF4444',
    width: 68,
    height: 68,
    borderRadius: 34,
  },
  acceptBtn: {
    backgroundColor: '#22C55E',
    width: 68,
    height: 68,
    borderRadius: 34,
  },
});
