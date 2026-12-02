export type GamePhase =
  | 'lobby'
  | 'ready'
  | 'countdown'
  | 'playing'
  | 'uploading'
  | 'gallery';

export type RoundEndReason = 'timeout' | 'limit_reached' | 'manual_stop' | null;

export interface RoomState {
  roomId: string;
  phase: GamePhase;
  roundNumber: number;
  durationSeconds: number;
  remainingSeconds: number;
  countdownValue: number;
  photoCount: number;
  maxPhotos: number;
  cameraConnected: boolean;
  endReason: RoundEndReason;
}

export interface CapturedPhoto {
  id: string;
  index: number;
  dataUrl: string;
  width: number;
  height: number;
  capturedAt: number;
}

export interface PoseLandmarkPoint {
  x: number;
  y: number;
  z: number;
  visibility?: number;
  presence?: number;
}

export interface AnalyzedPose {
  landmarks: PoseLandmarkPoint[];
  isFullBody: boolean;
  hasHead: boolean;
  hasFoot: boolean;
  headPoint?: PoseLandmarkPoint;
  footPoint?: PoseLandmarkPoint;
}

export interface PhotoAnalysisResult {
  photoId: string;
  hasFullBodyDetected: boolean;
  fullBodyCount: number;
  totalDetectedCount: number;
  poses: AnalyzedPose[];
  error?: string;
}
