import { ArrowRight, Download, Shield } from 'lucide-react';
import { useScreenGuard } from '../contexts/ScreenGuardContext';

interface MediaLightboxModalProps {
  open: boolean;
  title?: string;
  src: string;
  kind?: 'image' | 'video';
  fileName?: string;
  allowDownload?: boolean;
  onClose: () => void;
}

export function MediaLightboxModal({
  open,
  title,
  src,
  kind = 'image',
  fileName,
  allowDownload,
  onClose,
}: MediaLightboxModalProps) {
  const { blockScreenshots, watermarkEnabled, watermarkStyle, triggerTemporaryShield } =
    useScreenGuard();

  if (!open || !src) return null;

  const canDownload = allowDownload !== undefined ? allowDownload : !blockScreenshots;

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-[70] bg-black/95 flex flex-col animate-fade-in screen-guard-protected"
      onClick={onClose}
      onContextMenu={(e) => {
        if (blockScreenshots) {
          e.preventDefault();
          triggerTemporaryShield('الصورة محمية من الحفظ أو النسخ', 1200);
        }
      }}
    >
      <header
        className="flex items-center justify-between px-4 min-h-14 pt-[env(safe-area-inset-top)] text-white shrink-0"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-full hover:bg-white/10 flex items-center justify-center cursor-pointer shrink-0"
            aria-label="رجوع"
          >
            <ArrowRight className="w-5 h-5" />
          </button>
          {title && <span className="text-sm font-semibold truncate">{title}</span>}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {blockScreenshots && (
            <span
              className="inline-flex items-center gap-1 px-2.5 h-8 rounded-full bg-[#0A332C]/80 border border-[#25D366]/35 text-[#25D366] text-[11px] font-semibold"
              title="حماية الشاشة مفعّلة"
            >
              <Shield className="w-3.5 h-3.5" />
              <span>محمي</span>
            </span>
          )}
          {canDownload && (
            <a
              href={src}
              download={fileName || 'babelcall-media'}
              className="w-10 h-10 rounded-full hover:bg-white/10 flex items-center justify-center text-white/85 hover:text-white shrink-0"
              aria-label="تحميل"
              title="تحميل"
            >
              <Download className="w-5 h-5" />
            </a>
          )}
        </div>
      </header>

      <div
        className="relative flex-1 flex items-center justify-center p-4 min-h-0 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        data-protected-media={blockScreenshots ? 'true' : undefined}
      >
        {kind === 'video' ? (
          <video
            src={src}
            controls
            autoPlay
            playsInline
            controlsList={blockScreenshots ? 'nodownload' : undefined}
            disablePictureInPicture={blockScreenshots}
            data-protected-media={blockScreenshots ? 'true' : undefined}
            className="max-w-full max-h-full rounded-xl shadow-2xl"
          />
        ) : (
          <div className="relative max-w-full max-h-full flex items-center justify-center">
            <img
              src={src}
              alt={title || 'عرض الصورة'}
              referrerPolicy="no-referrer"
              draggable={!blockScreenshots}
              data-protected-media={blockScreenshots ? 'true' : undefined}
              className="max-w-full max-h-[calc(100vh-7rem)] object-contain rounded-xl shadow-2xl select-none"
            />
            {blockScreenshots && watermarkEnabled && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-xl"
                style={watermarkStyle}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
