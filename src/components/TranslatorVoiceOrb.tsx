import { useState } from 'react';
import {
  AlertTriangle,
  AudioWaveform,
  RefreshCw,
  Volume2,
  X,
} from 'lucide-react';
import {
  DuckMode,
  getLanguage,
  PRESET_VOICES,
  PresetVoice,
  SUPPORTED_LANGUAGES,
  TranslatePipelineStatus,
} from '../shared/types';

interface TranslatorVoiceOrbProps {
  status: TranslatePipelineStatus;
  error: string | null;
  sourceLang: string;
  targetLang: string;
  voice: PresetVoice;
  duckMode: DuckMode;
  isSolo: boolean;
  onUpdateLanguages: (source: string, target: string) => void;
  onUpdateVoice: (voice: PresetVoice) => void;
  onSetDuckMode: (mode: DuckMode) => void;
  onRetry: () => void;
  onSwitchToText: () => void;
  onTurnOff: () => void;
}

export function TranslatorVoiceOrb({
  status,
  error,
  sourceLang,
  targetLang,
  voice,
  duckMode,
  isSolo,
  onUpdateLanguages,
  onUpdateVoice,
  onSetDuckMode,
  onRetry,
  onSwitchToText,
  onTurnOff,
}: TranslatorVoiceOrbProps) {
  const [popoverOpen, setPopoverOpen] = useState(false);

  const isSameLang = sourceLang === targetLang;
  const sourceInfo = getLanguage(sourceLang);
  const targetInfo = getLanguage(targetLang);

  const stateLabel = isSameLang
    ? 'Pick language'
    : status === 'speaking'
    ? 'Speaking'
    : status === 'translating'
    ? 'Translating'
    : status === 'listening'
    ? 'Listening'
    : status === 'connecting'
    ? 'Connecting'
    : status === 'error'
    ? 'Retry voice'
    : 'Voice Ready';

  const ringClass = isSameLang
    ? 'border-amber-300/60 bg-amber-400/15'
    : status === 'speaking'
    ? 'border-emerald-300/80 bg-emerald-400/25 animate-ping'
    : status === 'translating'
    ? 'border-sky-400/75 bg-sky-400/20 animate-pulse'
    : status === 'listening'
    ? 'border-emerald-400/60 bg-emerald-500/15 animate-pulse'
    : status === 'connecting'
    ? 'border-amber-300/70 bg-amber-400/15 animate-pulse'
    : status === 'error'
    ? 'border-red-400/70 bg-red-500/20'
    : 'border-white/25 bg-white/10';

  const coreClass = isSameLang
    ? 'from-amber-400 via-amber-500 to-orange-600 shadow-amber-500/35'
    : status === 'speaking'
    ? 'from-emerald-300 via-teal-400 to-cyan-500 shadow-emerald-400/55 scale-105'
    : status === 'translating'
    ? 'from-sky-300 via-blue-500 to-indigo-500 shadow-sky-400/50'
    : status === 'listening'
    ? 'from-emerald-400 via-emerald-500 to-teal-600 shadow-emerald-500/40'
    : status === 'connecting'
    ? 'from-amber-300 via-amber-500 to-emerald-500 shadow-amber-400/40'
    : status === 'error'
    ? 'from-red-500 via-red-600 to-rose-700 shadow-red-500/45'
    : 'from-slate-500 via-slate-600 to-slate-700 shadow-black/40';

  return (
    <div className="absolute bottom-4 left-3 sm:left-5 z-20 flex flex-col items-start gap-2">
      {/* Quick Voice & Ducking Popover */}
      {popoverOpen && (
        <div className="w-[264px] max-w-[calc(100vw-24px)] p-3.5 rounded-2xl bg-stage-surface/95 backdrop-blur-md border border-stage-border shadow-2xl text-white text-xs space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 font-semibold">
              <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
              <span>Voice Translator</span>
            </div>
            <button
              onClick={() => setPopoverOpen(false)}
              className="w-6 h-6 rounded-md flex items-center justify-center text-white/60 hover:text-white hover:bg-white/10 cursor-pointer"
              aria-label="Close voice translator popover"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {status === 'error' && error && (
            <div className="p-2 rounded-lg bg-red-950/70 border border-red-500/35 text-[11px] text-red-100 space-y-1.5">
              <p className="leading-snug">{error}</p>
              <button
                onClick={onRetry}
                className="inline-flex items-center gap-1 font-semibold text-emerald-300 hover:underline cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Reconnect translator</span>
              </button>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="text-[10px] text-white/55 block mb-1">I speak</span>
              <select
                value={sourceLang}
                onChange={(e) => onUpdateLanguages(e.target.value, targetLang)}
                className="w-full h-8 px-2 rounded-lg bg-stage border border-stage-border text-[11px] text-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
              >
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-[10px] text-white/55 block mb-1">Translate to</span>
              <select
                value={targetLang}
                onChange={(e) => onUpdateLanguages(sourceLang, e.target.value)}
                className="w-full h-8 px-2 rounded-lg bg-stage border border-stage-border text-[11px] text-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
              >
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="block">
            <span className="text-[10px] text-white/55 block mb-1">Translated voice</span>
            <select
              value={voice}
              onChange={(e) => onUpdateVoice(e.target.value as PresetVoice)}
              className="w-full h-8 px-2 rounded-lg bg-stage border border-stage-border text-[11px] text-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
            >
              {PRESET_VOICES.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label} — {v.detail}
                </option>
              ))}
            </select>
          </label>

          {!isSolo && (
            <div>
              <span className="text-[10px] text-white/55 block mb-1">Original peer audio</span>
              <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-stage border border-stage-border">
                {(
                  [
                    { id: 'duck', label: 'Duck 14%' },
                    { id: 'mute_original', label: 'Mute' },
                    { id: 'mix', label: 'Full' },
                  ] as { id: DuckMode; label: string }[]
                ).map((opt) => (
                  <button
                    key={opt.id}
                    onClick={() => onSetDuckMode(opt.id)}
                    className={`py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                      duckMode === opt.id
                        ? 'bg-emerald-600 text-white'
                        : 'text-white/60 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex items-center justify-between pt-2 border-t border-stage-border gap-2">
            <button
              onClick={() => {
                setPopoverOpen(false);
                onSwitchToText();
              }}
              className="flex-1 h-8 rounded-lg bg-white/10 hover:bg-white/15 text-[11px] font-medium cursor-pointer"
            >
              Switch to Text
            </button>
            <button
              onClick={() => {
                setPopoverOpen(false);
                onTurnOff();
              }}
              className="h-8 px-3 rounded-lg bg-red-500/20 hover:bg-red-500/30 text-red-200 text-[11px] font-medium cursor-pointer"
            >
              Off
            </button>
          </div>
        </div>
      )}

      {/* Floating Gemini Live-style Orb + compact status label */}
      <button
        onClick={() => {
          if (status === 'error' && !popoverOpen) {
            onRetry();
            return;
          }
          setPopoverOpen((prev) => !prev);
        }}
        className="group flex items-center gap-2.5 pr-3 pl-1 py-1 rounded-full bg-black/55 hover:bg-black/70 backdrop-blur-md border border-white/15 shadow-2xl transition-colors cursor-pointer"
        title={`Voice Translator (${sourceInfo.label} → ${targetInfo.label}) — tap to adjust`}
      >
        <span className="relative flex items-center justify-center w-11 h-11 shrink-0">
          <span
            className={`absolute inset-0 rounded-full border ${ringClass}`}
            style={
              status === 'speaking'
                ? { animationDuration: '1.35s' }
                : status === 'listening'
                ? { animationDuration: '2.4s' }
                : undefined
            }
          />
          <span
            className={`relative w-9 h-9 rounded-full bg-gradient-to-br ${coreClass} shadow-lg flex items-center justify-center transition-transform duration-200`}
          >
            {status === 'error' ? (
              <AlertTriangle className="w-4 h-4 text-white" />
            ) : (
              <AudioWaveform
                className={`w-4 h-4 text-white ${
                  status === 'speaking' || status === 'translating' ? 'animate-pulse' : ''
                }`}
              />
            )}
          </span>
        </span>

        <span className="text-left leading-tight">
          <span className="block text-[11px] font-semibold text-white whitespace-nowrap">
            {stateLabel}
          </span>
          <span className="block text-[10px] font-mono text-white/65 uppercase whitespace-nowrap">
            {sourceLang} → {targetLang}
          </span>
        </span>
      </button>
    </div>
  );
}
