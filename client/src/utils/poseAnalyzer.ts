import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision';
import type {
  AnalyzedPose,
  CapturedPhoto,
  PhotoAnalysisResult,
  PoseLandmarkPoint,
} from '../types/game';

const WASM_ROOT =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/wasm';

const MODEL_CANDIDATES = [
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task',
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_heavy/float16/1/pose_landmarker_heavy.task',
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
];

// MediaPipe Pose 33 Landmarks 중 머리 및 하체 끝단 인덱스
// 머리: 코(0), 왼쪽 눈(2), 오른쪽 눈(5)
const HEAD_LANDMARK_INDICES = [0, 2, 5];
// 하체 끝단: 왼쪽 발목(27), 오른쪽 발목(28), 왼쪽 발뒤꿈치(29), 오른쪽 발뒤꿈치(30)
const FOOT_LANDMARK_INDICES = [27, 28, 29, 30];

// 전신 판정 관절 신뢰도 임계값
const JOINT_CONFIDENCE_THRESHOLD = 0.6;

// 뼈대(Skeleton) 연결 쌍
export const POSE_CONNECTIONS: Array<[number, number]> = [
  // 얼굴
  [0, 1], [1, 2], [2, 3], [3, 7],
  [0, 4], [4, 5], [5, 6], [6, 8],
  [9, 10],
  // 몸통
  [11, 12], [11, 23], [12, 24], [23, 24],
  // 왼팔
  [11, 13], [13, 15], [15, 17], [15, 19], [15, 21], [17, 19],
  // 오른팔
  [12, 14], [14, 16], [16, 18], [16, 20], [16, 22], [18, 20],
  // 왼다리
  [23, 25], [25, 27], [27, 29], [27, 31], [29, 31],
  // 오른다리
  [24, 26], [26, 28], [28, 30], [28, 32], [30, 32],
];

let landmarkerInstance: PoseLandmarker | null = null;
let initPromise: Promise<PoseLandmarker> | null = null;

function isInsideFrame(pt: PoseLandmarkPoint | undefined): pt is PoseLandmarkPoint {
  if (!pt) return false;
  return pt.x >= 0 && pt.x <= 1 && pt.y >= 0 && pt.y <= 1;
}

function meetsConfidence(pt: PoseLandmarkPoint | undefined): boolean {
  if (!pt) return false;
  const visibility = typeof pt.visibility === 'number' ? pt.visibility : 1;
  const presence = typeof pt.presence === 'number' ? pt.presence : 1;
  return (
    visibility >= JOINT_CONFIDENCE_THRESHOLD &&
    presence >= JOINT_CONFIDENCE_THRESHOLD
  );
}

/**
 * MediaPipe Pose Landmarker 초기화 (싱글톤, GPU 우선 -> CPU 자동 폴백)
 */
export async function getPoseLandmarker(): Promise<PoseLandmarker> {
  if (landmarkerInstance) return landmarkerInstance;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const vision = await FilesetResolver.forVisionTasks(WASM_ROOT);
    let lastError: unknown = null;

    for (const modelAssetPath of MODEL_CANDIDATES) {
      for (const delegate of ['GPU', 'CPU'] as const) {
        try {
          const instance = await PoseLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath,
              delegate,
            },
            runningMode: 'IMAGE',
            numPoses: 10,
            minPoseDetectionConfidence: 0.65,
            minPosePresenceConfidence: 0.65,
            minTrackingConfidence: 0.65,
            outputSegmentationMasks: false,
          });
          landmarkerInstance = instance;
          return instance;
        } catch (err) {
          lastError = err;
        }
      }
    }

    initPromise = null;
    throw lastError || new Error('MediaPipe Pose Landmarker 초기화에 실패했습니다.');
  })();

  return initPromise;
}

function loadImageElement(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('이미지 디코딩에 실패했습니다.'));
    img.src = dataUrl;
  });
}

/**
 * 단일 사진에 대해 다중 인물 포즈 추정 및 전신 노출 판정 수행
 */
export async function analyzePhotoPose(
  photo: CapturedPhoto
): Promise<PhotoAnalysisResult> {
  try {
    const landmarker = await getPoseLandmarker();
    const img = await loadImageElement(photo.dataUrl);
    const result = landmarker.detect(img);

    // 메모리 참조 즉시 정리
    img.src = '';

    const rawPoses = result.landmarks || [];
    const analyzedPoses: AnalyzedPose[] = rawPoses.map((landmarks) => {
      const points: PoseLandmarkPoint[] = landmarks.map((lm) => ({
        x: lm.x,
        y: lm.y,
        z: lm.z,
        visibility: lm.visibility,
        presence: (lm as unknown as { presence?: number }).presence,
      }));

      // 머리 관절(코/눈) 확인
      let headPoint: PoseLandmarkPoint | undefined;
      for (const idx of HEAD_LANDMARK_INDICES) {
        const pt = points[idx];
        if (isInsideFrame(pt) && meetsConfidence(pt)) {
          headPoint = pt;
          break;
        }
      }

      // 하체 끝단(발목/발뒤꿈치) 확인
      let footPoint: PoseLandmarkPoint | undefined;
      for (const idx of FOOT_LANDMARK_INDICES) {
        const pt = points[idx];
        if (isInsideFrame(pt) && meetsConfidence(pt)) {
          footPoint = pt;
          break;
        }
      }

      const hasHead = Boolean(headPoint);
      const hasFoot = Boolean(footPoint);
      const isFullBody = hasHead && hasFoot;

      return {
        landmarks: points,
        isFullBody,
        hasHead,
        hasFoot,
        headPoint,
        footPoint,
      };
    });

    const fullBodyCount = analyzedPoses.filter((p) => p.isFullBody).length;

    return {
      photoId: photo.id,
      hasFullBodyDetected: fullBodyCount > 0,
      fullBodyCount,
      totalDetectedCount: analyzedPoses.length,
      poses: analyzedPoses,
    };
  } catch (err) {
    return {
      photoId: photo.id,
      hasFullBodyDetected: false,
      fullBodyCount: 0,
      totalDetectedCount: 0,
      poses: [],
      error: err instanceof Error ? err.message : 'AI 포즈 분석 오류',
    };
  }
}

/**
 * 사진 배열을 순차적으로 AI 분석하며 진행률 콜백 제공
 */
export async function analyzePhotosBatch(
  photos: CapturedPhoto[],
  onProgress?: (completed: number, total: number) => void
): Promise<Record<string, PhotoAnalysisResult>> {
  const results: Record<string, PhotoAnalysisResult> = {};
  if (photos.length === 0) {
    onProgress?.(0, 0);
    return results;
  }

  // 먼저 모델 워밍업
  try {
    await getPoseLandmarker();
  } catch {
    // 개별 analyzePhotoPose에서 에러를 기록하고 갤러리 표시를 차단하지 않음
  }

  for (let i = 0; i < photos.length; i += 1) {
    const photo = photos[i];
    const res = await analyzePhotoPose(photo);
    results[photo.id] = res;
    onProgress?.(i + 1, photos.length);
    // 메인 스레드 애니메이션(SVG 루프)이 부드럽게 유지되도록 프레임 양보
    await new Promise((r) => window.requestAnimationFrame(() => r(undefined)));
  }

  return results;
}

/**
 * 캔버스 위에 감지된 인물들의 뼈대(Skeleton) 오버레이 렌더링
 */
export function drawPoseSkeletons(
  canvas: HTMLCanvasElement,
  analysis: PhotoAnalysisResult | undefined
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  if (!analysis || analysis.poses.length === 0) return;

  const lineWidth = Math.max(2.5, Math.min(w, h) * 0.0042);
  const jointRadius = Math.max(3.5, Math.min(w, h) * 0.0055);

  analysis.poses.forEach((pose) => {
    const isFull = pose.isFullBody;
    const strokeColor = isFull ? '#ff2d55' : '#38bdf8';
    const glowColor = isFull ? 'rgba(255, 45, 85, 0.55)' : 'rgba(56, 189, 248, 0.45)';
    const pointFill = isFull ? '#fff1f2' : '#e0f2fe';

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = lineWidth;
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = 10;

    // 뼈대 연결선 그리기
    for (const [startIdx, endIdx] of POSE_CONNECTIONS) {
      const p1 = pose.landmarks[startIdx];
      const p2 = pose.landmarks[endIdx];
      if (!p1 || !p2) continue;
      const v1 = p1.visibility ?? 1;
      const v2 = p2.visibility ?? 1;
      if (v1 < 0.45 || v2 < 0.45) continue;

      ctx.beginPath();
      ctx.moveTo(p1.x * w, p1.y * h);
      ctx.lineTo(p2.x * w, p2.y * h);
      ctx.stroke();
    }

    // 관절 포인트 그리기
    ctx.shadowBlur = 0;
    pose.landmarks.forEach((pt, idx) => {
      if ((pt.visibility ?? 1) < 0.45) return;
      const cx = pt.x * w;
      const cy = pt.y * h;

      const isKeyCheckJoint =
        HEAD_LANDMARK_INDICES.includes(idx) || FOOT_LANDMARK_INDICES.includes(idx);

      ctx.beginPath();
      ctx.arc(cx, cy, isKeyCheckJoint && isFull ? jointRadius * 1.45 : jointRadius, 0, Math.PI * 2);
      ctx.fillStyle = isKeyCheckJoint && isFull ? '#fde047' : pointFill;
      ctx.fill();
      ctx.lineWidth = Math.max(1.5, lineWidth * 0.55);
      ctx.strokeStyle = strokeColor;
      ctx.stroke();
    });

    // 전신 감지 인물의 머리 위에 상태 태그 표시
    const anchor = pose.headPoint || pose.landmarks[0];
    if (anchor) {
      const label = isFull ? '🚨 전신 감지' : '부분 노출';
      const fontSize = Math.max(13, Math.round(Math.min(w, h) * 0.024));
      ctx.font = `800 ${fontSize}px "Noto Sans KR", sans-serif`;
      const textWidth = ctx.measureText(label).width;
      const padX = fontSize * 0.65;
      const boxH = fontSize * 1.65;
      const boxW = textWidth + padX * 2;
      const bx = Math.max(8, Math.min(w - boxW - 8, anchor.x * w - boxW / 2));
      const by = Math.max(8, anchor.y * h - boxH - fontSize * 1.1);

      ctx.fillStyle = isFull ? 'rgba(225, 29, 72, 0.92)' : 'rgba(2, 132, 199, 0.86)';
      ctx.beginPath();
      ctx.roundRect(bx, by, boxW, boxH, 999);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, bx + padX, by + boxH / 2 + 1);
    }

    ctx.restore();
  });
}
