import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  LogOut,
  Play,
  ZoomIn,
  ZoomOut,
  CameraOff,
} from 'lucide-react';
import type { CapturedPhoto, PhotoAnalysisResult } from '../types/game';
import { drawPoseSkeletons } from '../utils/poseAnalyzer';

interface PhotoGalleryProps {
  roundNumber: number;
  photos: CapturedPhoto[];
  analyses: Record<string, PhotoAnalysisResult>;
  onNextRound: () => void;
  onEndGame: () => void;
}

export const PhotoGallery: React.FC<PhotoGalleryProps> = ({
  roundNumber,
  photos,
  analyses,
  onNextRound,
  onEndGame,
}) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [showSkeleton, setShowSkeleton] = useState(true);
  const [isZoomed, setIsZoomed] = useState(false);
  const [zoomOrigin, setZoomOrigin] = useState<{ x: number; y: number }>({
    x: 50,
    y: 50,
  });
  const [imgNaturalSize, setImgNaturalSize] = useState<{ w: number; h: number }>({
    w: 1024,
    h: 768,
  });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  const safeIndex = Math.min(currentIndex, Math.max(0, photos.length - 1));
  const currentPhoto = photos[safeIndex];
  const currentAnalysis = currentPhoto ? analyses[currentPhoto.id] : undefined;

  // 사진이 바뀌면 확대 상태 초기화
  useEffect(() => {
    setIsZoomed(false);
    setZoomOrigin({ x: 50, y: 50 });
  }, [safeIndex, photos]);

  // 키보드 좌/우 화살표, S(뼈대 토글), ESC(확대 해제) 지원
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setCurrentIndex((prev) => (prev > 0 ? prev - 1 : prev));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setCurrentIndex((prev) => (prev < photos.length - 1 ? prev + 1 : prev));
      } else if (e.key === 'Escape') {
        setIsZoomed(false);
      } else if (e.key === 's' || e.key === 'S') {
        setShowSkeleton((prev) => !prev);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [photos.length]);

  // 뼈대(Skeleton) 오버레이 캔버스 렌더링
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    canvas.width = imgNaturalSize.w || 1024;
    canvas.height = imgNaturalSize.h || 768;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (showSkeleton && currentAnalysis) {
      drawPoseSkeletons(canvas, currentAnalysis);
    }
  }, [showSkeleton, currentAnalysis, imgNaturalSize]);

  const handleImageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    const relX = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const relY = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));

    if (isZoomed) {
      setIsZoomed(false);
    } else {
      setZoomOrigin({ x: relX, y: relY });
      setIsZoomed(true);
    }
  };

  const handleImageMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isZoomed || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    const relX = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const relY = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
    setZoomOrigin({ x: relX, y: relY });
  };

  const totalFullBodyPhotos = photos.filter(
    (p) => analyses[p.id]?.hasFullBodyDetected
  ).length;

  return (
    <div className="relative flex h-screen w-screen flex-col overflow-hidden bg-[#090d1a] text-white">
      {/* 상단 헤더 바 */}
      <header className="z-20 flex h-20 shrink-0 items-center justify-between border-b border-white/10 bg-slate-950/85 px-6 backdrop-blur-md">
        {/* 좌측: 라운드 및 카운터 */}
        <div className="flex items-center gap-4">
          <div className="rounded-2xl bg-indigo-500/20 border border-indigo-400/40 px-4 py-1.5 text-lg font-extrabold text-indigo-200">
            ROUND {roundNumber}
          </div>
          {photos.length > 0 && (
            <div className="text-xl font-bold text-slate-200">
              <span className="text-amber-300 text-2xl font-black">{safeIndex + 1}</span>
              <span className="mx-1.5 text-slate-500">/</span>
              <span>{photos.length}장</span>
            </div>
          )}
          {photos.length > 0 && (
            <div className="hidden lg:flex items-center gap-2 rounded-full bg-white/5 px-3.5 py-1 text-sm text-slate-300 border border-white/10">
              <span>전신 감지 사진:</span>
              <span
                className={
                  totalFullBodyPhotos > 0
                    ? 'font-extrabold text-rose-400'
                    : 'font-extrabold text-emerald-400'
                }
              >
                {totalFullBodyPhotos}장
              </span>
            </div>
          )}
        </div>

        {/* 중앙: AI 보조 판정 배지 */}
        <div className="flex items-center justify-center">
          {currentPhoto ? (
            currentAnalysis?.hasFullBodyDetected ? (
              <div className="flex items-center gap-2.5 rounded-full border-2 border-rose-400 bg-rose-600/95 px-6 py-2 text-lg md:text-xl font-black text-white shadow-[0_0_28px_rgba(244,63,94,0.6)]">
                <span>🚨 AI 보조 판정: 전신 감지됨 (탈락 유력)</span>
                {currentAnalysis.fullBodyCount > 1 && (
                  <span className="rounded-full bg-black/30 px-2.5 py-0.5 text-sm">
                    {currentAnalysis.fullBodyCount}명
                  </span>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-2.5 rounded-full border-2 border-emerald-400 bg-emerald-600/90 px-6 py-2 text-lg md:text-xl font-black text-white shadow-[0_0_24px_rgba(16,185,129,0.45)]">
                <span>✅ AI 보조 판정: 전신 미감지</span>
                {currentAnalysis && currentAnalysis.totalDetectedCount > 0 && (
                  <span className="rounded-full bg-black/25 px-2.5 py-0.5 text-xs font-bold text-emerald-100">
                    부분 감지 {currentAnalysis.totalDetectedCount}명
                  </span>
                )}
              </div>
            )
          ) : (
            <div className="rounded-full border border-slate-600 bg-slate-800/80 px-5 py-2 text-lg font-bold text-slate-300">
              촬영된 사진이 없습니다
            </div>
          )}
        </div>

        {/* 우측: 뼈대 토글 & 우측 상단 게임 종료 버튼 */}
        <div className="flex items-center gap-3">
          {currentPhoto && (
            <button
              type="button"
              onClick={() => setShowSkeleton((v) => !v)}
              className={`flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-bold transition cursor-pointer ${
                showSkeleton
                  ? 'border-sky-400/60 bg-sky-500/20 text-sky-200 hover:bg-sky-500/30'
                  : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/10'
              }`}
              title="단축키: S"
            >
              {showSkeleton ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
              <span>AI 뼈대 {showSkeleton ? 'ON' : 'OFF'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onEndGame}
            className="flex items-center gap-2 rounded-xl border border-rose-500/50 bg-rose-500/15 px-4 py-2.5 text-sm font-extrabold text-rose-200 hover:bg-rose-600 hover:text-white transition cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            <span>게임 종료</span>
          </button>
        </div>
      </header>

      {/* 중앙 풀스크린 사진 뷰포트 */}
      <main className="relative flex flex-1 items-center justify-center overflow-hidden px-20 py-4">
        {photos.length === 0 ? (
          <div className="flex flex-col items-center gap-5 text-center">
            <div className="flex h-28 w-28 items-center justify-center rounded-3xl bg-slate-800/80 border border-white/10">
              <CameraOff className="h-14 w-14 text-slate-400" />
            </div>
            <h2 className="font-display text-4xl text-white">
              이번 라운드에 촬영된 사진이 없습니다!
            </h2>
            <p className="text-lg text-slate-400">
              모두 완벽하게 숨었거나 셔터를 누르지 않았습니다. 다음 라운드를 시작해 보세요.
            </p>
          </div>
        ) : (
          <>
            {/* 좌측 화살표 버튼 */}
            <button
              type="button"
              onClick={() => setCurrentIndex((p) => Math.max(0, p - 1))}
              disabled={safeIndex === 0}
              aria-label="이전 사진"
              className="z-20 absolute left-5 top-1/2 -translate-y-1/2 flex h-16 w-16 items-center justify-center rounded-full border border-white/20 bg-slate-900/80 text-white shadow-xl backdrop-blur hover:bg-white/20 disabled:opacity-25 disabled:cursor-not-allowed transition cursor-pointer"
            >
              <ChevronLeft className="h-9 w-9" />
            </button>

            {/* 사진 + 스켈레톤 오버레이 스테이지 (클릭 확대 & 패닝 지원) */}
            <div className="relative flex h-full w-full items-center justify-center overflow-hidden">
              <div
                ref={stageRef}
                onClick={handleImageClick}
                onMouseMove={handleImageMouseMove}
                className={`relative inline-flex max-h-full max-w-full items-center justify-center overflow-hidden rounded-2xl border-2 shadow-[0_20px_60px_rgba(0,0,0,0.65)] ${
                  currentAnalysis?.hasFullBodyDetected
                    ? 'border-rose-500/80'
                    : 'border-white/15'
                } ${isZoomed ? 'cursor-zoom-out' : 'cursor-zoom-in'}`}
              >
                <div
                  className="relative flex items-center justify-center transition-transform duration-200 ease-out"
                  style={{
                    transformOrigin: `${zoomOrigin.x}% ${zoomOrigin.y}%`,
                    transform: isZoomed ? 'scale(2.6)' : 'scale(1)',
                  }}
                >
                  <img
                    src={currentPhoto.dataUrl}
                    alt={`라운드 ${roundNumber} 사진 ${safeIndex + 1}`}
                    onLoad={(e) => {
                      const el = e.currentTarget;
                      setImgNaturalSize({
                        w: el.naturalWidth || currentPhoto.width || 1024,
                        h: el.naturalHeight || currentPhoto.height || 768,
                      });
                    }}
                    draggable={false}
                    className="block max-h-[calc(100vh-195px)] max-w-[calc(100vw-180px)] w-auto h-auto object-contain select-none"
                  />

                  {/* 픽셀 정렬된 뼈대(Skeleton) 오버레이 캔버스 */}
                  <canvas
                    ref={canvasRef}
                    className="pointer-events-none absolute inset-0 h-full w-full"
                  />
                </div>

                {/* 좌측 하단 확대 가이드 뱃지 */}
                <div className="pointer-events-none absolute bottom-3 left-3 flex items-center gap-1.5 rounded-full bg-black/65 px-3.5 py-1.5 text-xs font-semibold text-slate-200 backdrop-blur">
                  {isZoomed ? (
                    <>
                      <ZoomOut className="h-3.5 w-3.5 text-amber-300" />
                      <span>클릭 또는 ESC로 축소 (마우스 이동으로 탐색)</span>
                    </>
                  ) : (
                    <>
                      <ZoomIn className="h-3.5 w-3.5 text-sky-300" />
                      <span>원하는 영역을 클릭하면 확대됩니다</span>
                    </>
                  )}
                </div>

                {/* 분석 에러 발생 시 조용한 참고 안내 */}
                {currentAnalysis?.error && (
                  <div className="pointer-events-none absolute bottom-3 right-3 rounded-full bg-amber-950/85 border border-amber-500/40 px-3 py-1 text-xs text-amber-200">
                    AI 분석 참고: {currentAnalysis.error}
                  </div>
                )}
              </div>
            </div>

            {/* 우측 화살표 버튼 */}
            <button
              type="button"
              onClick={() =>
                setCurrentIndex((p) => Math.min(photos.length - 1, p + 1))
              }
              disabled={safeIndex === photos.length - 1}
              aria-label="다음 사진"
              className="z-20 absolute right-5 top-1/2 -translate-y-1/2 flex h-16 w-16 items-center justify-center rounded-full border border-white/20 bg-slate-900/80 text-white shadow-xl backdrop-blur hover:bg-white/20 disabled:opacity-25 disabled:cursor-not-allowed transition cursor-pointer"
            >
              <ChevronRight className="h-9 w-9" />
            </button>
          </>
        )}
      </main>

      {/* 하단 컨트롤 바: 사진 인디케이터 + 다음 라운드 진행 버튼 */}
      <footer className="z-20 flex h-24 shrink-0 items-center justify-between gap-6 border-t border-white/10 bg-slate-950/90 px-8 backdrop-blur-md">
        {/* 좌측: 썸네일/점 슬라이드 네비게이션 */}
        <div className="flex flex-1 items-center gap-2 overflow-hidden">
          {photos.map((photo, idx) => {
            const isFull = analyses[photo.id]?.hasFullBodyDetected;
            const isActive = idx === safeIndex;
            return (
              <button
                key={photo.id}
                type="button"
                onClick={() => setCurrentIndex(idx)}
                className={`relative flex h-12 min-w-10 flex-1 max-w-14 items-center justify-center overflow-hidden rounded-xl border-2 transition cursor-pointer ${
                  isActive
                    ? 'border-amber-300 scale-105 shadow-[0_0_14px_rgba(252,211,77,0.55)]'
                    : isFull
                    ? 'border-rose-500/75 opacity-85 hover:opacity-100'
                    : 'border-white/15 opacity-60 hover:opacity-95'
                }`}
                title={`${idx + 1}번 사진 (${isFull ? '전신 감지됨' : '전신 미감지'})`}
              >
                <img
                  src={photo.dataUrl}
                  alt=""
                  className="h-full w-full object-cover"
                />
                <span
                  className={`absolute top-1 right-1 h-2.5 w-2.5 rounded-full ring-2 ring-black/60 ${
                    isFull ? 'bg-rose-500' : 'bg-emerald-400'
                  }`}
                />
                <span className="absolute bottom-0.5 left-1 text-[10px] font-black text-white drop-shadow">
                  {idx + 1}
                </span>
              </button>
            );
          })}
        </div>

        {/* 우측: 다음 라운드 진행 버튼 */}
        <button
          type="button"
          onClick={onNextRound}
          className="flex shrink-0 items-center gap-3 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 px-8 py-3.5 text-xl font-black text-white shadow-[0_10px_28px_rgba(16,185,129,0.4)] hover:from-emerald-400 hover:to-teal-400 active:scale-95 transition cursor-pointer"
        >
          <Play className="h-6 w-6 fill-current" />
          <span>다음 라운드 진행</span>
        </button>
      </footer>
    </div>
  );
};
