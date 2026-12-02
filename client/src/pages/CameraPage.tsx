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

  // 셔터 딜레이 0초를 위한 로컬 메모리(배열) 저장소 (네트워크 전송 없음)
  const capturedFramesRef = useRef<LocalRawFrame[]>([]);
  const isUploadingRef = useRef<boolean>(false);
  const phaseRef = useRef<RoomState['phase']>('lobby');
  const maxPhotosRef = useRef<number>(20);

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

  // 로컬 촬영 메모리 즉시 완전 삭제 (GC 유도)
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
      orientation.lock('portrait').catch(() => {
        // 일부 모바일 브라우저(iOS Safari 등)는 전체화면 외 orientation lock 미지원 -> 안내 오버레이로 대응
      });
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

  // 접속 즉시 Screen Wake Lock API 활성화
  useEffect(() => {
    const manager = new ScreenWakeLockManager((locked) => {
      setWakeLockActive(locked);
    });
    wakeLockRef.current = manager;
    manager.enable();

    const handleFirstInteraction = () => {
      audioEngine.unlock();
      manager.request();
    };
    window.addEventListener('pointerdown', handleFirstInteraction, {
      passive: true,
    });

    return () => {
      window.removeEventListener('pointerdown', handleFirstInteraction);
      manager.disable();
    };
  }, []);

  // 모션 블러 최소화 후면 카메라 스트림 획득 (60fps + 고해상도 우선, 자동 폴백)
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
        // playsInline + muted이므로 대부분 자동 재생됨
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

  // 라운드 종료 시 일괄 리사이징(최대 너비 1024px) & JPEG 압축(0.8) 후 Socket.io 한 번에 전송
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

    // 압축 변환 시 UI 업데이트를 허용하기 위해 짧은 프레임 양보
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

        // 최대 너비 1024px 안전 보장 리사이징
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
        // 개별 프레임 실패 시 건너뜀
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
          // 전송 완료 확인 직후 스마트폰 메모리에서 즉시 완전 삭제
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

  // 페이즈별 카메라 스트림 자동 제어 (카운트다운부터 미리 켜서 게임 시작 즉시 0ms 촬영 준비)
  useEffect(() => {
    if (connectionStatus !== 'connected') return;

    if (roomState.phase === 'countdown' || roomState.phase === 'playing') {
      startCameraStream();
    } else if (roomState.phase === 'uploading' || roomState.phase === 'gallery') {
      // 라운드 종료 후에는 카메라 센서 휴식 (배터리/발열 절감)
      stopCameraStream();
    }
  }, [connectionStatus, roomState.phase, startCameraStream, stopCameraStream]);

  // video 엘리먼트가 마운트될 때 이미 준비된 스트림 즉시 연결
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

  // 셔터 클릭 시 무지연 로컬 캡처 (네트워크 이미지 전송 0, 딜레이 0초)
  const handleShutter = () => {
    if (phaseRef.current !== 'playing') return;
    if (isUploadingRef.current) return;
    if (capturedFramesRef.current.length >= maxPhotosRef.current) return;

    const video = videoRef.current;
    if (!video || video.readyState < 2 || video.videoWidth === 0) return;

    // 1) 즉시 피드백 (셔터음 + 화면 화이트 플래시 + 짧은 진동)
    audioEngine.playShutterSound();
    setFlashTrigger((n) => n + 1);
    if (typeof navigator.vibrate === 'function') {
      navigator.vibrate(25);
    }

    // 2) 촬영 순간 오프스크린 <canvas>에 현재 비디오 프레임을 즉시 드로잉 (모션 블러/지연 최소화)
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
      id: `r${roomState.roundNumber}-p${nextIndex}-${Date.now()}`,
      canvas: offscreen,
      width: targetW,
      height: targetH,
      capturedAt: Date.now(),
    });
    setLocalPhotoCount(nextIndex);

    // 3) 서버에는 초경량 카운트 숫자만 통지 (이미지 데이터 없음)
    socketRef.current?.emit('photo_captured', { count: nextIndex });

    // 4) 최대 20장 도달 시 즉시 라운드 종료 신호 전송
    if (nextIndex >= maxPhotosRef.current) {
      socketRef.current?.emit('round_limit_reached');
    }
  };

  // ================= 접속 차단 / 오류 / 연결 해제 화면 =================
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

  // ================= 메인 모바일 단말기 UI (세로 모드 고정) =================
  const isPlaying = roomState.phase === 'playing';
  const isCountdown = roomState.phase === 'countdown';
  const isUploading = roomState.phase === 'uploading';
  const isGallery = roomState.phase === 'gallery';
  const isWaiting = roomState.phase === 'lobby' || roomState.phase === 'ready';

  return (
    <div className="relative flex h-[100dvh] w-screen flex-col overflow-hidden bg-black text-white">
      {/* 가로 모드 회전 경고 오버레이 (세로 모드 Portrait 고정 유도) */}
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

      {/* 상단 최소 상태 바 */}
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

      {/* ================= 1) 대기 & 준비 화면 ================= */}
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

          {/* 모바일 카메라 권한 & 사운드 사전 허용 버튼 (게임 시작 즉시 0초 반응 보장) */}
          <div className="mt-8 w-full max-w-xs">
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

      {/* ================= 2) 카운트다운 & 게임 진행 (전체 화면 후면 카메라) ================= */}
      {(isCountdown || isPlaying) && (
        <div className="relative flex-1 w-full overflow-hidden bg-black">
          {/* 실시간 후면 카메라 풀스크린 프리뷰 */}
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="absolute inset-0 h-full w-full object-cover"
          />

          {/* 카메라 오류 시 재시도 오버레이 */}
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

          {/* 촬영 화이트 플래시 피드백 */}
          {flashTrigger > 0 && (
            <div
              key={flashTrigger}
              className="pointer-events-none z-20 absolute inset-0 bg-white animate-shutter-flash"
            />
          )}

          {/* 카운트다운 오버레이 (카메라는 뒤에서 이미 워밍업 완료!) */}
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
            </div>
          )}

          {/* 게임 진행 HUD: 상단 타이머 & 촬영 매수 + 하단 대형 무지연 셔터 버튼 */}
          {isPlaying && (
            <>
              {/* 뷰파인더 십자 가이드 */}
              <div className="pointer-events-none z-10 absolute inset-x-8 inset-y-24 border border-white/25 rounded-2xl" />

              {/* 남은 시간 & 촬영 매수 */}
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

              {/* 하단 대형 초반응 셔터 버튼 (onPointerDown 무지연 캡처) */}
              <div className="z-20 absolute bottom-0 inset-x-0 flex flex-col items-center pb-8 pt-6 bg-gradient-to-t from-black/85 via-black/40 to-transparent">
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
                    : '터치 즉시 촬영 (무지연)'}
                </p>
              </div>
            </>
          )}
        </div>
      )}

      {/* ================= 3) 라운드 종료 일괄 압축 & 업로드 화면 ================= */}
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
