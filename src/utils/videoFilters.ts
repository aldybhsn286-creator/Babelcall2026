import { BeautyFilterPreset } from '../shared/types';

export interface BeautyPresetOption {
  id: BeautyFilterPreset;
  label: string;
  description: string;
  cssFilter: string;
  softOverlayOpacity: number;
}

export const BEAUTY_PRESETS: BeautyPresetOption[] = [
  {
    id: 'off',
    label: 'Off',
    description: 'Original camera feed',
    cssFilter: 'none',
    softOverlayOpacity: 0,
  },
  {
    id: 'natural',
    label: 'Natural',
    description: 'Balanced light & tone',
    cssFilter: 'brightness(1.06) contrast(1.04) saturate(1.07)',
    softOverlayOpacity: 0.08,
  },
  {
    id: 'glow',
    label: 'Glow',
    description: 'Soft skin & low-light boost',
    cssFilter: 'brightness(1.13) contrast(1.01) saturate(1.12) sepia(0.06)',
    softOverlayOpacity: 0.16,
  },
];

export function getBeautyPreset(id: BeautyFilterPreset): BeautyPresetOption {
  return BEAUTY_PRESETS.find((p) => p.id === id) ?? BEAUTY_PRESETS[0];
}

/**
 * Optional offscreen Canvas video filter pipeline so beauty/enhancement presets
 * can be applied directly to the outgoing WebRTC video track when supported.
 * Always falls back safely to the raw camera track if canvas captureStream is unavailable.
 */
export class OutgoingVideoFilterPipeline {
  private video: HTMLVideoElement | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private rafId: number | null = null;
  private outputStream: MediaStream | null = null;
  private preset: BeautyFilterPreset = 'off';

  public start(sourceTrack: MediaStreamTrack, preset: BeautyFilterPreset): MediaStreamTrack | null {
    this.dispose();
    this.preset = preset;
    if (preset === 'off') return null;
    if (typeof document === 'undefined') return null;

    const canvas = document.createElement('canvas');
    if (typeof canvas.captureStream !== 'function') {
      return null;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const settings = sourceTrack.getSettings();
    canvas.width = settings.width && settings.width > 0 ? Math.min(settings.width, 960) : 640;
    canvas.height = settings.height && settings.height > 0 ? Math.min(settings.height, 720) : 480;

    const video = document.createElement('video');
    video.srcObject = new MediaStream([sourceTrack]);
    video.muted = true;
    video.playsInline = true;
    void video.play().catch(() => {});

    this.video = video;
    this.canvas = canvas;
    this.ctx = ctx;

    const renderFrame = () => {
      if (!this.video || !this.canvas || !this.ctx) return;
      if (this.video.readyState >= 2) {
        const vw = this.video.videoWidth || this.canvas.width;
        const vh = this.video.videoHeight || this.canvas.height;
        if (this.canvas.width !== Math.min(vw, 960) || this.canvas.height !== Math.min(vh, 720)) {
          const scale = Math.min(1, 960 / vw, 720 / vh);
          this.canvas.width = Math.max(2, Math.round(vw * scale));
          this.canvas.height = Math.max(2, Math.round(vh * scale));
        }
        const opt = getBeautyPreset(this.preset);
        this.ctx.filter = opt.cssFilter === 'none' ? 'none' : opt.cssFilter;
        this.ctx.drawImage(this.video, 0, 0, this.canvas.width, this.canvas.height);

        // Subtle warm soft-light skin polish for Glow preset
        if (opt.softOverlayOpacity > 0) {
          this.ctx.filter = 'blur(4px)';
          this.ctx.globalAlpha = opt.softOverlayOpacity;
          this.ctx.drawImage(this.video, 0, 0, this.canvas.width, this.canvas.height);
          this.ctx.globalAlpha = 1;
          this.ctx.filter = 'none';
        }
      }
      this.rafId = requestAnimationFrame(renderFrame);
    };

    try {
      this.outputStream = canvas.captureStream(24);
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

  public setPreset(preset: BeautyFilterPreset): void {
    this.preset = preset;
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
    this.canvas = null;
    this.ctx = null;
  }
}
