import React, { useEffect, useMemo, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { QRCodeSVG } from 'qrcode.react';
import {
  Camera,
  CheckCircle2,
  Clock,
  Minus,
  Music,
  Plus,
  Play,
  ShieldAlert,
  Smartphone,
  Sparkles,
  Square,
  Volume1,
  Volume2,
  VolumeX,
  ArrowLeft,
  UserX,
  ExternalLink,
} from 'lucide-react';
import type {
  CapturedPhoto,
  PhotoAnalysisResult,
  RoomState,
} from '../types/game';
import { audioEngine } from '../utils/audioEngine';
import { analyzePhotosBatch, getPoseLandmarker } from '../utils/poseAnalyzer';
import { PhotographerAnimation } from '../components/PhotographerAnimation';
import { PhotoGallery } from '../components/PhotoGallery';
import { RulesModal } from '../components/RulesModal';

const INITIAL_STATE: RoomState = {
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

export const MasterPage: React.FC = () => {
  const socketRef = useRef<Socket | null>(null);
  const prevPhaseRef = useRef<RoomState['phase']>('lobby');
  const prevCountdownRef = useRef<number>(3);
  const remainingRef = useRef<number>(30);

  const [roomState, setRoomState] = useState<RoomState>(INITIAL_STATE);
  const [connectedToServer, setConnectedToServer] = useState(false);
  const [volumePercent, setVolumePercent] = useState<number>(() =>
    Math.round(audioEngine.getVolume() * 100)
  );
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [currentBgmLabel, setCurrentBgmLabel] = useState<string>('');
  const [isRulesOpen, setIsRulesOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [photos, setPhotos] = useState<CapturedPhoto[]>([]);
  const [analyses, setAnalyses] = useState<Record<string, PhotoAnalysisResult>>({});
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisProgress, setAnalysisProgress] = useState<{
    done: number;
    total: number;
  }>({ done: 0, total: 0 });
  const [lanIpHint, setLanIpHint] = useState<string | null>(null);

  const clearLocalPhotoMemory = () => {
    setPhotos((prev) => {
      prev.forEach((p) => {
        p.dataUrl = '';
      });
      return [];
    });
    setAnalyses({});
    setIsAnalyzing(false);
    setAnalysisProgress({ done: 0, total: 0 });
  };

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? null : curr));
    }, 4500);
  };

  useEffect(() => {
    if (
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1'
    ) {
      fetch('/api/network-info')
        .then((r) => r.json())
        .then((data) => {
          if (Array.isArray(data.ips) && data.ips.length > 0) {
            setLanIpHint(data.ips[0]);
          }
        })
        .catch(() => {});
    }
  }, []);

  useEffect(() => {
    getPoseLandmarker().catch(() => {});
  }, []);

  useEffect(() => {
    const socket = io({
      transports: ['websocket', 'polling'],
      reconnection: true,
    });
    socketRef.current = socket;

    const savedRoomId = sessionStorage.getItem('dgc_master_room_id') || undefined;

    socket.on('connect', () => {
      setConnectedToServer(true);
      socket.emit('register_master', { roomId: savedRoomId });
    });

    socket.on('disconnect', () => {
      setConnectedToServer(false);
      audioEngine.stopTensionBgm();
    });

    socket.on('master_registered', (state: RoomState) => {
      sessionStorage.setItem('dgc_master_room_id', state.roomId);
      setRoomState(state);
    });

    socket.on('room_state', (state: RoomState) => {
      remainingRef.current = state.remainingSeconds;
      setRoomState(state);
    });

    socket.on('room_expired', (payload: { message: string }) => {
      sessionStorage.removeItem('dgc_master_room_id');
      audioEngine.stopTensionBgm();
      clearLocalPhotoMemory();
      showToast(payload.message);
      socket.emit('register_master', {});
    });

    socket.on(
      'photo_count_updated',
      (payload: { photoCount: number; maxPhotos: number }) => {
        setRoomState((prev) => ({
          ...prev,
          photoCount: payload.photoCount,
          maxPhotos: payload.maxPhotos,
        }));
        audioEngine.playMasterSnapTick();
      }
    );

    socket.on('clear_client_memory', () => {
      clearLocalPhotoMemory();
    });

    socket.on('camera_disconnected_midgame', (payload: { message: string }) => {
      audioEngine.stopTensionBgm();
      clearLocalPhotoMemory();
      showToast(payload.message);
    });

    socket.on(
      'photos_received',
      async (payload: {
        roundNumber: number;
        photos: CapturedPhoto[];
        timedOut?: boolean;
      }) => {
        const incoming = Array.isArray(payload.photos) ? payload.photos : [];
        setPhotos(incoming);

        // 수신 완료 즉시 서버로 ACK 전송 -> 서버 RAM에 임시 보관된 사진 배열 즉시 완전 삭제 유도
        socket.emit('photos_received_ack', {
          roundNumber: payload.roundNumber,
          receivedCount: incoming.length,
        });

        if (incoming.length === 0) {
          setAnalyses({});
          setIsAnalyzing(false);
          setAnalysisProgress({ done: 0, total: 0 });
          if (payload.timedOut) {
            showToast('사진 수신 시간이 초과되었습니다.');
          }
          return;
        }

        setIsAnalyzing(true);
        setAnalysisProgress({ done: 0, total: incoming.length });
        const results = await analyzePhotosBatch(incoming, (done, total) => {
          setAnalysisProgress({ done, total });
        });
        setAnalyses(results);
        setIsAnalyzing(false);
      }
    );

    return () => {
      audioEngine.stopTensionBgm();
      clearLocalPhotoMemory();
      socket.disconnect();
    };
  }, []);

  useEffect(() => {
    const prevPhase = prevPhaseRef.current;
    const currPhase = roomState.phase;

    if (currPhase === 'countdown') {
      setIsRulesOpen(false);
      if (
        prevPhase !== 'countdown' ||
        prevCountdownRef.current !== roomState.countdownValue
      ) {
        audioEngine.playCountdownBeep(roomState.countdownValue);
      }
      prevCountdownRef.current = roomState.countdownValue;
    }

    if (prevPhase !== 'playing' && currPhase === 'playing') {
      audioEngine.playStartFanfare();
      // 매 라운드 시작 시 3종 BGM 중 랜덤 1곡 선택 재생 (직전 라운드 곡 제외 우선)
      const chosenTrack = audioEngine.startRandomTensionBgm(() => {
        if (remainingRef.current <= 5) return 2;
        if (remainingRef.current <= 10) return 1;
        return 0;
      });
      setCurrentBgmLabel(chosenTrack.label);
    }

    if (prevPhase === 'playing' && currPhase !== 'playing') {
      audioEngine.playRoundEndBuzzer();
      setCurrentBgmLabel('');
    }

    if (currPhase === 'lobby' || currPhase === 'ready' || currPhase === 'gallery') {
      audioEngine.stopTensionBgm();
      setCurrentBgmLabel('');
    }

    prevPhaseRef.current = currPhase;
  }, [roomState.phase, roomState.countdownValue]);

  const cameraJoinUrl = useMemo(() => {
    if (!roomState.roomId) return '';
    const origin = window.location.origin;
    return `${origin}/camera?room=${roomState.roomId}`;
  }, [roomState.roomId]);

  const handleToggleMute = () => {
    audioEngine.unlock();
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    audioEngine.setMuted(nextMuted);
    if (!nextMuted && volumePercent === 0) {
      setVolumePercent(70);
      audioEngine.setVolume(0.7);
    }
  };

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    audioEngine.unlock();
    const nextPercent = Number(e.target.value);
    setVolumePercent(nextPercent);
    setIsMuted(nextPercent === 0);
    audioEngine.setVolume(nextPercent / 100);
  };

  const handleAdjustDuration = (delta: number) => {
    audioEngine.unlock();
    const next = Math.max(10, Math.min(180, roomState.durationSeconds + delta));
    socketRef.current?.emit('set_duration', { durationSeconds: next });
  };

  const handlePrepareGame = () => {
    audioEngine.unlock();
    socketRef.current?.emit('prepare_game');
  };

  const handleBackToLobby = () => {
    audioEngine.unlock();
    socketRef.current?.emit('back_to_lobby');
  };

  const handleStartGame = () => {
    audioEngine.unlock();
    socketRef.current?.emit('start_game');
  };

  const handleForceFinish = () => {
    socketRef.current?.emit('force_finish_round');
  };

  const handleNextRound = () => {
    audioEngine.unlock();
    clearLocalPhotoMemory();
    socketRef.current?.emit('next_round');
  };

  const handleEndGame = () => {
    audioEngine.stopTensionBgm();
    clearLocalPhotoMemory();
    socketRef.current?.emit('end_game');
  };

  const handleKickCamera = () => {
    socketRef.current?.emit('kick_camera');
  };

  if (roomState.phase === 'gallery' && !isAnalyzing) {
    return (
      <PhotoGallery
        roundNumber={roomState.roundNumber}
        photos={photos}
        analyses={analyses}
        onNextRound={handleNextRound}
        onEndGame={handleEndGame}
      />
    );
  }

  const showLoadingScreen =
    roomState.phase === 'uploading' ||
    (roomState.phase === 'gallery' && isAnalyzing);

  const timeRatio =
    roomState.durationSeconds > 0
      ? (roomState.remainingSeconds / roomState.durationSeconds) * 100
      : 0;

  return (
    <div className="relative flex h-screen w-screen flex-col overflow-hidden bg-[radial-gradient(ellipse_at_top,_#1e293b_0%,_#0b1020_65%,_#060913_100%)] text-white">
      <div className="pointer-events-none absolute -top-28 -left-28 h-96 w-96 rounded-full bg-rose-600/15 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-28 -right-28 h-96 w-96 rounded-full bg-sky-500/15 blur-3xl" />

      {/* 상단 고정 상태 바 */}
      <header className="z-20 flex h-20 shrink-0 items-center justify-between px-6 xl:px-8 border-b border-white/10 bg-slate-950/55 backdrop-blur-md">
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-rose-500 to-amber-500 shadow-lg shadow-rose-500/30">
            <Camera className="h-7 w-7 text-white" />
          </div>
          <div>
            <h1 className="font-display text-3xl tracking-wide text-white leading-none">
              찍히면 안돼!
            </h1>
            <p className="text-xs font-semibold tracking-widest text-slate-400 uppercase mt-1">
              DON&apos;T GET CAUGHT · CLASSROOM EDITION
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 xl:gap-3">
          {/* 눈에 띄는 규칙 설명 버튼 */}
          <button
            type="button"
            onClick={() => setIsRulesOpen(true)}
            className="flex items-center gap-1.5 rounded-full border border-amber-400/60 bg-gradient-to-r from-amber-500/20 to-rose-500/20 px-4 py-2 text-sm font-extrabold text-amber-200 shadow-[0_0_20px_rgba(251,191,36,0.22)] hover:from-amber-500/35 hover:to-rose-500/35 hover:text-white active:scale-95 transition cursor-pointer"
          >
            <span>📖 규칙 설명</span>
          </button>

          {/* 서버 & 방 코드 뱃지 */}
          <div className="flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3.5 py-2 text-sm font-bold">
            <span
              className={`h-2.5 w-2.5 rounded-full ${
                connectedToServer ? 'bg-emerald-400' : 'bg-rose-500 animate-pulse'
              }`}
            />
            <span className="text-slate-300">교실 코드</span>
            <span className="font-mono text-base font-black text-amber-300 tracking-wider">
              {roomState.roomId || '----'}
            </span>
          </div>

          {/* 카메라 단말기 연결 상태 */}
          <div
            className={`flex items-center gap-2 rounded-full border px-3.5 py-2 text-sm font-bold ${
              roomState.cameraConnected
                ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200'
                : 'border-amber-400/40 bg-amber-500/10 text-amber-200'
            }`}
          >
            <Smartphone className="h-4 w-4" />
            <span>
              {roomState.cameraConnected
                ? '술래 카메라 연결됨 (1/1)'
                : '술래 카메라 대기 중 (0/1)'}
            </span>
          </div>

          {/* 실시간 볼륨 조절 컨트롤 (음소거 토글 + 0~100% 슬라이더) */}
          <div
            className="flex items-center gap-2.5 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 backdrop-blur"
            title="BGM 및 효과음 실시간 볼륨 조절"
          >
            <button
              type="button"
              onClick={handleToggleMute}
              className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-white/15 transition cursor-pointer"
              aria-label={isMuted ? '음소거 해제' : '음소거'}
              title={isMuted ? '소리 켜기' : '음소거'}
            >
              {isMuted || volumePercent === 0 ? (
                <VolumeX className="h-5 w-5 text-rose-400" />
              ) : volumePercent < 50 ? (
                <Volume1 className="h-5 w-5 text-sky-300" />
              ) : (
                <Volume2 className="h-5 w-5 text-sky-300" />
              )}
            </button>

            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={isMuted ? 0 : volumePercent}
              onChange={handleVolumeChange}
              aria-label="마스터 볼륨 조절"
              className="h-1.5 w-24 cursor-pointer appearance-none rounded-lg bg-slate-700 accent-sky-400"
            />

            <span className="w-9 text-right font-mono text-xs font-extrabold text-slate-200">
              {isMuted ? '0%' : `${volumePercent}%`}
            </span>
          </div>
        </div>
      </header>

      {/* 토스트 알림 */}
      {toastMessage && (
        <div className="z-40 fixed top-24 left-1/2 -translate-x-1/2 rounded-2xl border border-amber-400/50 bg-amber-950/90 px-6 py-3 text-base font-bold text-amber-100 shadow-2xl backdrop-blur">
          {toastMessage}
        </div>
      )}

      {/* 메인 콘텐츠 스테이지 */}
      <main className="relative z-10 flex flex-1 items-center justify-center overflow-hidden p-8">
        {/* ================= 1) 대기실 화면 (LOBBY) ================= */}
        {roomState.phase === 'lobby' && (
          <div className="grid h-full w-full max-w-6xl grid-cols-12 items-center gap-10">
            {/* 좌측: 대형 QR 코드 카드 */}
            <div className="col-span-6 flex flex-col items-center justify-center rounded-3xl border border-white/15 bg-slate-900/75 p-8 shadow-2xl backdrop-blur-lg">
              <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-sky-500/15 border border-sky-400/40 px-4 py-1.5 text-sm font-bold text-sky-200">
                <Smartphone className="h-4 w-4" />
                <span>술래 스마트폰 1대 전용 접속 QR</span>
              </div>

              <div className="relative rounded-3xl bg-white p-5 shadow-[0_0_45px_rgba(56,189,248,0.28)]">
                {cameraJoinUrl ? (
                  <QRCodeSVG
                    value={cameraJoinUrl}
                    size={280}
                    level="M"
                    includeMargin={false}
                  />
                ) : (
                  <div className="flex h-[280px] w-[280px] items-center justify-center text-slate-400 font-bold">
                    QR 생성 중...
                  </div>
                )}

                {roomState.cameraConnected && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center rounded-3xl bg-slate-950/88 p-6 text-center backdrop-blur-sm">
                    <CheckCircle2 className="h-16 w-16 text-emerald-400 mb-3" />
                    <p className="font-display text-2xl text-emerald-300">
                      술래 스마트폰 연결 완료!
                    </p>
                    <p className="mt-2 text-sm text-slate-300 leading-relaxed">
                      단 1대의 카메라 단말기만 허용되므로<br />
                      추가 스마트폰 접속은 자동 차단됩니다.
                    </p>
                    <button
                      type="button"
                      onClick={handleKickCamera}
                      className="mt-4 inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-xs font-bold text-slate-200 hover:bg-rose-500/30 hover:border-rose-400/50 transition cursor-pointer"
                    >
                      <UserX className="h-3.5 w-3.5" />
                      <span>다른 술래 스마트폰으로 교체</span>
                    </button>
                  </div>
                )}
              </div>

              <div className="mt-5 flex flex-col items-center gap-1.5 text-center">
                <p className="text-sm text-slate-300 font-medium">
                  스마트폰 카메라로 위 QR 코드를 스캔해 접속하세요
                </p>
                {cameraJoinUrl && (
                  <a
                    href={cameraJoinUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-mono text-sky-300/90 hover:text-sky-200 underline underline-offset-4"
                  >
                    <span>{cameraJoinUrl}</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
                {lanIpHint && (
                  <p className="mt-1 text-xs text-amber-300/85">
                    ※ 로컬 Wi-Fi 테스트 시 PC IP({lanIpHint}) 또는 Render HTTPS 주소를 사용하세요
                  </p>
                )}
              </div>
            </div>

            {/* 우측: 게임 규칙 + 제한 시간 설정 + 게임 준비 버튼 */}
            <div className="col-span-6 flex flex-col justify-between gap-6">
              <div>
                <div className="flex items-center justify-between gap-3 mb-3">
                  <div className="inline-flex items-center gap-2 rounded-full bg-rose-500/15 border border-rose-400/40 px-4 py-1 text-sm font-bold text-rose-200">
                    <Sparkles className="h-4 w-4" />
                    <span>교실 실시간 카메라 술래잡기</span>
                  </div>
                </div>

                <h2 className="font-display text-5xl leading-tight text-white">
                  술래 카메라에<br />
                  <span className="bg-gradient-to-r from-rose-400 via-amber-300 to-sky-300 bg-clip-text text-transparent">
                    전신이 찍히면 탈락!
                  </span>
                </h2>
                <p className="mt-3 text-lg text-slate-300 leading-relaxed">
                  제한 시간 동안 교실 곳곳에 몸을 숨기세요. 라운드가 끝나면 AI가
                  머리부터 발끝까지 전신이 찍힌 학생을 찾아냅니다!
                </p>
              </div>

              {/* 제한 시간 설정 컨트롤 */}
              <div className="rounded-3xl border border-white/15 bg-slate-900/70 p-6 backdrop-blur">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/20 text-amber-300">
                      <Clock className="h-6 w-6" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-slate-400">
                        라운드별 제한 시간
                      </p>
                      <p className="text-xs text-slate-500">
                        10초 단위로 조절 (최대 20장 촬영)
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-4">
                    <button
                      type="button"
                      onClick={() => handleAdjustDuration(-10)}
                      disabled={roomState.durationSeconds <= 10}
                      className="flex h-14 w-14 items-center justify-center rounded-2xl border border-white/15 bg-white/10 text-white hover:bg-white/20 disabled:opacity-30 transition cursor-pointer"
                      aria-label="10초 감소"
                    >
                      <Minus className="h-7 w-7" />
                    </button>
                    <div className="min-w-28 text-center">
                      <span className="font-display text-5xl text-amber-300">
                        {roomState.durationSeconds}
                      </span>
                      <span className="ml-1 text-xl font-bold text-slate-300">
                        초
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleAdjustDuration(10)}
                      disabled={roomState.durationSeconds >= 180}
                      className="flex h-14 w-14 items-center justify-center rounded-2xl border border-white/15 bg-white/10 text-white hover:bg-white/20 disabled:opacity-30 transition cursor-pointer"
                      aria-label="10초 증가"
                    >
                      <Plus className="h-7 w-7" />
                    </button>
                  </div>
                </div>
              </div>

              {/* 게임 준비 버튼 */}
              <button
                type="button"
                onClick={handlePrepareGame}
                disabled={!roomState.cameraConnected}
                className={`flex w-full items-center justify-center gap-3 rounded-3xl py-6 text-2xl font-black transition ${
                  roomState.cameraConnected
                    ? 'bg-gradient-to-r from-rose-500 via-pink-500 to-amber-500 text-white shadow-[0_14px_40px_rgba(244,63,94,0.45)] hover:brightness-110 active:scale-[0.98] cursor-pointer'
                    : 'bg-slate-800/80 text-slate-500 border border-white/10 cursor-not-allowed'
                }`}
              >
                <Play className="h-7 w-7 fill-current" />
                <span>
                  {roomState.cameraConnected
                    ? '게임 준비'
                    : '술래 스마트폰 연결 대기 중...'}
                </span>
              </button>
            </div>
          </div>
        )}

        {/* ================= 2) 게임 준비 화면 (READY) ================= */}
        {roomState.phase === 'ready' && (
          <div className="flex flex-col items-center justify-center text-center max-w-3xl">
            <div className="mb-6 inline-flex items-center gap-2.5 rounded-full border border-emerald-400/50 bg-emerald-500/15 px-6 py-2 text-lg font-extrabold text-emerald-200">
              <CheckCircle2 className="h-6 w-6 text-emerald-400" />
              <span>ROUND {roomState.roundNumber} · 연결 확인 완료</span>
            </div>

            <h2 className="font-display text-6xl md:text-7xl text-white drop-shadow-lg">
              술래가 준비되었습니다!
            </h2>

            <p className="mt-5 text-2xl text-slate-300">
              제한 시간{' '}
              <span className="font-black text-amber-300">
                {roomState.durationSeconds}초
              </span>{' '}
              · 최대 촬영{' '}
              <span className="font-black text-sky-300">
                {roomState.maxPhotos}장
              </span>
            </p>

            <div className="mt-8 flex items-center gap-4 rounded-2xl border border-white/10 bg-white/5 px-6 py-3 text-base text-slate-300">
              <ShieldAlert className="h-5 w-5 text-amber-300 shrink-0" />
              <span>
                시작 버튼을 누르면 3초 카운트다운 후 랜덤 긴장감 BGM과 함께 술래 카메라가 켜집니다!
              </span>
            </div>

            <div className="mt-12 flex items-center gap-5">
              <button
                type="button"
                onClick={handleBackToLobby}
                className="flex items-center gap-2 rounded-2xl border border-white/20 bg-white/5 px-7 py-5 text-xl font-bold text-slate-300 hover:bg-white/15 transition cursor-pointer"
              >
                <ArrowLeft className="h-6 w-6" />
                <span>대기실로</span>
              </button>

              <button
                type="button"
                onClick={handleStartGame}
                className="flex items-center gap-4 rounded-3xl bg-gradient-to-r from-rose-500 via-red-500 to-amber-500 px-16 py-6 text-3xl font-black text-white shadow-[0_16px_50px_rgba(244,63,94,0.55)] hover:brightness-110 active:scale-95 transition cursor-pointer"
              >
                <Play className="h-9 w-9 fill-current" />
                <span>게임 시작!</span>
              </button>
            </div>
          </div>
        )}

        {/* ================= 3-A) 3초 카운트다운 화면 ================= */}
        {roomState.phase === 'countdown' && (
          <div className="flex flex-col items-center justify-center text-center">
            <p className="font-display text-4xl text-amber-300 mb-6 tracking-wide">
              모두 숨으세요! 곧 촬영이 시작됩니다!
            </p>
            <div
              key={roomState.countdownValue}
              className="animate-countdown-pop flex h-72 w-72 items-center justify-center rounded-full border-8 border-rose-400/80 bg-gradient-to-br from-rose-600/35 to-amber-500/25 shadow-[0_0_90px_rgba(244,63,94,0.65)]"
            >
              <span className="font-display text-[170px] leading-none text-white drop-shadow-[0_10px_25px_rgba(0,0,0,0.5)]">
                {roomState.countdownValue}
              </span>
            </div>
          </div>
        )}

        {/* ================= 3-B) 게임 진행 화면 (PLAYING) ================= */}
        {roomState.phase === 'playing' && (
          <div className="flex h-full w-full max-w-5xl flex-col items-center justify-between py-4">
            <div className="flex flex-wrap items-center justify-center gap-3">
              <div className="flex items-center gap-3 rounded-full border border-rose-500/60 bg-rose-500/20 px-6 py-2 text-lg font-extrabold text-rose-200 animate-pulse">
                <span className="h-3 w-3 rounded-full bg-rose-500" />
                <span>ROUND {roomState.roundNumber} 진행 중 · 찍히지 마세요!</span>
              </div>

              {currentBgmLabel && (
                <div className="flex items-center gap-2 rounded-full border border-sky-400/40 bg-sky-500/15 px-4 py-2 text-sm font-bold text-sky-200">
                  <Music className="h-4 w-4 text-sky-300" />
                  <span>BGM: {currentBgmLabel}</span>
                </div>
              )}
            </div>

            <div className="grid w-full grid-cols-12 items-center gap-8 my-auto">
              <div className="col-span-7 flex flex-col items-center justify-center rounded-[2rem] border border-white/15 bg-slate-900/75 p-10 shadow-2xl">
                <span className="text-xl font-bold text-slate-400 tracking-wider uppercase">
                  남은 제한 시간
                </span>
                <div
                  className={`mt-2 font-display text-[150px] leading-none tracking-tight ${
                    roomState.remainingSeconds <= 5
                      ? 'text-rose-500 animate-urgent-pulse drop-shadow-[0_0_35px_rgba(244,63,94,0.75)]'
                      : roomState.remainingSeconds <= 10
                      ? 'text-amber-300'
                      : 'text-white'
                  }`}
                >
                  {roomState.remainingSeconds}
                  <span className="ml-2 text-5xl text-slate-400">초</span>
                </div>

                <div className="mt-8 h-5 w-full overflow-hidden rounded-full bg-slate-800 p-1">
                  <div
                    className={`h-full rounded-full transition-all duration-700 ease-linear ${
                      roomState.remainingSeconds <= 5
                        ? 'bg-gradient-to-r from-rose-600 to-red-400'
                        : roomState.remainingSeconds <= 10
                        ? 'bg-gradient-to-r from-amber-500 to-yellow-300'
                        : 'bg-gradient-to-r from-sky-500 to-emerald-400'
                    }`}
                    style={{ width: `${Math.max(0, Math.min(100, timeRatio))}%` }}
                  />
                </div>
              </div>

              <div className="col-span-5 flex flex-col items-center justify-center rounded-[2rem] border border-white/15 bg-slate-900/75 p-10 shadow-2xl">
                <span className="text-xl font-bold text-slate-400 tracking-wider uppercase">
                  현재 촬영된 사진
                </span>
                <div className="mt-4 flex items-baseline gap-2">
                  <span className="font-display text-[130px] leading-none text-sky-300 drop-shadow-[0_0_25px_rgba(56,189,248,0.45)]">
                    {roomState.photoCount}
                  </span>
                  <span className="font-display text-4xl text-slate-500">
                    / {roomState.maxPhotos}장
                  </span>
                </div>

                <div className="mt-8 grid w-full grid-cols-10 gap-1.5">
                  {Array.from({ length: roomState.maxPhotos }).map((_, i) => (
                    <div
                      key={i}
                      className={`h-3 rounded-sm transition-all ${
                        i < roomState.photoCount
                          ? 'bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.7)]'
                          : 'bg-slate-800'
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-center">
              <button
                type="button"
                onClick={handleForceFinish}
                className="flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-5 py-2.5 text-sm font-bold text-slate-300 hover:bg-rose-500/20 hover:border-rose-400/50 hover:text-rose-200 transition cursor-pointer"
              >
                <Square className="h-4 w-4 fill-current" />
                <span>라운드 지금 종료하고 사진 확인</span>
              </button>
            </div>
          </div>
        )}

        {/* ================= 4) 업로드 & AI 분석 로딩 화면 ================= */}
        {showLoadingScreen && (
          <div className="flex flex-col items-center justify-center text-center">
            <PhotographerAnimation />

            <h2 className="mt-4 font-display text-5xl text-white tracking-wide">
              사진 현상 및 AI 분석 중...
            </h2>

            <p className="mt-3 text-xl font-semibold text-sky-200">
              {isAnalyzing
                ? `MediaPipe AI가 전신 노출 여부를 분석하고 있습니다 (${analysisProgress.done} / ${analysisProgress.total}장)`
                : '술래 스마트폰에서 촬영한 사진들을 일괄 수신하고 있습니다...'}
            </p>

            <div className="mt-6 h-4 w-[420px] max-w-[85vw] overflow-hidden rounded-full border border-white/15 bg-slate-900 p-0.5">
              {isAnalyzing && analysisProgress.total > 0 ? (
                <div
                  className="h-full rounded-full bg-gradient-to-r from-rose-500 via-amber-400 to-sky-400 transition-all duration-300"
                  style={{
                    width: `${Math.round(
                      (analysisProgress.done / analysisProgress.total) * 100
                    )}%`,
                  }}
                />
              ) : (
                <div className="h-full w-2/3 animate-pulse rounded-full bg-gradient-to-r from-sky-500 via-indigo-400 to-rose-400" />
              )}
            </div>

            <p className="mt-4 text-sm text-slate-400">
              {roomState.endReason === 'limit_reached'
                ? '최대 20장 촬영 완료! 곧 결과 갤러리가 열립니다.'
                : '제한 시간 종료! 곧 결과 갤러리가 열립니다.'}
            </p>
          </div>
        )}
      </main>

      {/* 규칙 설명 모달 */}
      <RulesModal isOpen={isRulesOpen} onClose={() => setIsRulesOpen(false)} />
    </div>
  );
};
