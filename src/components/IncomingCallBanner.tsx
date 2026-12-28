import { Phone, PhoneOff, Video } from 'lucide-react';
import { CallInviteRecord } from '../lib/userService';
import { getLanguage } from '../shared/types';

interface IncomingCallBannerProps {
  invite: CallInviteRecord;
  onAccept: (invite: CallInviteRecord) => void;
  onDecline: (invite: CallInviteRecord) => void;
}

export function IncomingCallBanner({ invite, onAccept, onDecline }: IncomingCallBannerProps) {
  return (
    <div className="fixed top-4 right-4 left-4 sm:left-auto z-[70] sm:w-[360px] p-4 rounded-2xl bg-stage text-white border border-emerald-500/40 shadow-2xl">
      <div className="flex items-center gap-3">
        <div className="w-12 h-12 rounded-full bg-stage-surface border border-emerald-400/50 flex items-center justify-center text-lg font-semibold shrink-0">
          {invite.callerName.slice(0, 1).toUpperCase()}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold truncate">{invite.callerName}</p>
          <p className="text-xs text-white/70 truncate">
            <span className="font-mono text-emerald-400">{invite.callerUsername}</span>
            <span className="mx-1.5" aria-hidden="true">·</span>
            <span>Incoming {invite.mode} call ({getLanguage(invite.callerLang).label})</span>
          </p>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2.5">
        <button
          onClick={() => onDecline(invite)}
          className="h-10 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
        >
          <PhoneOff className="w-4 h-4" />
          <span>Decline</span>
        </button>
        <button
          onClick={() => onAccept(invite)}
          className="h-10 rounded-xl bg-accent hover:bg-accent-hover text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
        >
          {invite.mode === 'video' ? <Video className="w-4 h-4" /> : <Phone className="w-4 h-4" />}
          <span>Answer</span>
        </button>
      </div>
    </div>
  );
}
