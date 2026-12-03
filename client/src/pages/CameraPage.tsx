import React, { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Lock,
  RefreshCw,
  RotateCcw,
  ShieldBan,
  Sun,
  UploadCloud,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type { RoomState } from '../types/game';
import { audioEngine } from '../utils/audioEngine';
import { ScreenWakeLockManager } from '../utils/wakeLock';

interface LocalRawFrame {
  id: string;
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  capturedAt: number;
}

const MAX_UPLOAD_WIDTH = 1024;
const JPEG_QUALITY = 0.8;
const HARDWARE_SHUTTER_DEBOUNCE_MS = 250;

// 하드웨어 물리 버튼(측면 볼륨, 블루투스 셔터, 카메라 키 등) 매칭 목록
const HARDWARE_SHUTTER_KEYS = new Set([
  'VolumeUp',
  'VolumeDown',
  'AudioVolumeUp',
  'AudioVolumeDown',
  'Camera',
  'CameraFocus',
  'MediaPlayPause',
  'Enter',
  ' ',
  'Space',
  'Spacebar',
]);

const HARDWARE_SHUTTER_KEYCODES = new Set([
  13,  // Enter (블루투스 리모컨/일부 셔터)
  24,  // Android KEYCODE_VOLUME_UP
  25,  // Android KEYCODE_VOLUME_DOWN
  27,  // Android KEYCODE_CAMERA
  32,  // Space
  174, // AudioVolumeDown
  175, // AudioVolumeUp
]);

// 0.1초 무음 WAV (volumechange 보조 감지용 초경량 데이터 URI)
const SILENT_WAV_DATA_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

const INITIAL_ROOM: RoomState = {
  roomId: '',
  phase: 'lobby',
  roundNumber: 1,
  durationSeconds: 30,
  remainingSeconds: 30,
  countdownValue: 3,
  photoCount: 0,
  maxPhotos: 20,
  cameraConnected: false,
  endReason: null,
};

export const CameraPage: React.FC = () => {
  const socketRef = useRef<Socket | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const wakeLockRef = useRef<ScreenWakeLockManager | null>(null);
  const volumeProbeAudioRef = useRef<HTMLAudioElement | null>(null);

  const capturedFramesRef = useRef<LocalRawFrame[]>([]);
  const isUploadingRef = useRef<boolean>(false);
  const phaseRef = useRef<RoomState['phase']>('lobby');
  const maxPhotosRef = useRef<number>(20);
  const roundNumberRef = useRef<number>(1);
  const lastHardwareTriggerRef = useRef<number>(0);

  const [roomIdParam] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    return (params.get('room') || '').trim().toUpperCase();
  });

  const [roomState, setRoomState] = useState<RoomState>(INITIAL_ROOM);
  const [connectionStatus, setConnectionStatus] = useState<
    'connecting' | 'connected' | 'rejected' | 'disconnected' | 'kicked'
  >('connecting');
  const [rejectReason, setRejectReason] = useState<string>('');
  const [rejectCode, setRejectCode] = useState<string>('');

  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [localPhotoCount, setLocalPhotoCount] = useState(0);
  const [flashTrigger, setFlashTrigger] = useState(0);
  const [uploadStatusText, setUploadStatusText] = useState<string>('');
  const [uploadDone, setUploadDone] = useState(false);
  const [isLandscapeWarning, setIsLandscapeWarning] = useState(false);

  const clearCapturedMemory = useCallback(() => {
    const frames = capturedFramesRef.current;
    for (let i = 0; i < frames.length; i += 1) {
      const f = frames[i];
      if (f && f.canvas) {
        f.canvas.width = 0;
        f.canvas.height = 0;
      }
    }
    capturedFramesRef.current = [];
    setLocalPhotoCount(0);
    setUploadDone(false);
    isUploadingRef.current = false;
  }, []);

  // 세로 모드(Portrait) 고정 시도 및 가로 회전 감지
  useEffect(() => {
    const orientation = screen.orientation as ScreenOrientation & {
      lock?: (orientation: string) => Promise<void>;
    };
    if (orientation && typeof orientation.lock === 'function') {
      orientation.lock('portrait').catch(() => {});
    }

    const checkOrientation = () => {
      const isTouchDevice =
        'ontouchstart' in window || navigator.maxTouchPoints > 0;
      if (isTouchDevice && window.innerWidth > window.innerHeight + 60) {
        setIsLandscapeWarning(true);
      } else {
        setIsLandscapeWarning(false);
      }
    };

    checkOrientation();
    window.addEventListener('resize', checkOrientation);
    window.addEventListener('orientationchange', checkOrientation);
    return () => {
      window.removeEventListener('resize', checkOrientation);
      window.removeEventListener('orientationchange', checkOrientation);
    };
  }, []);

  // 접속 즉시 Wake Lock 활성화 + 첫 터치 시 AudioContext 반드시 활성화/Resume
  useEffect(() => {
    const manager = new ScreenWakeLockManager((locked) => {
      setWakeLockActive(locked);
    });
    wakeLockRef.current = manager;
    manager.enable();

    const handleUserGesture = () => {
      audioEngine.unlock();
      manager.request();
    };
    window.addEventListener('pointerdown', handleUserGesture, { passive: true });
    window.addEventListener('touchstart', handleUserGesture, { passive: true });

    return () => {
      window.removeEventListener('pointerdown', handleUserGesture);
      window.removeEventListener('touchstart', handleUserGesture);
      manager.disable();
    };
  }, []);

  // 모션 블러 최소화 후면 카메라 스트림 요청
  const startCameraStream = useCallback(async () => {
    if (streamRef.current) {
      const hasLiveTrack = streamRef.current
        .getVideoTracks()
        .some((t) => t.readyState === 'live');
      if (hasLiveTrack) {
        if (videoRef.current && videoRef.current.srcObject !== streamRef.current) {
          videoRef.current.srcObject = streamRef.current;
          videoRef.current.play().catch(() => {});
        }
        setCameraReady(true);
        setCameraError(null);
        return true;
      }
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError(
        '카메라 API를 사용할 수 없습니다. Render.com HTTPS 주소로 접속했는지 확인해 주세요.'
      );
      return false;
    }

    const constraintCandidates: MediaStreamConstraints[] = [
      {
        audio: false,
        video: {
          facingMode: { exact: 'environment' },
          width: { ideal: 1920, min: 1280 },
          height: { ideal: 1080, min: 720 },
          frameRate: { ideal: 60, min: 30 },
        },
      },
      {
        audio: false,
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
          frameRate: { ideal: 60, min: 30 },
        },
      },
      {
        audio: false,
        video: {
          facingMode: 'environment',
          frameRate: { ideal: 60, min: 30 },
        },
      },
      {
        audio: false,
        video: true,
      },
    ];

    let stream: MediaStream | null = null;
    let lastError: unknown = null;

    for (const constraints of constraintCandidates) {
      try {
        stream = await navigator.mediaDevices.getUserMedia(constraints);
        break;
      } catch (err) {
        lastError = err;
      }
    }

    if (!stream) {
      const msg =
        lastError instanceof Error ? lastError.message : '카메라 권한이 거부되었습니다.';
      setCameraError(`카메라를 켤 수 없습니다: ${msg}`);
      setCameraReady(false);
      return false;
    }

    streamRef.current = stream;
    if (videoRef.current) {
      videoRef.current.srcObject = stream;
      try {
        await videoRef.current.play();
      } catch {
        // ignore
      }
    }

    setCameraReady(true);
    setCameraError(null);
    return true;
  }, []);

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraReady(false);
  }, []);

  // 라운드 종료 시 일괄 리사이즈(최대 1024px) & JPEG 0.8 압축 후 Socket.io 전송
  const flushAndUploadPhotos = useCallback(async () => {
    if (isUploadingRef.current) return;
    isUploadingRef.current = true;
    setUploadDone(false);

    const frames = capturedFramesRef.current;
    const total = frames.length;
    setUploadStatusText(
      total > 0
        ? `촬영한 사진 ${total}장을 리사이징 & 압축 중...`
        : '촬영된 사진이 없어 결과를 전송 중...'
    );

    await new Promise((r) => window.requestAnimationFrame(() => r(undefined)));

    const payloadPhotos: Array<{
      id: string;
      dataUrl: string;
      width: number;
      height: number;
      capturedAt: number;
    }> = [];

    for (let i = 0; i < frames.length; i += 1) {
      const frame = frames[i];
      try {
        let sourceCanvas = frame.canvas;
        let outW = frame.width;
        let outH = frame.height;

        if (outW > MAX_UPLOAD_WIDTH) {
          const ratio = MAX_UPLOAD_WIDTH / outW;
          outW = MAX_UPLOAD_WIDTH;
          outH = Math.round(outH * ratio);
          const resized = document.createElement('canvas');
          resized.width = outW;
          resized.height = outH;
          const rctx = resized.getContext('2d');
          if (rctx) {
            rctx.drawImage(sourceCanvas, 0, 0, outW, outH);
            sourceCanvas = resized;
          }
        }

        const dataUrl = sourceCanvas.toDataURL('image/jpeg', JPEG_QUALITY);
        payloadPhotos.push({
          id: frame.id,
          dataUrl,
          width: outW,
          height: outH,
          capturedAt: frame.capturedAt,
        });
      } catch {
        // skip
      }
    }

    setUploadStatusText(
      `전자칠판으로 ${payloadPhotos.length}장 일괄 전송 중...`
    );

    const socket = socketRef.current;
    if (socket && socket.connected) {
      socket.emit(
        'upload_photos',
        { roomId: roomIdParam, photos: payloadPhotos },
        () => {
          clearCapturedMemory();
          setUploadDone(true);
          setUploadStatusText('전송 완료! 전자칠판에서 결과를 확인하세요.');
        }
      );
    } else {
      clearCapturedMemory();
      setUploadDone(true);
      setUploadStatusText('서버 연결이 끊겨 전송을 마무리하지 못했습니다.');
    }
  }, [clearCapturedMemory, roomIdParam]);

  // Socket.io 연결 및 상태 동기화
  useEffect(() => {
    if (!roomIdParam) {
      setConnectionStatus('rejected');
      setRejectCode('ROOM_NOT_FOUND');
      setRejectReason(
        '접속 주소에 교실 코드가 없습니다. 전자칠판 화면의 QR 코드를 스캔해 주세요.'
      );
      return;
    }

    const socket = io({
      transports: ['websocket', 'polling'],
      reconnection: true,
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      socket.emit('register_camera', { roomId: roomIdParam });
    });

    socket.on('camera_accepted', (state: RoomState) => {
      setConnectionStatus('connected');
      phaseRef.current = state.phase;
      maxPhotosRef.current = state.maxPhotos;
      roundNumberRef.current = state.roundNumber;
      setRoomState(state);
    });

    socket.on(
      'camera_rejected',
      (payload: { reason: string; message: string }) => {
        setConnectionStatus('rejected');
        setRejectCode(payload.reason);
        setRejectReason(payload.message);
      }
    );

    socket.on('camera_kicked', (payload: { message: string }) => {
      stopCameraStream();
      clearCapturedMemory();
      setConnectionStatus('kicked');
      setRejectReason(payload.message);
    });

    socket.on('master_disconnected', (payload: { message: string }) => {
      stopCameraStream();
      clearCapturedMemory();
      setConnectionStatus('disconnected');
      setRejectReason(payload.message);
    });

    socket.on('room_state', (state: RoomState) => {
      phaseRef.current = state.phase;
      maxPhotosRef.current = state.maxPhotos;
      roundNumberRef.current = state.roundNumber;
      setRoomState(state);
    });

    socket.on('clear_client_memory', () => {
      clearCapturedMemory();
    });

    socket.on('round_ended', () => {
      flushAndUploadPhotos();
    });

    socket.on('disconnect', () => {
      setConnectionStatus((curr) =>
        curr === 'rejected' || curr === 'kicked' ? curr : 'disconnected'
      );
    });

    return () => {
      stopCameraStream();
      clearCapturedMemory();
      socket.disconnect();
    };
  }, [roomIdParam, clearCapturedMemory, flushAndUploadPhotos, stopCameraStream]);

  // 페이즈별 카메라 스트림 자동 제어
  useEffect(() => {
    if (connectionStatus !== 'connected') return;

    if (roomState.phase === 'countdown' || roomState.phase === 'playing') {
      startCameraStream();
    } else if (roomState.phase === 'uploading' || roomState.phase === 'gallery') {
      stopCameraStream();
    }
  }, [connectionStatus, roomState.phase, startCameraStream, stopCameraStream]);

  useEffect(() => {
    if (
      (roomState.phase === 'countdown' || roomState.phase === 'playing') &&
      videoRef.current &&
      streamRef.current
    ) {
      if (videoRef.current.srcObject !== streamRef.current) {
        videoRef.current.srcObject = streamRef.current;
      }
      videoRef.current.play().catch(() => {});
    }
  }, [roomState.phase, cameraReady]);

  // 핵심 셔터 촬영 로직 (무지연 로컬 캡처 + 선명한 찰칵음 + 뚜렷한 진동 피드백)
  const handleShutter = useCallback(() => {
    if (phaseRef.current !== 'playing') return;
    if (isUploadingRef.current) return;
    if (capturedFramesRef.current.length >= maxPhotosRef.current) return;

    const video = videoRef.current;
    if (!video || video.readyState < 2 || video.videoWidth === 0) return;

    // 1) 즉각적 청각·촉각·시각 피드백 (선명한 찰칵음 + [60, 30, 60]ms 2단 진동 + 화이트 플래시)
    audioEngine.unlock();
    audioEngine.playShutterSound();
    setFlashTrigger((n) => n + 1);
    if (typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate([60, 30, 60]);
      } catch {
        // 일부 환경에서 vibrate 차단 시 무시
      }
    }

    // 2) 촬영 순간 오프스크린 <canvas>에 즉시 드로잉 (딜레이 0초)
    const srcW = video.videoWidth;
    const srcH = video.videoHeight;
    let targetW = srcW;
    let targetH = srcH;
    if (srcW > MAX_UPLOAD_WIDTH) {
      const scale = MAX_UPLOAD_WIDTH / srcW;
      targetW = MAX_UPLOAD_WIDTH;
      targetH = Math.round(srcH * scale);
    }

    const offscreen = document.createElement('canvas');
    offscreen.width = targetW;
    offscreen.height = targetH;
    const ctx = offscreen.getContext('2d', { alpha: false });
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, targetW, targetH);

    const nextIndex = capturedFramesRef.current.length + 1;
    capturedFramesRef.current.push({
      id: `r${roundNumberRef.current}-p${nextIndex}-${Date.now()}`,
      canvas: offscreen,
      width: targetW,
      height: targetH,
      capturedAt: Date.now(),
    });
    setLocalPhotoCount(nextIndex);

    // 3) 서버에 가벼운 카운트만 동기화
    socketRef.current?.emit('photo_captured', { count: nextIndex });

    // 4) 20장 도달 시 즉시 종료 신호
    if (nextIndex >= maxPhotosRef.current) {
      socketRef.current?.emit('round_limit_reached');
    }
  }, []);

  // 측면 물리 버튼(볼륨 업/다운, 카메라, 블루투스 리모컨, Enter/Space) + volumechange 촬영 연동
  useEffect(() => {
    if (connectionStatus !== 'connected' || roomState.phase !== 'playing') {
      if (volumeProbeAudioRef.current) {
        volumeProbeAudioRef.current.pause();
      }
      return;
    }

    const triggerHardwareShutter = () => {
      const now = Date.now();
      if (now - lastHardwareTriggerRef.current < HARDWARE_SHUTTER_DEBOUNCE_MS) {
        return;
      }
      lastHardwareTriggerRef.current = now;
      handleShutter();
    };

    const isHardwareShutterEvent = (e: KeyboardEvent) => {
      if (e.repeat) return false;
      const legacyCode =
        (e as unknown as { keyCode?: number; which?: number }).keyCode ||
        (e as unknown as { which?: number }).which ||
        0;
      return (
        HARDWARE_SHUTTER_KEYS.has(e.key) ||
        HARDWARE_SHUTTER_KEYS.has(e.code) ||
        HARDWARE_SHUTTER_KEYCODES.has(legacyCode)
      );
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isHardwareShutterEvent(e)) return;
      e.preventDefault();
      triggerHardwareShutter();
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      // 일부 모바일 브라우저는 VolumeUp/Down 이벤트를 keyup으로만 전달
      if (!isHardwareShutterEvent(e)) return;
      e.preventDefault();
      triggerHardwareShutter();
    };

    window.addEventListener('keydown', handleKeyDown, { passive: false });
    window.addEventListener('keyup', handleKeyUp, { passive: false });

    // 보조: 숨김 무음 오디오의 volumechange 이벤트 감지 (볼륨 버튼으로 미디어 볼륨이 바뀔 때 반응)
    let ignoreProgrammaticVolume = false;
    const probeAudio = volumeProbeAudioRef.current;
    const handleVolumeChange = () => {
      if (ignoreProgrammaticVolume) return;
      triggerHardwareShutter();
      if (probeAudio) {
        ignoreProgrammaticVolume = true;
        try {
          probeAudio.volume = 0.5;
        } catch {
          // iOS 등 볼륨 읽기 전용 환경 무시
        }
        window.setTimeout(() => {
          ignoreProgrammaticVolume = false;
        }, 60);
      }
    };

    if (probeAudio) {
      ignoreProgrammaticVolume = true;
      try {
        probeAudio.volume = 0.5;
      } catch {
        // ignore
      }
      window.setTimeout(() => {
        ignoreProgrammaticVolume = false;
      }, 60);
      probeAudio.addEventListener('volumechange', handleVolumeChange);
      probeAudio.play().catch(() => {});
    }

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      if (probeAudio) {
        probeAudio.removeEventListener('volumechange', handleVolumeChange);
        probeAudio.pause();
      }
    };
  }, [connectionStatus, roomState.phase, handleShutter]);

  if (
    connectionStatus === 'rejected' ||
    connectionStatus === 'kicked' ||
    connectionStatus === 'disconnected'
  ) {
    const isAlreadyFull = rejectCode === 'ALREADY_CONNECTED';
    return (
      <div className="flex h-[100dvh] w-screen flex-col items-center justify-center bg-[#090d1a] px-6 text-center text-white">
        <div
          className={`mb-6 flex h-24 w-24 items-center justify-center rounded-3xl border ${
            isAlreadyFull
              ? 'border-rose-500/50 bg-rose-500/15 text-rose-400'
              : 'border-amber-500/50 bg-amber-500/15 text-amber-300'
          }`}
        >
          {isAlreadyFull ? (
            <ShieldBan className="h-12 w-12" />
          ) : (
            <WifiOff className="h-12 w-12" />
          )}
        </div>

        <h1 className="font-display text-3xl text-white">
          {isAlreadyFull
            ? '추가 접속이 차단되었습니다'
            : connectionStatus === 'kicked'
            ? '연결이 해제되었습니다'
            : '연결할 수 없습니다'}
        </h1>

        <p className="mt-3 max-w-xs text-base text-slate-300 leading-relaxed">
          {rejectReason || '전자칠판과의 연결이 종료되었습니다.'}
        </p>

        {!isAlreadyFull && roomIdParam && (
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-8 flex items-center gap-2 rounded-2xl bg-sky-500 px-6 py-3.5 text-base font-extrabold text-white active:scale-95 transition"
          >
            <RefreshCw className="h-5 w-5" />
            <span>다시 연결 시도</span>
          </button>
        )}
      </div>
    );
  }

  const isPlaying = roomState.phase === 'playing';
  const isCountdown = roomState.phase === 'countdown';
  const isUploading = roomState.phase === 'uploading';
  const isGallery = roomState.phase === 'gallery';
  const isWaiting = roomState.phase === 'lobby' || roomState.phase === 'ready';

  return (
    <div className="relative flex h-[100dvh] w-screen flex-col overflow-hidden bg-black text-white">
      {/* 볼륨 변경 보조 감지용 숨김 무음 오디오 */}
      <audio
        ref={volumeProbeAudioRef}
        src={SILENT_WAV_DATA_URI}
        loop
        playsInline
        className="hidden"
      />

      {isLandscapeWarning && (
        <div className="z-50 fixed inset-0 flex flex-col items-center justify-center bg-slate-950/95 px-8 text-center backdrop-blur-md">
          <RotateCcw className="h-14 w-14 text-amber-300 mb-4 animate-spin" />
          <h2 className="font-display text-3xl text-white">
            스마트폰을 세로로 돌려주세요!
          </h2>
          <p className="mt-2 text-sm text-slate-300">
            술래 카메라는 세로 모드(Portrait)에 최적화되어 있습니다.
          </p>
        </div>
      )}

      <div className="z-30 flex items-center justify-between px-4 pt-3 pb-2 bg-gradient-to-b from-black/85 via-black/45 to-transparent">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-bold backdrop-blur">
            <Wifi className="h-3.5 w-3.5 text-emerald-400" />
            <span>방 {roomState.roomId || roomIdParam}</span>
          </span>
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold backdrop-blur ${
              wakeLockActive
                ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/40'
                : 'bg-white/10 text-slate-300'
            }`}
          >
            <Sun className="h-3 w-3" />
            <span>{wakeLockActive ? '화면켜짐 유지' : '화면유지 대기'}</span>
          </span>
        </div>

        <span className="rounded-full bg-indigo-500/30 border border-indigo-400/40 px-3 py-1 text-xs font-extrabold text-indigo-100">
          ROUND {roomState.roundNumber}
        </span>
      </div>

      {isWaiting && (
        <div className="flex flex-1 flex-col items-center justify-center px-7 text-center bg-[radial-gradient(circle_at_top,_#1e293b_0%,_#090d1a_70%)]">
          <div className="mb-6 flex h-24 w-24 items-center justify-center rounded-[2rem] bg-gradient-to-br from-rose-500 to-amber-500 shadow-[0_12px_36px_rgba(244,63,94,0.45)]">
            <Camera className="h-12 w-12 text-white" />
          </div>

          <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-4 py-1 text-xs font-bold text-emerald-200 mb-3">
            <CheckCircle2 className="h-4 w-4" />
            <span>
              {roomState.phase === 'ready'
                ? '술래 준비 완료!'
                : '전자칠판 연결 완료!'}
            </span>
          </div>

          <h1 className="font-display text-3xl leading-snug text-white">
            전자칠판에서 게임을
            <br />
            시작할 때까지 대기하세요
          </h1>

          <p className="mt-3 text-sm text-slate-300 leading-relaxed">
            제한 시간 <strong className="text-amber-300">{roomState.durationSeconds}초</strong> ·
            최대 <strong className="text-sky-300">{roomState.maxPhotos}장</strong>까지
            무지연 연속 촬영할 수 있습니다.
          </p>

          <div className="mt-4 rounded-full border border-amber-400/35 bg-amber-500/10 px-4 py-1.5 text-xs font-bold text-amber-200">
            💡 팁: 측면 볼륨 버튼으로도 촬영 가능!
          </div>

          <div className="mt-7 w-full max-w-xs">
            {cameraReady ? (
              <div className="flex items-center justify-center gap-2 rounded-2xl border border-emerald-400/40 bg-emerald-500/15 py-3.5 text-sm font-bold text-emerald-200">
                <CheckCircle2 className="h-5 w-5" />
                <span>후면 카메라 &amp; 셔터음 준비 완료!</span>
              </div>
            ) : (
              <button
                type="button"
                onClick={async () => {
                  audioEngine.unlock();
                  await wakeLockRef.current?.request();
                  await startCameraStream();
                }}
                className="flex w-full items-center justify-center gap-2.5 rounded-2xl bg-white/15 border border-white/25 py-4 text-base font-extrabold text-white active:scale-95 transition"
              >
                <Lock className="h-5 w-5 text-amber-300" />
                <span>카메라 권한 &amp; 소리 미리 허용하기</span>
              </button>
            )}

            {cameraError && (
              <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-950/70 p-3 text-left text-xs text-rose-200">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" />
                <span>{cameraError}</span>
              </div>
            )}
          </div>
        </div>
      )}

      {(isCountdown || isPlaying) && (
        <div className="relative flex-1 w-full overflow-hidden bg-black">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="absolute inset-0 h-full w-full object-cover"
          />

          {cameraError && (
            <div className="z-30 absolute inset-0 flex flex-col items-center justify-center bg-slate-950/90 px-6 text-center">
              <AlertTriangle className="h-12 w-12 text-rose-400 mb-3" />
              <p className="text-sm text-rose-200 mb-4">{cameraError}</p>
              <button
                type="button"
                onClick={() => startCameraStream()}
                className="rounded-xl bg-rose-500 px-5 py-3 text-sm font-bold text-white"
              >
                카메라 다시 켜기
              </button>
            </div>
          )}

          {flashTrigger > 0 && (
            <div
              key={flashTrigger}
              className="pointer-events-none z-20 absolute inset-0 bg-white animate-shutter-flash"
            />
          )}

          {isCountdown && (
            <div className="z-20 absolute inset-0 flex flex-col items-center justify-center bg-slate-950/80 backdrop-blur-sm">
              <p className="font-display text-2xl text-amber-300 mb-4">
                술래 준비! 곧 촬영 시작!
              </p>
              <div
                key={roomState.countdownValue}
                className="animate-countdown-pop flex h-44 w-44 items-center justify-center rounded-full border-4 border-rose-400 bg-rose-500/25 shadow-[0_0_60px_rgba(244,63,94,0.6)]"
              >
                <span className="font-display text-9xl text-white">
                  {roomState.countdownValue}
                </span>
              </div>
              <p className="mt-6 rounded-full bg-black/50 border border-white/15 px-4 py-1.5 text-xs font-bold text-amber-200">
                💡 팁: 측면 볼륨 버튼으로도 촬영 가능!
              </p>
            </div>
          )}

          {isPlaying && (
            <>
              <div className="pointer-events-none z-10 absolute inset-x-8 inset-y-24 border border-white/25 rounded-2xl" />

              <div className="z-20 absolute top-3 inset-x-4 flex items-center justify-between">
                <div
                  className={`flex items-baseline gap-1 rounded-2xl px-4 py-2 backdrop-blur-md border ${
                    roomState.remainingSeconds <= 5
                      ? 'bg-rose-600/85 border-rose-300 text-white animate-urgent-pulse'
                      : 'bg-black/60 border-white/20 text-white'
                  }`}
                >
                  <span className="font-display text-4xl leading-none">
                    {roomState.remainingSeconds}
                  </span>
                  <span className="text-sm font-bold opacity-85">초</span>
                </div>

                <div className="flex items-baseline gap-1 rounded-2xl bg-black/60 border border-white/20 px-4 py-2 backdrop-blur-md">
                  <span className="font-display text-3xl leading-none text-sky-300">
                    {localPhotoCount}
                  </span>
                  <span className="text-sm font-bold text-slate-300">
                    / {roomState.maxPhotos}
                  </span>
                </div>
              </div>

              <div className="z-20 absolute bottom-0 inset-x-0 flex flex-col items-center pb-7 pt-5 bg-gradient-to-t from-black/90 via-black/45 to-transparent">
                {/* 측면 물리 버튼 촬영 안내 팁 */}
                <div className="mb-3 rounded-full bg-black/65 border border-amber-400/40 px-3.5 py-1 text-[11px] font-bold text-amber-200 backdrop-blur">
                  💡 팁: 측면 볼륨 버튼으로도 촬영 가능!
                </div>

                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    handleShutter();
                  }}
                  disabled={localPhotoCount >= roomState.maxPhotos}
                  aria-label="사진 촬영 셔터"
                  className="group relative flex h-24 w-24 items-center justify-center rounded-full border-[5px] border-white bg-white/15 shadow-[0_0_30px_rgba(0,0,0,0.65)] active:scale-90 transition-transform disabled:opacity-40 touch-manipulation"
                >
                  <span className="h-[74px] w-[74px] rounded-full bg-white group-active:bg-rose-400 transition-colors" />
                </button>
                <p className="mt-2.5 text-xs font-bold text-white/85 tracking-wide">
                  {localPhotoCount >= roomState.maxPhotos
                    ? '최대 20장 촬영 완료!'
                    : '터치 또는 볼륨 버튼으로 즉시 촬영'}
                </p>
              </div>
            </>
          )}
        </div>
      )}

      {(isUploading || isGallery) && (
        <div className="flex flex-1 flex-col items-center justify-center px-7 text-center bg-[radial-gradient(circle_at_top,_#1e293b_0%,_#090d1a_70%)]">
          <div className="mb-6 flex h-24 w-24 items-center justify-center rounded-3xl border border-sky-400/40 bg-sky-500/15 text-sky-300">
            {uploadDone || isGallery ? (
              <CheckCircle2 className="h-12 w-12 text-emerald-400" />
            ) : (
              <UploadCloud className="h-12 w-12 animate-bounce" />
            )}
          </div>

          <h2 className="font-display text-3xl text-white">
            {uploadDone || isGallery
              ? '사진 전송 완료!'
              : '사진 압축 및 전송 중...'}
          </h2>

          <p className="mt-3 text-sm text-slate-300 leading-relaxed max-w-xs">
            {uploadStatusText ||
              '전자칠판에서 AI 전신 판정 결과를 함께 확인하고 있습니다. 다음 라운드가 시작되면 자동으로 준비됩니다.'}
          </p>

          {(uploadDone || isGallery) && (
            <div className="mt-6 rounded-2xl border border-emerald-400/30 bg-emerald-500/10 px-5 py-3 text-xs font-semibold text-emerald-200">
              스마트폰 임시 사진 메모리가 안전하게 삭제되었습니다.
            </div>
          )}
        </div>
      )}
    </div>
  );
};
