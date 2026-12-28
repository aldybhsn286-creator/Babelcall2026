/**
 * Raw PCM audio encoding/decoding utilities for Gemini Live API.
 * Input requirement: 16kHz, 16-bit signed PCM, little-endian, mono.
 * Output format: 24kHz, 16-bit signed PCM, little-endian, mono.
 */

export function downsampleToPcm16Base64(
  input: Float32Array,
  inputSampleRate: number,
  targetSampleRate = 16000
): string {
  let samples: Float32Array;
  if (inputSampleRate === targetSampleRate) {
    samples = input;
  } else {
    const ratio = inputSampleRate / targetSampleRate;
    const outputLength = Math.floor(input.length / ratio);
    samples = new Float32Array(outputLength);
    for (let i = 0; i < outputLength; i++) {
      const start = i * ratio;
      const index = Math.floor(start);
      const frac = start - index;
      const s0 = input[index] ?? 0;
      const s1 = input[Math.min(index + 1, input.length - 1)] ?? s0;
      samples[i] = s0 + (s1 - s0) * frac;
    }
  }

  const buffer = new ArrayBuffer(samples.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(i * 2, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
  }

  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...sub);
  }
  return btoa(binary);
}

export function pcm24kBase64ToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const byteLength = binary.length;
  const sampleCount = Math.floor(byteLength / 2);
  const bytes = new Uint8Array(byteLength);
  for (let i = 0; i < byteLength; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const float32 = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    float32[i] = view.getInt16(i * 2, true) / 32768;
  }
  return float32;
}

export function computeRmsLevel(input: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < input.length; i++) {
    sum += input[i] * input[i];
  }
  const rms = Math.sqrt(sum / Math.max(1, input.length));
  return Math.min(1, rms * 4.2);
}

/**
 * Gapless 24kHz PCM playback queue with active speaking callbacks
 * so the call mixer can smoothly duck the original WebRTC peer audio.
 */
export class PcmPlaybackQueue {
  private ctx: AudioContext | null = null;
  private gainNode: GainNode | null = null;
  private nextStartTime = 0;
  private activeSources = new Set<AudioBufferSourceNode>();
  private speaking = false;
  private endTimer: ReturnType<typeof setTimeout> | null = null;
  private onSpeakingChange?: (speaking: boolean) => void;
  private onStateChange?: (state: AudioContextState) => void;

  constructor(
    onSpeakingChange?: (speaking: boolean) => void,
    onStateChange?: (state: AudioContextState) => void
  ) {
    this.onSpeakingChange = onSpeakingChange;
    this.onStateChange = onStateChange;
  }

  private ensureContext(): AudioContext {
    if (!this.ctx || this.ctx.state === 'closed') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      try {
        this.ctx = new AudioCtx({ sampleRate: 24000 });
      } catch {
        // Fallback for browsers that reject explicit 24kHz hardware rate (createBuffer resamples automatically)
        this.ctx = new AudioCtx();
      }
      this.ctx.onstatechange = () => {
        if (this.ctx) {
          this.onStateChange?.(this.ctx.state);
        }
      };
      this.gainNode = this.ctx.createGain();
      this.gainNode.gain.value = 1;
      this.gainNode.connect(this.ctx.destination);
      this.nextStartTime = this.ctx.currentTime;
      this.onStateChange?.(this.ctx.state);
    }
    return this.ctx;
  }

  public isSuspended(): boolean {
    return !this.ctx || this.ctx.state === 'suspended';
  }

  public async unlock(): Promise<boolean> {
    try {
      const ctx = this.ensureContext();
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      this.onStateChange?.(ctx.state);
      return ctx.state === 'running';
    } catch {
      return false;
    }
  }

  public enqueueBase64Pcm(base64: string): boolean {
    if (!base64) return false;
    const ctx = this.ensureContext();
    if (ctx.state === 'suspended') {
      ctx.resume()
        .then(() => this.onStateChange?.(ctx.state))
        .catch(() => this.onStateChange?.('suspended'));
    }
    const samples = pcm24kBase64ToFloat32(base64);
    if (samples.length === 0) return false;

    const buffer = ctx.createBuffer(1, samples.length, 24000);
    buffer.getChannelData(0).set(samples);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(this.gainNode || ctx.destination);

    const now = ctx.currentTime;
    if (this.nextStartTime < now + 0.02) {
      this.nextStartTime = now + 0.04;
    }

    source.start(this.nextStartTime);
    this.nextStartTime += buffer.duration;
    this.activeSources.add(source);

    if (!this.speaking) {
      this.speaking = true;
      this.onSpeakingChange?.(true);
    }
    if (this.endTimer) {
      clearTimeout(this.endTimer);
      this.endTimer = null;
    }

    source.onended = () => {
      this.activeSources.delete(source);
      if (this.activeSources.size === 0) {
        this.endTimer = setTimeout(() => {
          if (this.activeSources.size === 0 && this.speaking) {
            this.speaking = false;
            this.onSpeakingChange?.(false);
          }
        }, 280);
      }
    };
    return true;
  }

  public clear(): void {
    if (this.endTimer) {
      clearTimeout(this.endTimer);
      this.endTimer = null;
    }
    for (const src of this.activeSources) {
      try {
        src.stop();
      } catch {
        // Already stopped
      }
    }
    this.activeSources.clear();
    if (this.ctx) {
      this.nextStartTime = this.ctx.currentTime;
    }
    if (this.speaking) {
      this.speaking = false;
      this.onSpeakingChange?.(false);
    }
  }

  public dispose(): void {
    this.clear();
    if (this.ctx && this.ctx.state !== 'closed') {
      this.ctx.close().catch(() => {});
    }
    this.ctx = null;
    this.gainNode = null;
  }
}
