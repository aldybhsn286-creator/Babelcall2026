import { BeautyFilterPreset, VideoArOverlay, VideoFilterSettings } from '../shared/types';

export interface BeautyPresetOption {
  id: BeautyFilterPreset;
  label: string;
  description: string;
  cssFilter: string;
  softOverlayOpacity: number;
}

export interface ArOverlayOption {
  id: VideoArOverlay;
  label: string;
  emoji: string;
}

export const BEAUTY_PRESETS: BeautyPresetOption[] = [
  {
    id: 'off',
    label: 'Original',
    description: 'Unfiltered camera',
    cssFilter: 'none',
    softOverlayOpacity: 0,
  },
  {
    id: 'natural',
    label: 'Natural',
    description: 'Subtle lighting balance',
    cssFilter: 'brightness(1.06) contrast(1.04) saturate(1.07)',
    softOverlayOpacity: 0.08,
  },
  {
    id: 'glow',
    label: 'Glow',
    description: 'Smooth skin & night brightness',
    cssFilter: 'brightness(1.13) contrast(1.01) saturate(1.12) sepia(0.05)',
    softOverlayOpacity: 0.16,
  },
  {
    id: 'glam',
    label: 'Soft Glam',
    description: 'Warm tone & soft radiance',
    cssFilter: 'brightness(1.14) contrast(1.06) saturate(1.18) hue-rotate(-3deg)',
    softOverlayOpacity: 0.2,
  },
];

export const AR_OVERLAYS: ArOverlayOption[] = [
  { id: 'none', label: 'None', emoji: '⭕' },
  { id: 'glasses', label: 'Glasses', emoji: '👓' },
  { id: 'sunglasses', label: 'Shades', emoji: '🕶️' },
  { id: 'ears', label: 'Cat Ears', emoji: '🐱' },
  { id: 'crown', label: 'Crown', emoji: '👑' },
  { id: 'hearts', label: 'Hearts', emoji: '💖' },
  { id: 'blush', label: 'Blush', emoji: '🌸' },
  { id: 'sparkles', label: 'Sparkles', emoji: '✨' },
];

export function getBeautyPreset(id: BeautyFilterPreset): BeautyPresetOption {
  return BEAUTY_PRESETS.find((p) => p.id === id) ?? BEAUTY_PRESETS[0];
}

interface Pt {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
}

interface FaceAnchor {
  cx: number;
  cy: number;
  width: number;
  height: number;
  rollRad: number;
  leftEye: Pt;
  rightEye: Pt;
  noseBridge: Pt;
  foreheadTop: Pt;
  leftCheek: Pt;
  rightCheek: Pt;
  chin: Pt;
  detected: boolean;
}

const DEFAULT_FACE_ANCHOR: FaceAnchor = {
  cx: 0.5,
  cy: 0.44,
  width: 0.34,
  height: 0.44,
  rollRad: 0,
  leftEye: { x: 0.42, y: 0.4 },
  rightEye: { x: 0.58, y: 0.4 },
  noseBridge: { x: 0.5, y: 0.43 },
  foreheadTop: { x: 0.5, y: 0.23 },
  leftCheek: { x: 0.39, y: 0.49 },
  rightCheek: { x: 0.61, y: 0.49 },
  chin: { x: 0.5, y: 0.64 },
  detected: false,
};

interface NormalizedLandmark {
  x: number;
  y: number;
  z?: number;
}

interface MediaPipeLandmarker {
  detectForVideo: (
    video: HTMLVideoElement,
    timestampMs: number
  ) => { faceLandmarks?: NormalizedLandmark[][] };
  close?: () => void;
}

interface DetectedFaceBox {
  boundingBox: { x: number; y: number; width: number; height: number };
}

interface BrowserFaceDetector {
  detect: (input: HTMLVideoElement) => Promise<DetectedFaceBox[]>;
}

let cachedLandmarkerPromise: Promise<MediaPipeLandmarker | null> | null = null;

/**
 * Loads MediaPipe Face Landmarker lazily from CDN so we get precise 478-point
 * facial landmark tracking (eyes, nose bridge, cheeks, forehead, chin, head tilt)
 * without inflating the Capacitor APK bundle. Falls back gracefully to native
 * FaceDetector if offline or blocked.
 */
function loadMediaPipeFaceLandmarker(): Promise<MediaPipeLandmarker | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (cachedLandmarkerPromise) return cachedLandmarkerPromise;

  cachedLandmarkerPromise = (async () => {
    try {
      const visionUrl = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs';
      const vision = (await import(/* @vite-ignore */ visionUrl)) as {
        FilesetResolver: {
          forVisionTasks: (basePath: string) => Promise<unknown>;
        };
        FaceLandmarker: {
          createFromOptions: (
            fileset: unknown,
            opts: Record<string, unknown>
          ) => Promise<MediaPipeLandmarker>;
        };
      };
      const filesetResolver = await vision.FilesetResolver.forVisionTasks(
        'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm'
      );
      const landmarker = await vision.FaceLandmarker.createFromOptions(filesetResolver, {
        baseOptions: {
          modelAssetPath:
            'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
          delegate: 'GPU',
        },
        runningMode: 'VIDEO',
        numFaces: 1,
        minFaceDetectionConfidence: 0.45,
        minFacePresenceConfidence: 0.45,
        minTrackingConfidence: 0.45,
      });
      return landmarker;
    } catch {
      // Try CPU delegate once on older Android WebViews without WebGL/GPU delegate
      try {
        const visionUrl = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs';
        const vision = (await import(/* @vite-ignore */ visionUrl)) as {
          FilesetResolver: { forVisionTasks: (basePath: string) => Promise<unknown> };
          FaceLandmarker: {
            createFromOptions: (
              fileset: unknown,
              opts: Record<string, unknown>
            ) => Promise<MediaPipeLandmarker>;
          };
        };
        const filesetResolver = await vision.FilesetResolver.forVisionTasks(
          'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm'
        );
        return await vision.FaceLandmarker.createFromOptions(filesetResolver, {
          baseOptions: {
            modelAssetPath:
              'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
            delegate: 'CPU',
          },
          runningMode: 'VIDEO',
          numFaces: 1,
          minFaceDetectionConfidence: 0.45,
        });
      } catch {
        return null;
      }
    }
  })();

  return cachedLandmarkerPromise;
}

function createFaceDetector(): BrowserFaceDetector | null {
  if (typeof window === 'undefined') return null;
  const Ctor = (
    window as unknown as {
      FaceDetector?: new (opts?: { fastMode?: boolean; maxDetectedFaces?: number }) => BrowserFaceDetector;
    }
  ).FaceDetector;
  if (typeof Ctor !== 'function') return null;
  try {
    return new Ctor({ fastMode: true, maxDetectedFaces: 1 });
  } catch {
    return null;
  }
}

function lerpPt(a: Pt, b: Pt, t: number): Pt {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

function smoothAnchor(prev: FaceAnchor, next: FaceAnchor, alpha = 0.62): FaceAnchor {
  if (!prev.detected) return next;
  return {
    cx: prev.cx + (next.cx - prev.cx) * alpha,
    cy: prev.cy + (next.cy - prev.cy) * alpha,
    width: prev.width + (next.width - prev.width) * alpha,
    height: prev.height + (next.height - prev.height) * alpha,
    rollRad: prev.rollRad + (next.rollRad - prev.rollRad) * alpha,
    leftEye: lerpPt(prev.leftEye, next.leftEye, alpha),
    rightEye: lerpPt(prev.rightEye, next.rightEye, alpha),
    noseBridge: lerpPt(prev.noseBridge, next.noseBridge, alpha),
    foreheadTop: lerpPt(prev.foreheadTop, next.foreheadTop, alpha),
    leftCheek: lerpPt(prev.leftCheek, next.leftCheek, alpha),
    rightCheek: lerpPt(prev.rightCheek, next.rightCheek, alpha),
    chin: lerpPt(prev.chin, next.chin, alpha),
    detected: true,
  };
}

function extractAnchorFromLandmarks(lm: NormalizedLandmark[]): FaceAnchor | null {
  if (!lm || lm.length < 360) return null;
  // MediaPipe 468/478 landmark indices:
  // 33 & 133 = left eye outer/inner, 263 & 362 = right eye outer/inner
  // 168 = nose bridge, 10 = forehead top, 152 = chin, 234 = left temple, 454 = right temple
  // 50 = left cheek, 280 = right cheek
  const lOuter = lm[33];
  const lInner = lm[133];
  const rInner = lm[362];
  const rOuter = lm[263];
  const nose = lm[168];
  const top = lm[10];
  const chin = lm[152];
  const lSide = lm[234];
  const rSide = lm[454];
  const lCheek = lm[50];
  const rCheek = lm[280];

  const leftEye = { x: (lOuter.x + lInner.x) / 2, y: (lOuter.y + lInner.y) / 2 };
  const rightEye = { x: (rOuter.x + rInner.x) / 2, y: (rOuter.y + rInner.y) / 2 };
  const width = Math.max(0.08, Math.hypot(rSide.x - lSide.x, rSide.y - lSide.y));
  const height = Math.max(0.1, Math.hypot(chin.x - top.x, chin.y - top.y));
  const rollRad = Math.atan2(rightEye.y - leftEye.y, rightEye.x - leftEye.x);

  return {
    cx: (lSide.x + rSide.x) / 2,
    cy: (top.y + chin.y) / 2,
    width,
    height,
    rollRad,
    leftEye,
    rightEye,
    noseBridge: { x: nose.x, y: nose.y },
    foreheadTop: { x: top.x, y: top.y },
    leftCheek: { x: lCheek.x, y: lCheek.y },
    rightCheek: { x: rCheek.x, y: rCheek.y },
    chin: { x: chin.x, y: chin.y },
    detected: true,
  };
}

function drawArOverlayOnCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  overlay: VideoArOverlay,
  anchor: FaceAnchor,
  timeMs: number
) {
  if (overlay === 'none') return;

  const fw = anchor.width * w;
  const fh = anchor.height * h;
  const eyeLeft = { x: anchor.leftEye.x * w, y: anchor.leftEye.y * h };
  const eyeRight = { x: anchor.rightEye.x * w, y: anchor.rightEye.y * h };
  const eyeMid = { x: (eyeLeft.x + eyeRight.x) / 2, y: (eyeLeft.y + eyeRight.y) / 2 };
  const eyeDist = Math.max(fw * 0.28, Math.hypot(eyeRight.x - eyeLeft.x, eyeRight.y - eyeLeft.y));
  const forehead = { x: anchor.foreheadTop.x * w, y: anchor.foreheadTop.y * h };
  const leftCheek = { x: anchor.leftCheek.x * w, y: anchor.leftCheek.y * h };
  const rightCheek = { x: anchor.rightCheek.x * w, y: anchor.rightCheek.y * h };
  const roll = anchor.rollRad;

  ctx.save();

  if (overlay === 'glasses' || overlay === 'sunglasses') {
    const isSun = overlay === 'sunglasses';
    ctx.translate(eyeMid.x, eyeMid.y);
    ctx.rotate(roll);

    const lensW = eyeDist * 0.88;
    const lensH = lensW * (isSun ? 0.62 : 0.64);
    const gap = eyeDist * 0.2;
    const frameW = Math.max(2.2, w * 0.0052);

    ctx.lineWidth = frameW;
    ctx.strokeStyle = isSun ? '#E2E8F0' : '#1E293B';

    for (const side of [-1, 1]) {
      const startX = side === -1 ? -(gap / 2 + lensW) : gap / 2;
      const y = -lensH / 2;

      const grad = ctx.createLinearGradient(startX, y, startX + lensW, y + lensH);
      if (isSun) {
        grad.addColorStop(0, 'rgba(15, 23, 42, 0.96)');
        grad.addColorStop(0.55, 'rgba(30, 41, 59, 0.9)');
        grad.addColorStop(1, 'rgba(2, 6, 23, 0.96)');
      } else {
        grad.addColorStop(0, 'rgba(56, 189, 248, 0.2)');
        grad.addColorStop(1, 'rgba(0, 168, 132, 0.26)');
      }

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(startX, y, lensW, lensH, [lensH * 0.24, lensH * 0.24, lensH * 0.45, lensH * 0.45]);
      ctx.fill();
      ctx.stroke();

      // Gloss highlight strip
      ctx.fillStyle = isSun ? 'rgba(125, 211, 252, 0.34)' : 'rgba(255, 255, 255, 0.26)';
      ctx.beginPath();
      ctx.moveTo(startX + lensW * 0.16, y + frameW);
      ctx.lineTo(startX + lensW * 0.36, y + frameW);
      ctx.lineTo(startX + lensW * 0.2, y + lensH - frameW);
      ctx.lineTo(startX + lensW * 0.08, y + lensH - frameW);
      ctx.closePath();
      ctx.fill();

      // Temple arm
      ctx.beginPath();
      const armX = side === -1 ? startX : startX + lensW;
      ctx.moveTo(armX, -lensH * 0.22);
      ctx.lineTo(armX + side * (lensW * 0.24), -lensH * 0.32);
      ctx.stroke();
    }

    // Bridge
    ctx.beginPath();
    ctx.moveTo(-gap / 2, -lensH * 0.16);
    ctx.quadraticCurveTo(0, -lensH * 0.34, gap / 2, -lensH * 0.16);
    ctx.stroke();
  } else if (overlay === 'blush') {
    const rx = fw * 0.16;
    const ry = fh * 0.085;
    for (const pt of [leftCheek, rightCheek]) {
      const grad = ctx.createRadialGradient(pt.x, pt.y, rx * 0.1, pt.x, pt.y, rx);
      grad.addColorStop(0, 'rgba(251, 113, 133, 0.52)');
      grad.addColorStop(0.55, 'rgba(244, 114, 182, 0.22)');
      grad.addColorStop(1, 'rgba(251, 113, 133, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(pt.x, pt.y, rx, ry, roll, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (overlay === 'ears') {
    // Anchored directly to forehead top and rotated with head roll
    ctx.translate(forehead.x, forehead.y);
    ctx.rotate(roll);

    const earOffsetX = fw * 0.33;
    const earW = fw * 0.28;
    const earH = fh * 0.3;
    const baseY = fh * 0.04;

    for (const side of [-1, 1]) {
      const ex = side * earOffsetX;
      // Soft shadow base
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath();
      ctx.ellipse(ex, baseY, earW * 0.5, earH * 0.14, 0, 0, Math.PI * 2);
      ctx.fill();

      // Outer velvet ear
      ctx.fillStyle = '#1E293B';
      ctx.strokeStyle = '#F9A8D4';
      ctx.lineWidth = Math.max(2, w * 0.004);
      ctx.beginPath();
      ctx.moveTo(ex - side * earW * 0.52, baseY);
      ctx.quadraticCurveTo(ex + side * earW * 0.12, baseY - earH * 1.12, ex + side * earW * 0.52, baseY - earH * 0.08);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Inner pink ear gradient
      const innerGrad = ctx.createLinearGradient(ex, baseY - earH * 0.72, ex, baseY);
      innerGrad.addColorStop(0, '#FDA4AF');
      innerGrad.addColorStop(1, '#EC4899');
      ctx.fillStyle = innerGrad;
      ctx.beginPath();
      ctx.moveTo(ex - side * earW * 0.26, baseY - earH * 0.08);
      ctx.quadraticCurveTo(ex + side * earW * 0.1, baseY - earH * 0.74, ex + side * earW * 0.28, baseY - earH * 0.14);
      ctx.closePath();
      ctx.fill();
    }
  } else if (overlay === 'crown') {
    ctx.translate(forehead.x, forehead.y);
    ctx.rotate(roll);

    const crownW = fw * 0.72;
    const crownH = fh * 0.28;
    const baseY = fh * 0.04;

    const goldGrad = ctx.createLinearGradient(-crownW / 2, baseY - crownH, crownW / 2, baseY);
    goldGrad.addColorStop(0, '#FEF08A');
    goldGrad.addColorStop(0.5, '#FACC15');
    goldGrad.addColorStop(1, '#CA8A04');

    ctx.fillStyle = goldGrad;
    ctx.strokeStyle = '#A16207';
    ctx.lineWidth = Math.max(2, w * 0.0042);
    ctx.beginPath();
    ctx.moveTo(-crownW * 0.48, baseY);
    ctx.lineTo(-crownW * 0.54, baseY - crownH * 0.78);
    ctx.lineTo(-crownW * 0.24, baseY - crownH * 0.34);
    ctx.lineTo(0, baseY - crownH * 1.05);
    ctx.lineTo(crownW * 0.24, baseY - crownH * 0.34);
    ctx.lineTo(crownW * 0.54, baseY - crownH * 0.78);
    ctx.lineTo(crownW * 0.48, baseY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Jewels
    const jewels = [
      { x: 0, y: baseY - crownH * 0.28, c: '#F43F5E' },
      { x: -crownW * 0.28, y: baseY - crownH * 0.22, c: '#38BDF8' },
      { x: crownW * 0.28, y: baseY - crownH * 0.22, c: '#34D399' },
    ];
    for (const j of jewels) {
      ctx.fillStyle = j.c;
      ctx.beginPath();
      ctx.arc(j.x, j.y, Math.max(3, crownH * 0.11), 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (overlay === 'hearts') {
    const cx = anchor.cx * w;
    const cy = anchor.cy * h;
    const hearts = [
      { x: cx - fw * 0.56, y: forehead.y - fh * 0.08, s: 1.0, phase: 0 },
      { x: cx + fw * 0.56, y: forehead.y - fh * 0.04, s: 0.9, phase: 1.4 },
      { x: cx - fw * 0.35, y: forehead.y - fh * 0.28, s: 0.72, phase: 2.6 },
      { x: cx + fw * 0.36, y: forehead.y - fh * 0.24, s: 0.78, phase: 3.8 },
    ];
    for (const hp of hearts) {
      const floatY = Math.sin(timeMs / 400 + hp.phase) * (fh * 0.04);
      const r = Math.max(8, fw * 0.085) * hp.s;
      const x = hp.x;
      const y = hp.y + floatY;
      ctx.fillStyle = hp.phase % 2 === 0 ? '#FB7185' : '#F43F5E';
      ctx.beginPath();
      ctx.moveTo(x, y + r * 0.5);
      ctx.bezierCurveTo(x - r * 1.1, y - r * 0.2, x - r * 0.6, y - r * 1.0, x, y - r * 0.32);
      ctx.bezierCurveTo(x + r * 0.6, y - r * 1.0, x + r * 1.1, y - r * 0.2, x, y + r * 0.5);
      ctx.closePath();
      ctx.fill();
    }
    void cy;
  } else if (overlay === 'sparkles') {
    const cx = anchor.cx * w;
    const cy = anchor.cy * h;
    const pts = [
      { x: cx - fw * 0.55, y: forehead.y - fh * 0.02, s: 1 },
      { x: cx + fw * 0.58, y: forehead.y + fh * 0.02, s: 0.85 },
      { x: leftCheek.x - fw * 0.22, y: leftCheek.y, s: 0.68 },
      { x: rightCheek.x + fw * 0.22, y: rightCheek.y, s: 0.82 },
    ];
    pts.forEach((p, idx) => {
      const pulse = 0.72 + 0.32 * Math.sin(timeMs / 250 + idx * 1.4);
      const r = Math.max(6, fw * 0.07) * p.s * pulse;
      ctx.fillStyle = idx % 2 === 0 ? '#FEF08A' : '#6EE7B7';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - r);
      ctx.lineTo(p.x + r * 0.28, p.y - r * 0.28);
      ctx.lineTo(p.x + r, p.y);
      ctx.lineTo(p.x + r * 0.28, p.y + r * 0.28);
      ctx.lineTo(p.x, p.y + r);
      ctx.lineTo(p.x - r * 0.28, p.y + r * 0.28);
      ctx.lineTo(p.x - r, p.y);
      ctx.lineTo(p.x - r * 0.28, p.y - r * 0.28);
      ctx.closePath();
      ctx.fill();
    });
    void cy;
  }

  ctx.restore();
}

/**
 * Real-time Canvas + MediaPipe Face Landmarker video filter pipeline.
 * Tracks actual facial landmarks (eyes, nose bridge, forehead, cheeks, head tilt)
 * and renders filtered/AR frames into a WebRTC outbound MediaStreamTrack so the
 * remote peer sees crisp, accurately aligned filters.
 */
export class OutgoingVideoFilterPipeline {
  private video: HTMLVideoElement | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private rafId: number | null = null;
  private outputStream: MediaStream | null = null;
  private settings: VideoFilterSettings = {
    preset: 'off',
    arOverlay: 'none',
    zoom: 1,
    maxFpsMode: false,
  };
  private detector: BrowserFaceDetector | null = null;
  private landmarker: MediaPipeLandmarker | null = null;
  private lastDetectAt = 0;
  private lastRenderAt = 0;
  private faceAnchor: FaceAnchor = { ...DEFAULT_FACE_ANCHOR };

  public start(sourceTrack: MediaStreamTrack, settings: VideoFilterSettings): MediaStreamTrack | null {
    this.dispose();
    this.settings = { ...settings };

    const effectivePreset =
      settings.preset !== 'off' ? settings.preset : settings.beauty || 'off';
    const isNoOp =
      settings.maxFpsMode ||
      (effectivePreset === 'off' &&
        settings.arOverlay === 'none' &&
        settings.zoom <= 1.01);
    if (isNoOp || typeof document === 'undefined') {
      return null;
    }

    const canvas = document.createElement('canvas');
    if (typeof canvas.captureStream !== 'function') {
      return null;
    }

    const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
    if (!ctx) return null;

    const trackSettings = sourceTrack.getSettings();
    canvas.width =
      trackSettings.width && trackSettings.width > 0 ? Math.min(trackSettings.width, 640) : 480;
    canvas.height =
      trackSettings.height && trackSettings.height > 0 ? Math.min(trackSettings.height, 480) : 360;

    const video = document.createElement('video');
    video.srcObject = new MediaStream([sourceTrack]);
    video.muted = true;
    video.playsInline = true;
    void video.play().catch(() => {});

    this.video = video;
    this.canvas = canvas;
    this.ctx = ctx;
    this.detector = settings.arOverlay !== 'none' ? createFaceDetector() : null;
    this.lastDetectAt = 0;
    this.lastRenderAt = 0;

    if (settings.arOverlay !== 'none') {
      void loadMediaPipeFaceLandmarker().then((lm) => {
        if (this.video) this.landmarker = lm;
      });
    }

    const renderFrame = (now: number) => {
      if (!this.video || !this.canvas || !this.ctx) return;
      const minIntervalMs = this.settings.lowFpsMode ? 76 : 42; // ~13 FPS eco or ~24 FPS smooth
      if (now - this.lastRenderAt < minIntervalMs) {
        this.rafId = requestAnimationFrame(renderFrame);
        return;
      }
      this.lastRenderAt = now;

      if (this.video.readyState >= 2) {
        const vw = this.video.videoWidth || this.canvas.width;
        const vh = this.video.videoHeight || this.canvas.height;
        const targetMaxW = 640;
        const targetMaxH = 480;
        const scale = Math.min(1, targetMaxW / vw, targetMaxH / vh);
        const cw = Math.max(2, Math.round(vw * scale));
        const ch = Math.max(2, Math.round(vh * scale));
        if (this.canvas.width !== cw || this.canvas.height !== ch) {
          this.canvas.width = cw;
          this.canvas.height = ch;
        }

        const zoom = Math.min(1.45, Math.max(1, this.settings.zoom));
        const cropW = vw / zoom;
        const cropH = vh / zoom;
        const sx = (vw - cropW) / 2;
        const sy = (vh - cropH) / 2;

        // Track face landmarks using MediaPipe (primary) or FaceDetector (fallback)
        const detectInterval = this.settings.lowFpsMode ? 120 : 48;
        if (this.settings.arOverlay !== 'none' && now - this.lastDetectAt > detectInterval) {
          this.lastDetectAt = now;
          if (this.landmarker) {
            try {
              const result = this.landmarker.detectForVideo(this.video, now);
              const lm = result.faceLandmarks?.[0];
              if (lm) {
                const rawAnchor = extractAnchorFromLandmarks(lm);
                if (rawAnchor) {
                  // Adjust landmarks for active digital zoom crop
                  const remap = (p: Pt): Pt => ({
                    x: (p.x * vw - sx) / cropW,
                    y: (p.y * vh - sy) / cropH,
                  });
                  const mapped: FaceAnchor = {
                    cx: (rawAnchor.cx * vw - sx) / cropW,
                    cy: (rawAnchor.cy * vh - sy) / cropH,
                    width: rawAnchor.width * zoom,
                    height: rawAnchor.height * zoom,
                    rollRad: rawAnchor.rollRad,
                    leftEye: remap(rawAnchor.leftEye),
                    rightEye: remap(rawAnchor.rightEye),
                    noseBridge: remap(rawAnchor.noseBridge),
                    foreheadTop: remap(rawAnchor.foreheadTop),
                    leftCheek: remap(rawAnchor.leftCheek),
                    rightCheek: remap(rawAnchor.rightCheek),
                    chin: remap(rawAnchor.chin),
                    detected: true,
                  };
                  this.faceAnchor = smoothAnchor(this.faceAnchor, mapped, 0.65);
                }
              }
            } catch {
              // Ignore transient MediaPipe frame error
            }
          } else if (this.detector) {
            void this.detector
              .detect(this.video)
              .then((faces) => {
                if (faces && faces.length > 0 && vw > 0 && vh > 0) {
                  const b = faces[0].boundingBox;
                  const bx = (b.x - sx) / cropW;
                  const by = (b.y - sy) / cropH;
                  const bw = b.width / cropW;
                  const bh = b.height / cropH;
                  const cx = bx + bw / 2;
                  const cy = by + bh / 2;
                  this.faceAnchor = smoothAnchor(this.faceAnchor, {
                    cx,
                    cy,
                    width: bw,
                    height: bh,
                    rollRad: 0,
                    leftEye: { x: cx - bw * 0.2, y: cy - bh * 0.1 },
                    rightEye: { x: cx + bw * 0.2, y: cy - bh * 0.1 },
                    noseBridge: { x: cx, y: cy - bh * 0.04 },
                    foreheadTop: { x: cx, y: by },
                    leftCheek: { x: cx - bw * 0.28, y: cy + bh * 0.12 },
                    rightCheek: { x: cx + bw * 0.28, y: cy + bh * 0.12 },
                    chin: { x: cx, y: by + bh },
                    detected: true,
                  });
                }
              })
              .catch(() => {});
          }
        }

        const effectivePreset =
          this.settings.preset !== 'off'
            ? this.settings.preset
            : this.settings.beauty || 'off';
        const opt = getBeautyPreset(effectivePreset);
        this.ctx.filter = opt.cssFilter === 'none' ? 'none' : opt.cssFilter;
        this.ctx.drawImage(this.video, sx, sy, cropW, cropH, 0, 0, cw, ch);

        const softAlpha = opt.softOverlayOpacity;
        if (softAlpha > 0) {
          this.ctx.filter = 'blur(2.2px)';
          this.ctx.globalAlpha = softAlpha;
          this.ctx.drawImage(this.video, sx, sy, cropW, cropH, 0, 0, cw, ch);
          this.ctx.globalAlpha = 1;
          this.ctx.filter = 'none';
        }

        if (this.settings.arOverlay !== 'none') {
          drawArOverlayOnCanvas(this.ctx, cw, ch, this.settings.arOverlay, this.faceAnchor, now);
        }
      }
      this.rafId = requestAnimationFrame(renderFrame);
    };

    try {
      this.outputStream = canvas.captureStream(settings.lowFpsMode ? 13 : 24);
      const track = this.outputStream.getVideoTracks()[0];
      if (!track) {
        this.dispose();
        return null;
      }
      this.rafId = requestAnimationFrame(renderFrame);
      return track;
    } catch {
      this.dispose();
      return null;
    }
  }

  public updateSettings(next: VideoFilterSettings): void {
    this.settings = { ...next };
    if (next.arOverlay !== 'none') {
      if (!this.detector) this.detector = createFaceDetector();
      if (!this.landmarker) {
        void loadMediaPipeFaceLandmarker().then((lm) => {
          if (this.video) this.landmarker = lm;
        });
      }
    }
  }

  public dispose(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.outputStream) {
      for (const t of this.outputStream.getTracks()) {
        t.stop();
      }
      this.outputStream = null;
    }
    if (this.video) {
      this.video.srcObject = null;
      this.video = null;
    }
    this.detector = null;
    this.landmarker = null;
    this.canvas = null;
    this.ctx = null;
  }
}
