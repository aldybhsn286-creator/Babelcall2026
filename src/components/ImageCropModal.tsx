import React, { useRef, useState } from 'react';
import { Check, Loader2, RotateCcw, X, ZoomIn, ZoomOut } from 'lucide-react';
import { cropImageToDataUrl } from '../utils/avatarPresets';

interface ImageCropModalProps {
  open: boolean;
  imageSrc: string;
  mode: 'avatar' | 'cover';
  title?: string;
  onCancel: () => void;
  onConfirm: (croppedDataUrl: string) => void | Promise<void>;
}

export const ImageCropModal: React.FC<ImageCropModalProps> = ({
  open,
  imageSrc,
  mode,
  title,
  onCancel,
  onConfirm,
}) => {
  const isAvatar = mode === 'avatar';
  const aspect = isAvatar ? 1 : 16 / 7;
  const [zoom, setZoom] = useState(1.1);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    baseOffsetX: number;
    baseOffsetY: number;
  }>({
    active: false,
    startX: 0,
    startY: 0,
    baseOffsetX: 0,
    baseOffsetY: 0,
  });

  if (!open || !imageSrc) return null;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      baseOffsetX: offsetX,
      baseOffsetY: offsetY,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    const sensitivity = isAvatar ? 140 : 180;
    const maxOffset = 1;
    setOffsetX(Math.max(-maxOffset, Math.min(maxOffset, dragRef.current.baseOffsetX + dx / sensitivity)));
    setOffsetY(Math.max(-maxOffset, Math.min(maxOffset, dragRef.current.baseOffsetY + dy / sensitivity)));
  };

  const handlePointerUp = () => {
    dragRef.current.active = false;
  };

  const handleReset = () => {
    setZoom(1.05);
    setOffsetX(0);
    setOffsetY(0);
    setError('');
  };

  const handleSave = async () => {
    setSaving(true);
    setError('');
    try {
      const cropped = await cropImageToDataUrl(imageSrc, {
        aspect,
        outputWidth: isAvatar ? 192 : 640,
        outputHeight: isAvatar ? 192 : 280,
        zoom,
        offsetX,
        offsetY,
        maxBytes: isAvatar ? 38000 : 42000,
      });
      await onConfirm(cropped);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر قص الصورة حالياً.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[120] flex flex-col bg-[#0B141A]/95 backdrop-blur-sm text-[#E9EDEF]"
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label={title || (isAvatar ? 'قص الصورة الشخصية' : 'قص صورة الغلاف')}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-[#222E35] bg-[#111B21]">
        <button
          type="button"
          onClick={onCancel}
          className="h-9 w-9 rounded-full flex items-center justify-center text-[#8696A0] hover:bg-[#1F2C34] hover:text-[#E9EDEF]"
          aria-label="إلغاء"
        >
          <X className="h-5 w-5" />
        </button>
        <h3 className="text-sm font-semibold">
          {title || (isAvatar ? 'ضبط وقص الصورة الشخصية' : 'ضبط وقص صورة الغلاف')}
        </h3>
        <button
          type="button"
          onClick={handleReset}
          className="h-9 w-9 rounded-full flex items-center justify-center text-[#8696A0] hover:bg-[#1F2C34] hover:text-[#E9EDEF]"
          aria-label="إعادة ضبط"
          title="إعادة ضبط"
        >
          <RotateCcw className="h-4 w-4" />
        </button>
      </div>

      {/* Interactive Crop Canvas */}
      <div className="flex-1 flex flex-col items-center justify-center p-4 overflow-hidden select-none">
        <p className="text-xs text-[#8696A0] mb-4">اسحب لتحريك الصورة واستخدم الشريط للتكبير والتصغير</p>

        <div
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className={`relative overflow-hidden bg-[#111B21] border-2 border-[#00A884] shadow-2xl touch-none cursor-grab active:cursor-grabbing ${
            isAvatar ? 'w-64 h-64 sm:w-72 sm:h-72 rounded-full' : 'w-full max-w-md aspect-[16/7] rounded-2xl'
          }`}
        >
          <img
            src={imageSrc}
            alt="crop-preview"
            draggable={false}
            className="w-full h-full object-cover pointer-events-none transition-transform duration-75"
            style={{
              transform: `translate(${offsetX * 36}%, ${offsetY * 36}%) scale(${zoom})`,
            }}
          />
          <div className="pointer-events-none absolute inset-0 border border-white/25 rounded-[inherit]" />
          <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3 opacity-25">
            {Array.from({ length: 9 }).map((_, idx) => (
              <div key={idx} className="border border-white/25" />
            ))}
          </div>
        </div>

        {/* Zoom Slider */}
        <div className="mt-6 w-full max-w-xs flex items-center gap-3 bg-[#1F2C34] px-4 py-2.5 rounded-full border border-[#2A3942]">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(1, Number((z - 0.15).toFixed(2))))}
            className="text-[#8696A0] hover:text-[#E9EDEF]"
            aria-label="تصغير"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <input
            type="range"
            min={1}
            max={3}
            step={0.05}
            value={zoom}
            onChange={(e) => setZoom(parseFloat(e.target.value))}
            className="flex-1 accent-[#00A884] h-1.5 cursor-pointer"
          />
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(3, Number((z + 0.15).toFixed(2))))}
            className="text-[#8696A0] hover:text-[#E9EDEF]"
            aria-label="تكبير"
          >
            <ZoomIn className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <p className="mt-3 text-xs text-rose-400 bg-rose-500/10 px-3 py-1.5 rounded-lg border border-rose-500/20">
            {error}
          </p>
        )}
      </div>

      {/* Footer Actions */}
      <div className="px-4 py-3 border-t border-[#222E35] bg-[#111B21] flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="px-4 py-2 rounded-full text-xs font-medium text-[#8696A0] bg-[#1F2C34] hover:bg-[#2A3942]"
        >
          إلغاء
        </button>
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="px-5 py-2 rounded-full text-xs font-semibold text-[#0B141A] bg-[#00A884] hover:bg-[#25D366] disabled:opacity-60 inline-flex items-center gap-1.5"
        >
          {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
          <span>اعتماد الصورة</span>
        </button>
      </div>
    </div>
  );
};
