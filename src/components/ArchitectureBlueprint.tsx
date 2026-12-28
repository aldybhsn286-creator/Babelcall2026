import { useState } from 'react';

type DiagramMode = 'dual' | 'solo' | 'mixing';

const LATENCY_BUDGET = [
  { stage: 'Microphone capture & PCM resample (16 kHz)', target: '20 – 40 ms', transport: 'Web Audio API' },
  { stage: 'Client-to-server audio uplink', target: '25 – 60 ms', transport: 'WebSocket (/ws/translate)' },
  { stage: 'Live speech translation inference', target: '280 – 520 ms', transport: 'gemini-4-live-translate' },
  { stage: 'Translated PCM downlink & relay', target: '25 – 60 ms', transport: 'WebSocket (/ws/signal)' },
  { stage: 'Gapless 24 kHz ring-buffer scheduling', target: '30 – 50 ms', transport: 'AudioBufferSourceNode' },
  { stage: 'End-to-end perceived translation delay', target: '380 – 730 ms', transport: 'Target SLA' },
];

const IMPLEMENTATION_PHASES = [
  {
    step: '01. Low-Latency Media & Signaling Plane',
    detail:
      'Peer-to-peer WebRTC carries VP8/H.264 video directly between browsers using STUN/TURN ICE negotiation. A dedicated WebSocket server (/ws/signal) manages room presence, deterministic polite/impolite offer collision handling, peer language state, and cross-lingual text chat.',
  },
  {
    step: '02. Dual-Channel Speech Translation Bridge',
    detail:
      'Rather than forcing video frames through the interpreter, the server opens one dedicated gemini-4-live-translate session per active speaker over /ws/translate (v1beta). Each speaker streams mono 16 kHz signed 16-bit PCM while targetLanguageCode dynamically tracks the remote peer language.',
  },
  {
    step: '03. Voice Mirroring & Zero-Echo Routing',
    detail:
      'Leaving speechConfig omitted preserves each caller’s vocal timbre across languages, or users can select a preset voice (Zephyr, Kore, Puck, Charon, Fenrir). Synthesized 24 kHz PCM chunks are relayed strictly to other room participants to eliminate acoustic feedback loops.',
  },
  {
    step: '04. Dynamic Audio Ducking & Captions',
    detail:
      'A client-side PcmPlaybackQueue tracks scheduled AudioBufferSourceNode playback and exposes real-time speaking state. When the translated track speaks, the original WebRTC peer audio smoothly ducks to 14% volume (or mutes entirely) while dual-direction subtitles render with auto RTL/LTR alignment.',
  },
  {
    step: '05. Production Scaling & Security',
    detail:
      'API keys stay exclusively server-side with room-scoped WebSocket authorization. For multi-party (>2 caller) rooms at scale, upgrade the P2P mesh to a regional SFU (LiveKit or mediasoup), add Coturn for restrictive symmetric NATs, and keep Redis pub/sub for horizontal WebSocket fan-out.',
  },
];

export function ArchitectureBlueprint() {
  const [mode, setMode] = useState<DiagramMode>('dual');

  const isDual = mode === 'dual';
  const isSolo = mode === 'solo';
  const isMixing = mode === 'mixing';

  return (
    <div className="max-w-5xl mx-auto px-5 sm:px-8 py-8 sm:py-10 space-y-10">
      <div className="space-y-2 max-w-2xl">
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-ink text-balance">
          System Architecture &amp; Implementation Plan
        </h1>
        <p className="text-sm sm:text-base text-ink-muted leading-relaxed">
          BabelCall separates real-time video transport from AI speech translation so video stays peer-to-peer while live voice translation runs over low-latency server WebSockets.
        </p>
      </div>

      {/* Mode switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-hairline pb-4">
        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-surface-subtle">
          {(
            [
              { id: 'dual', label: 'Dual-Peer Call' },
              { id: 'solo', label: 'Solo Interpreter' },
              { id: 'mixing', label: 'Audio Mixing' },
            ] as { id: DiagramMode; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              onClick={() => setMode(tab.id)}
              className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === tab.id ? 'bg-surface text-ink shadow-xs' : 'text-ink-muted hover:text-ink'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <p className="text-xs text-ink-muted">
          {isDual && 'P2P video + server-bridged speech translation for both callers.'}
          {isSolo && 'Single-speaker mic loop through gemini-4-live-translate with live captions.'}
          {isMixing && '16 kHz PCM capture resampled cleanly with 24 kHz gapless ducked playback.'}
        </p>
      </div>

      {/* Interactive SVG Diagram */}
      <div className="rounded-2xl bg-surface border border-hairline p-4 sm:p-6 overflow-x-auto">
        <svg
          viewBox="0 0 880 340"
          className="w-full min-w-[680px] h-auto"
          role="img"
          aria-label="Cross-lingual calling architecture diagram"
        >
          <defs>
            <marker id="arrow-emerald" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 8 5 L 0 9 z" fill="#0B7A5C" />
            </marker>
            <marker id="arrow-slate" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 8 5 L 0 9 z" fill="#52605A" />
            </marker>
          </defs>

          {/* Subtle lane dividers */}
          <rect x="20" y="18" width="840" height="84" rx="12" fill="#F5F6F3" stroke="#DDE2DB" />
          <text x="38" y="40" fill="#52605A" fontSize="11" fontWeight="600" fontFamily="Plus Jakarta Sans, sans-serif">
            Direct Media Plane (WebRTC P2P)
          </text>

          <rect x="20" y="120" width="840" height="198" rx="12" fill="#F5F6F3" stroke="#DDE2DB" />
          <text x="38" y="142" fill="#52605A" fontSize="11" fontWeight="600" fontFamily="Plus Jakarta Sans, sans-serif">
            Real-Time Signaling &amp; Live Translation Plane
          </text>

          {/* Caller A */}
          <rect x="44" y="160" width="168" height="126" rx="10" fill="#FFFFFF" stroke="#0B7A5C" strokeWidth="1.5" />
          <text x="60" y="186" fill="#111816" fontSize="13" fontWeight="700" fontFamily="Plus Jakarta Sans, sans-serif">Caller A (Arabic)</text>
          <text x="60" y="208" fill="#52605A" fontSize="11" fontFamily="IBM Plex Mono, monospace">Mic → 16 kHz PCM</text>
          <text x="60" y="228" fill="#52605A" fontSize="11" fontFamily="IBM Plex Mono, monospace">Audio Mixer + Duck</text>
          <text x="60" y="248" fill="#52605A" fontSize="11" fontFamily="IBM Plex Mono, monospace">Live RTL Captions</text>
          <text x="60" y="268" fill="#0B7A5C" fontSize="10" fontWeight="600" fontFamily="IBM Plex Mono, monospace">WebRTC + WebSocket</text>

          {/* Caller B */}
          <g opacity={isSolo ? 0.35 : 1}>
            <rect x="668" y="160" width="168" height="126" rx="10" fill="#FFFFFF" stroke={isDual ? '#0B7A5C' : '#DDE2DB'} strokeWidth="1.5" />
            <text x="684" y="186" fill="#111816" fontSize="13" fontWeight="700" fontFamily="Plus Jakarta Sans, sans-serif">Caller B (English)</text>
            <text x="684" y="208" fill="#52605A" fontSize="11" fontFamily="IBM Plex Mono, monospace">Mic → 16 kHz PCM</text>
            <text x="684" y="228" fill="#52605A" fontSize="11" fontFamily="IBM Plex Mono, monospace">24 kHz Ring Buffer</text>
            <text x="684" y="248" fill="#52605A" fontSize="11" fontFamily="IBM Plex Mono, monospace">Live LTR Captions</text>
            <text x="684" y="268" fill="#0B7A5C" fontSize="10" fontWeight="600" fontFamily="IBM Plex Mono, monospace">WebRTC + WebSocket</text>
          </g>

          {/* WebRTC Video Path */}
          <path
            d="M 128 84 L 752 84"
            stroke={isDual ? '#0B7A5C' : '#B7C0B9'}
            strokeWidth={isDual ? '2.5' : '1.5'}
            strokeDasharray={isDual ? undefined : '5 5'}
            markerEnd="url(#arrow-emerald)"
            markerStart="url(#arrow-emerald)"
          />
          <rect x="330" y="54" width="220" height="24" rx="6" fill="#FFFFFF" stroke="#DDE2DB" />
          <text x="440" y="70" textAnchor="middle" fill="#111816" fontSize="11" fontFamily="IBM Plex Mono, monospace">
            VP8/H.264 Video + Ducked Audio
          </text>
          <path d="M 128 160 L 128 88" stroke={isDual ? '#52605A' : '#CBD2CC'} strokeWidth="1.5" />
          <path d="M 752 160 L 752 88" stroke={isDual ? '#52605A' : '#CBD2CC'} strokeWidth="1.5" opacity={isSolo ? 0.35 : 1} />

          {/* Express + WS Hub */}
          <rect x="276" y="162" width="160" height="122" rx="10" fill="#FFFFFF" stroke="#DDE2DB" strokeWidth="1.5" />
          <text x="356" y="188" textAnchor="middle" fill="#111816" fontSize="12" fontWeight="700" fontFamily="Plus Jakarta Sans, sans-serif">BabelCall Server</text>
          <text x="356" y="210" textAnchor="middle" fill="#52605A" fontSize="10.5" fontFamily="IBM Plex Mono, monospace">/ws/signal (rooms)</text>
          <text x="356" y="229" textAnchor="middle" fill="#52605A" fontSize="10.5" fontFamily="IBM Plex Mono, monospace">/ws/translate (PCM)</text>
          <text x="356" y="248" textAnchor="middle" fill="#52605A" fontSize="10.5" fontFamily="IBM Plex Mono, monospace">/api/translate/text</text>
          <text x="356" y="267" textAnchor="middle" fill="#52605A" fontSize="10.5" fontFamily="IBM Plex Mono, monospace">/api/summary</text>

          {/* Gemini Live Translate Engine */}
          <rect x="478" y="162" width="146" height="122" rx="10" fill="#0B1210" stroke="#0B7A5C" strokeWidth="1.5" />
          <text x="551" y="188" textAnchor="middle" fill="#FFFFFF" fontSize="12" fontWeight="700" fontFamily="Plus Jakarta Sans, sans-serif">Gemini Live API</text>
          <text x="551" y="211" textAnchor="middle" fill="#6EE7B7" fontSize="10" fontFamily="IBM Plex Mono, monospace">gemini-4-live-</text>
          <text x="551" y="225" textAnchor="middle" fill="#6EE7B7" fontSize="10" fontFamily="IBM Plex Mono, monospace">translate (v1beta)</text>
          <text x="551" y="248" textAnchor="middle" fill="#C7D3CE" fontSize="10" fontFamily="IBM Plex Mono, monospace">Voice mirroring</text>
          <text x="551" y="267" textAnchor="middle" fill="#C7D3CE" fontSize="10" fontFamily="IBM Plex Mono, monospace">In/Out transcripts</text>

          {/* Flow arrows */}
          <line x1="212" y1="205" x2="274" y2="205" stroke="#0B7A5C" strokeWidth={isSolo || isMixing || isDual ? '2.5' : '1.5'} markerEnd="url(#arrow-emerald)" />
          <line x1="274" y1="242" x2="212" y2="242" stroke={isSolo ? '#0B7A5C' : '#52605A'} strokeWidth={isSolo ? '2.5' : '1.5'} markerEnd={isSolo ? 'url(#arrow-emerald)' : 'url(#arrow-slate)'} />
          <text x="243" y="198" textAnchor="middle" fill="#0B7A5C" fontSize="9.5" fontFamily="IBM Plex Mono, monospace">16k</text>
          <text x="243" y="256" textAnchor="middle" fill="#52605A" fontSize="9.5" fontFamily="IBM Plex Mono, monospace">{isSolo ? '24k' : 'txt'}</text>

          <line x1="436" y1="205" x2="476" y2="205" stroke="#0B7A5C" strokeWidth="2.5" markerEnd="url(#arrow-emerald)" />
          <line x1="476" y1="242" x2="436" y2="242" stroke="#0B7A5C" strokeWidth="2.5" markerEnd="url(#arrow-emerald)" />

          {/* Translated audio arrow to Peer B */}
          <path
            d="M 356 284 L 356 306 L 752 306 L 752 288"
            fill="none"
            stroke={isDual || isMixing ? '#0B7A5C' : '#CBD2CC'}
            strokeWidth={isDual || isMixing ? '2.5' : '1.5'}
            strokeDasharray={isSolo ? '4 4' : undefined}
            markerEnd="url(#arrow-emerald)"
          />
          <text x="554" y="301" textAnchor="middle" fill="#0B7A5C" fontSize="10" fontWeight="600" fontFamily="IBM Plex Mono, monospace">
            24 kHz translated PCM routed to remote peer only (no echo)
          </text>
        </svg>
      </div>

      {/* Latency Budget Table */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold tracking-tight text-ink">Latency Budget Breakdown</h2>
        <div className="rounded-2xl bg-surface border border-hairline overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[540px]">
            <thead>
              <tr className="border-b border-hairline text-xs text-ink-muted">
                <th className="py-3 px-5 font-medium">Pipeline Stage</th>
                <th className="py-3 px-5 font-medium">Mechanism</th>
                <th className="py-3 px-5 font-medium text-right">Target Budget</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline text-sm">
              {LATENCY_BUDGET.map((row, idx) => (
                <tr
                  key={row.stage}
                  className={idx === LATENCY_BUDGET.length - 1 ? 'bg-accent-soft/60 font-semibold' : 'hover:bg-canvas/60'}
                >
                  <td className="py-3 px-5 text-ink">{row.stage}</td>
                  <td className="py-3 px-5 font-mono text-xs text-ink-muted">{row.transport}</td>
                  <td className="py-3 px-5 font-mono text-xs text-ink text-right tabular-nums">{row.target}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Implementation Plan */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold tracking-tight text-ink">Implementation Blueprint</h2>
        <div className="divide-y divide-hairline border-y border-hairline">
          {IMPLEMENTATION_PHASES.map((phase) => (
            <div key={phase.step} className="py-5 grid grid-cols-1 md:grid-cols-12 gap-3 md:gap-8">
              <h3 className="md:col-span-4 text-sm font-semibold text-ink">{phase.step}</h3>
              <p className="md:col-span-8 text-sm text-ink-muted leading-relaxed">{phase.detail}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
