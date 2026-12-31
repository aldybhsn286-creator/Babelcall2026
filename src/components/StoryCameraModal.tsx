import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Image as ImageIcon,
  RefreshCw,
  Sparkles,
  Square,
  X,
  Zap,
  ZapOff,
} from 'lucide-react';
import { BeautyFilterPreset } from '../shared/types';

interface StoryCameraModalProps {
  currentUserName: string;
  currentUserUid: string;
  currentUserAvatar?: string;
  onPublishStory: (mediaUrl: string, mediaType: 'image' | 'video', caption: string) => void;
  onClose: () => void;
  onToast: (msg: string) => void;
}

export function StoryCameraModal({
  onPublishStory,
  onClose,
  onToast,
}: StoryCameraModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const recordTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const [mode, setMode] = useState<'image' | 'video'>('image');
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [flashOn, setFlashOn] = useState(false);
  const [beautyPreset, setBeautyPreset] = useState<BeautyFilterPreset>('off');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordSec, setRecordSec] = useState(0);
  const [cameraReady, setCameraReady] = useState(false);
  const [capturedMediaUrl, setCapturedMediaUrl] = useState<string | null>(null);
  const [capturedMediaType, setCapturedMediaType] = useState<'image' | 'video'>('image');
  const [caption, setCaption] = useState('');
  const [publishing, setPublishing] = useState(false);

  useEffect(() => {
    if (capturedMediaUrl) return;
    let cancelled = false;

    const initCamera = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          setCameraReady(false);
          return;
        }
        const s = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facingMode } },
          audio: mode === 'video',
        });
        if (cancelled) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = s;
        setCameraReady(true);
        if (videoRef.current) {
          videoRef.current.srcObject = s;
          void videoRef.current.play().catch(() => {});
        }
      } catch {
        setCameraReady(false);
        onToast('تعذر تشغيل الكاميرا. اسمح بالصلاحية أو اختر صورة من المعرض.');
      }
    };

    void initCamera();

    return () => {
      cancelled = true;
      if (recordTimerRef.current) {
        clearInterval(recordTimerRef.current);
        recordTimerRef.current = null;
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [facingMode, mode, capturedMediaUrl, onToast]);

  // Apply flash / torch constraint on rear camera when supported
  const handleToggleFlash = async () => {
    const nextFlash = !flashOn;
    setFlashOn(nextFlash);
    const track = streamRef.current?.getVideoTracks()[0];
    if (track && 'applyConstraints' in track) {
      try {
        await track.applyConstraints({
          advanced: [{ torch: nextFlash } as MediaTrackConstraintSet],
        });
      } catch {
        // Most desktop/front cameras do not expose torch constraint
      }
    }
  };

  const handleFlipCamera = () => {
    if (recording) return;
    setFacingMode((prev) => (prev === 'user' ? 'environment' : 'user'));
  };

  const getFilterStyle = () => {
    if (beautyPreset === 'natural') return 'brightness(1.06) contrast(1.04) saturate(1.12)';
    if (beautyPreset === 'glow') return 'brightness(1.12) contrast(1.08) saturate(1.15)';
    if (beautyPreset === 'glam') return 'brightness(1.14) contrast(1.12) sepia(0.14)';
    return 'none';
  };

  const handleCapturePhoto = () => {
    if (!videoRef.current || !cameraReady) {
      fileInputRef.current?.click();
      return;
    }

    try {
      const video = videoRef.current;
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth || 720;
      canvas.height = video.videoHeight || 1280;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.filter = getFilterStyle();
        if (facingMode === 'user') {
          ctx.translate(canvas.width, 0);
          ctx.scale(-1, 1);
        }
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
        setCapturedMediaUrl(dataUrl);
        setCapturedMediaType('image');
      }
    } catch {
      onToast('تعذر التقاط الصورة — اختر صورة من المعرض.');
    }
  };

  const stopVideoRecording = () => {
    if (recordTimerRef.current) {
      clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setRecording(false);
  };

  const handleCaptureVideo = () => {
    if (recording) {
      stopVideoRecording();
      return;
    }
    if (!streamRef.current || typeof MediaRecorder === 'undefined') {
      onToast('تسجيل الفيديو غير متاح — اختر فيديو من المعرض.');
      fileInputRef.current?.click();
      return;
    }

    try {
      const recorder = new MediaRecorder(streamRef.current);
      chunksRef.current = [];
      mediaRecorderRef.current = recorder;
      setRecordSec(0);
      setRecording(true);

      recordTimerRef.current = setInterval(() => {
        setRecordSec((s) => {
          if (s >= 14) {
            stopVideoRecording();
            return 15;
          }
          return s + 1;
        });
      }, 1000);

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'video/webm' });
        if (blob.size === 0) return;
        const url = URL.createObjectURL(blob);
        setCapturedMediaUrl(url);
        setCapturedMediaType('video');
      };

      recorder.start();
    } catch {
      setRecording(false);
      onToast('تعذر بدء تسجيل الفيديو.');
    }
  };

  const handleShutterPress = () => {
    if (mode === 'video') {
      handleCaptureVideo();
    } else {
      handleCapturePhoto();
    }
  };

  const handleGalleryUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const isVideo = file.type.startsWith('video/');
    if (isVideo) {
      const url = URL.createObjectURL(file);
      setCapturedMediaUrl(url);
      setCapturedMediaType('video');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setCapturedMediaUrl(reader.result as string);
      setCapturedMediaType('image');
    };
    reader.readAsDataURL(file);
  };

  const handlePublish = () => {
    if (!capturedMediaUrl) return;
    setPublishing(true);
    onPublishStory(capturedMediaUrl, capturedMediaType, caption.trim());
    onToast('تم نشر الحالة لمدة 24 ساعة');
    setPublishing(false);
    onClose();
  };

  if (capturedMediaUrl) {
    return (
      <div dir="rtl" className="fixed inset-0 z-50 bg-[#0B141A] text-ink flex flex-col">
        <header className="min-h-14 px-4 pt-[env(safe-area-inset-top)] flex items-center justify-between bg-surface/85 backdrop-blur-md z-10 border-b border-hairline/40">
          <button
            type="button"
            onClick={() => setCapturedMediaUrl(null)}
            className="w-10 h-10 rounded-full hover:bg-white/10 flex items-center justify-center text-ink cursor-pointer"
            aria-label="إلغاء والعودة للكاميرا"
          >
            <X className="w-5 h-5" />
          </button>
          <h1 className="text-sm font-bold">معاينة الحالة</h1>
          <button
            type="button"
            disabled={publishing}
            onClick={handlePublish}
            className="px-4 h-9 rounded-full bg-accent-hover text-[#0B141A] text-xs font-bold flex items-center gap-1 cursor-pointer"
          >
            <Check className="w-4 h-4" />
            <span>نشر</span>
          </button>
        </header>

        <div className="flex-1 relative flex items-center justify-center overflow-hidden bg-black">
          {capturedMediaType === 'video' ? (
            <video
              src={capturedMediaUrl}
              controls
              autoPlay
              loop
              playsInline
              className="max-h-full max-w-full object-contain"
            />
          ) : (
            <img src={capturedMediaUrl} alt="معاينة الحالة" className="max-h-full max-w-full object-contain" />
          )}

          <div className="absolute bottom-6 pb-[env(safe-area-inset-bottom)] left-4 right-4 max-w-md mx-auto">
            <input
              type="text"
              maxLength={160}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="أضف تعليقاً لحالتك..."
              dir="auto"
              className="w-full h-12 px-4 rounded-2xl bg-black/65 backdrop-blur-md border border-white/20 text-sm text-white placeholder:text-white/60 focus:outline-none focus:ring-2 focus:ring-accent"
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div dir="rtl" className="fixed inset-0 z-50 bg-[#0B141A] text-ink flex flex-col select-none">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,video/*"
        onChange={handleGalleryUpload}
        className="hidden"
      />

      {/* Top Bar: Close (right in RTL) + Recording badge + Flash (left in RTL) */}
      <div className="absolute top-3 left-4 right-4 pt-[env(safe-area-inset-top)] flex items-center justify-between z-20">
        <button
          type="button"
          onClick={onClose}
          className="w-11 h-11 rounded-full bg-black/45 backdrop-blur-md flex items-center justify-center text-white cursor-pointer hover:bg-black/65"
          aria-label="إغلاق الكاميرا"
        >
          <X className="w-6 h-6" />
        </button>

        {recording && (
          <div className="px-3.5 py-1.5 rounded-full bg-red-600/90 text-white text-xs font-mono font-bold flex items-center gap-2 shadow-lg">
            <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
            <span>00:{String(recordSec).padStart(2, '0')} / 00:15</span>
          </div>
        )}

        <button
          type="button"
          onClick={() => void handleToggleFlash()}
          className="w-11 h-11 rounded-full bg-black/45 backdrop-blur-md flex items-center justify-center text-white cursor-pointer hover:bg-black/65"
          aria-label="تبديل الفلاش"
        >
          {flashOn ? <Zap className="w-5 h-5 text-yellow-400" /> : <ZapOff className="w-5 h-5" />}
        </button>
      </div>

      {/* Camera Live Viewport */}
      <div className="flex-1 relative flex items-center justify-center bg-black overflow-hidden">
        {cameraReady ? (
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            style={{ filter: getFilterStyle() }}
            className={`w-full h-full object-cover ${facingMode === 'user' ? 'scale-x-[-1]' : ''}`}
          />
        ) : (
          <div className="text-center px-6 space-y-3">
            <p className="text-sm text-white/80">اضغط المعرض لاختيار صورة أو فيديو لحالتك</p>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-5 h-10 rounded-full bg-accent-hover text-[#0B141A] text-xs font-bold cursor-pointer"
            >
              فتح المعرض
            </button>
          </div>
        )}

        {/* Filter Chips when toggled via magic wand */}
        {filtersOpen && (
          <div className="absolute bottom-44 left-0 right-0 px-6 flex items-center justify-center gap-2 overflow-x-auto py-2 z-20">
            {(
              [
                { id: 'off', label: 'عادي' },
                { id: 'natural', label: 'طبيعي ✨' },
                { id: 'glow', label: 'إشراقة 💫' },
                { id: 'glam', label: 'دافئ 🎬' },
              ] as { id: BeautyFilterPreset; label: string }[]
            ).map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => setBeautyPreset(preset.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold backdrop-blur-md transition-all cursor-pointer whitespace-nowrap ${
                  beautyPreset === preset.id
                    ? 'bg-accent-hover text-[#0B141A] scale-105 shadow-lg'
                    : 'bg-black/55 text-white hover:bg-black/75'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Bottom Controls */}
      <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/90 via-black/55 to-transparent pt-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] px-5 flex flex-col items-center gap-4 z-20">
        {/* Main Action Row */}
        <div className="w-full max-w-md flex items-center justify-between px-2">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="w-12 h-12 rounded-2xl bg-black/55 backdrop-blur-md border border-white/20 flex items-center justify-center text-white cursor-pointer hover:bg-black/75"
            aria-label="اختيار من المعرض"
            title="المعرض"
          >
            <ImageIcon className="w-5 h-5 text-accent-hover" />
          </button>

          <button
            type="button"
            onClick={() => setFiltersOpen((v) => !v)}
            className={`w-11 h-11 rounded-full backdrop-blur-md border flex items-center justify-center cursor-pointer transition-colors ${
              filtersOpen || beautyPreset !== 'off'
                ? 'bg-accent-hover text-[#0B141A] border-accent-hover'
                : 'bg-black/55 text-white border-white/20 hover:bg-black/75'
            }`}
            aria-label="المؤثرات والفلاتر"
            title="الفلاتر"
          >
            <Sparkles className="w-5 h-5" />
          </button>

          {/* Shutter Button */}
          <button
            type="button"
            onClick={handleShutterPress}
            className={`w-20 h-20 rounded-full border-4 p-1 flex items-center justify-center cursor-pointer active:scale-95 transition-transform shadow-2xl ${
              recording ? 'border-red-500' : 'border-white'
            }`}
            aria-label={mode === 'video' ? 'بدء أو إيقاف تسجيل الفيديو' : 'التقاط صورة'}
          >
            {recording ? (
              <Square className="w-7 h-7 text-red-500 fill-red-500" />
            ) : (
              <div
                className={`w-full h-full rounded-full transition-colors ${
                  mode === 'video' ? 'bg-red-500 hover:bg-red-400' : 'bg-white hover:bg-accent-hover'
                }`}
              />
            )}
          </button>

          <button
            type="button"
            onClick={handleFlipCamera}
            disabled={recording}
            className="w-12 h-12 rounded-2xl bg-black/55 backdrop-blur-md border border-white/20 flex items-center justify-center text-white cursor-pointer hover:bg-black/75 disabled:opacity-40"
            aria-label="تبديل الكاميرا"
            title="تبديل الكاميرا"
          >
            <RefreshCw className="w-5 h-5 text-accent-hover" />
          </button>
        </div>

        {/* Mode Switcher: Video / Photo */}
        <div className="flex items-center gap-6 text-sm font-bold">
          <button
            type="button"
            disabled={recording}
            onClick={() => setMode('video')}
            className={`cursor-pointer transition-colors pb-1 ${
              mode === 'video'
                ? 'text-accent-hover border-b-2 border-accent-hover'
                : 'text-white/70 hover:text-white'
            }`}
          >
            فيديو
          </button>
          <button
            type="button"
            disabled={recording}
            onClick={() => setMode('image')}
            className={`cursor-pointer transition-colors pb-1 ${
              mode === 'image'
                ? 'text-accent-hover border-b-2 border-accent-hover'
                : 'text-white/70 hover:text-white'
            }`}
          >
            صورة
          </button>
        </div>
      </div>
    </div>
  );
}
