import { Phone, PhoneOff, Video } from 'lucide-react';
import { CallInviteRecord } from '../lib/userService';
import { getLanguage } from '../shared/types';

interface IncomingCallBannerProps {
  invite: CallInviteRecord;
  onAccept: (invite: CallInviteRecord) => void;
  onDecline: (invite: CallInviteRecord) => void;
}

/**
 * Centered incoming call popup with an animated vintage ringing telephone icon.
 * Automatically unmounts immediately when the caller cancels or invite status leaves 'ringing'.
 */
export function IncomingCallBanner({ invite, onAccept, onDecline }: IncomingCallBannerProps) {
  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-[95] flex items-center justify-center bg-black/70 backdrop-blur-md p-5"
      role="dialog"
      aria-modal="true"
      aria-label="مكالمة واردة"
    >
      <div className="relative w-full max-w-[340px] rounded-3xl bg-[#111B21] text-white border border-[#25D366]/35 shadow-2xl px-6 py-7 flex flex-col items-center text-center overflow-hidden">
        {/* Soft pulsing ambient glow */}
        <div className="pointer-events-none absolute -top-20 left-1/2 -translate-x-1/2 w-56 h-56 rounded-full bg-[#25D366]/15 blur-3xl animate-pulse" />

        {/* Animated vintage classic telephone SVG with dual bells ringing */}
        <div className="relative mb-4 flex items-center justify-center w-28 h-28">
          <span className="absolute inset-0 rounded-full border-2 border-[#25D366]/30 animate-ping" />
          <span className="absolute inset-2 rounded-full bg-[#0A332C]/80 border border-[#25D366]/40" />
          <div className="relative hummi-vintage-phone-ring">
            <svg width="76" height="76" viewBox="0 0 80 80" fill="none" aria-hidden="true">
              {/* Top sound wave arcs */}
              <path
                d="M15 24 C12 18 14 11 20 8"
                stroke="#25D366"
                strokeWidth="3"
                strokeLinecap="round"
                opacity="0.85"
              />
              <path
                d="M65 24 C68 18 66 11 60 8"
                stroke="#25D366"
                strokeWidth="3"
                strokeLinecap="round"
                opacity="0.85"
              />
              {/* Vintage bell domes & striker */}
              <g className="hummi-bell-vibrate">
                <path d="M18 27 C18 18 28 16 32 23 Z" fill="#FACC15" stroke="#CA8A04" strokeWidth="1.5" />
                <path d="M62 27 C62 18 52 16 48 23 Z" fill="#FACC15" stroke="#CA8A04" strokeWidth="1.5" />
                <circle cx="40" cy="18" r="3" fill="#EAB308" />
                <path d="M40 21 V26" stroke="#CA8A04" strokeWidth="2.5" strokeLinecap="round" />
              </g>
              {/* Classic curved handset cradle */}
              <path
                d="M14 31 C24 22 56 22 66 31 C70 35 67 40 61 38 L56 36 C54 35 53 33 52 31 C45 29 35 29 28 31 C27 33 26 35 24 36 L19 38 C13 40 10 35 14 31 Z"
                fill="#00A884"
                stroke="#86EFAC"
                strokeWidth="1.5"
              />
              {/* Rotary phone body */}
              <path
                d="M27 38 H53 L62 63 C63 66 61 69 58 69 H22 C19 69 17 66 18 63 L27 38 Z"
                fill="#1F2C34"
                stroke="#25D366"
                strokeWidth="2"
              />
              {/* Classic rotary dial */}
              <circle cx="40" cy="54" r="10.5" fill="#0B141A" stroke="#E9EDEF" strokeWidth="1.8" />
              <circle cx="40" cy="54" r="4.5" fill="#00A884" />
              <circle cx="40" cy="46.2" r="1.3" fill="#E9EDEF" />
              <circle cx="45.5" cy="48.5" r="1.3" fill="#E9EDEF" />
              <circle cx="47.8" cy="54" r="1.3" fill="#E9EDEF" />
              <circle cx="45.5" cy="59.5" r="1.3" fill="#E9EDEF" />
              <circle cx="40" cy="61.8" r="1.3" fill="#E9EDEF" />
              <circle cx="34.5" cy="59.5" r="1.3" fill="#E9EDEF" />
              <circle cx="32.2" cy="54" r="1.3" fill="#E9EDEF" />
              <circle cx="34.5" cy="48.5" r="1.3" fill="#E9EDEF" />
            </svg>
          </div>
        </div>

        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#0A332C] border border-[#25D366]/35 text-[#25D366] text-[11px] font-bold mb-2">
          {invite.mode === 'video' ? (
            <Video className="w-3.5 h-3.5" />
          ) : (
            <Phone className="w-3.5 h-3.5" />
          )}
          <span>{invite.mode === 'video' ? 'مكالمة فيديو واردة' : 'مكالمة صوتية واردة'}</span>
        </span>

        <h2 dir="auto" className="text-xl font-bold text-[#E9EDEF] max-w-full truncate">
          {invite.callerName}
        </h2>
        <p className="text-xs text-[#8696A0] mt-1 flex items-center justify-center gap-1.5">
          <span dir="ltr" className="font-mono text-[#25D366]">
            @{invite.callerUsername}
          </span>
          <span aria-hidden="true">·</span>
          <span>{getLanguage(invite.callerLang).nativeLabel}</span>
        </p>

        {/* Action buttons */}
        <div className="mt-7 w-full grid grid-cols-2 gap-4">
          <button
            type="button"
            onClick={() => onDecline(invite)}
            className="flex flex-col items-center gap-2 group cursor-pointer"
            aria-label="رفض المكالمة"
          >
            <span className="w-16 h-16 rounded-full bg-red-600 group-hover:bg-red-500 active:scale-95 text-white flex items-center justify-center shadow-lg shadow-red-900/40 transition-all">
              <PhoneOff className="w-7 h-7" />
            </span>
            <span className="text-xs font-semibold text-red-300">رفض</span>
          </button>

          <button
            type="button"
            onClick={() => onAccept(invite)}
            className="flex flex-col items-center gap-2 group cursor-pointer"
            aria-label="الرد على المكالمة"
          >
            <span className="w-16 h-16 rounded-full bg-[#25D366] group-hover:bg-[#1FD060] active:scale-95 text-[#0B141A] flex items-center justify-center shadow-lg shadow-emerald-900/50 transition-all animate-bounce">
              {invite.mode === 'video' ? (
                <Video className="w-7 h-7" />
              ) : (
                <Phone className="w-7 h-7" />
              )}
            </span>
            <span className="text-xs font-semibold text-[#25D366]">رد</span>
          </button>
        </div>
      </div>
    </div>
  );
}
