import { useState } from 'react';
import { RotateCcw, Server, ShieldAlert, X } from 'lucide-react';
import { NetworkSettings, SignalingProviderKind } from '../shared/types';
import { DEFAULT_NETWORK_SETTINGS, hasTurnConfigured } from '../utils/networkConfig';

interface NetworkSettingsDrawerProps {
  settings: NetworkSettings;
  isSignedIn: boolean;
  onSave: (next: NetworkSettings) => void;
  onClose: () => void;
}

const BACKEND_OPTIONS: { id: SignalingProviderKind; label: string; hint: string }[] = [
  { id: 'local', label: 'Local/Demo', hint: 'UI preview only (no second device)' },
  { id: 'firebase', label: 'Firebase', hint: 'Firestore /rooms/{roomId} — no WS server needed' },
  { id: 'websocket', label: 'WebSocket', hint: 'Same-origin /ws/signal or custom WSS URL below' },
];

export function NetworkSettingsDrawer({
  settings,
  isSignedIn,
  onSave,
  onClose,
}: NetworkSettingsDrawerProps) {
  const [draft, setDraft] = useState<NetworkSettings>({ ...settings });
  const turnReady = hasTurnConfigured(draft);
  const selectedBackend = BACKEND_OPTIONS.find((b) => b.id === draft.signalingMode);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      ...draft,
      demoMode: draft.signalingMode === 'local',
      customWsUrl: draft.customWsUrl.trim(),
      stunUrls: draft.stunUrls.trim() || DEFAULT_NETWORK_SETTINGS.stunUrls,
      turnUrls: draft.turnUrls.trim(),
      turnUsername: draft.turnUsername.trim(),
      turnCredential: draft.turnCredential.trim(),
    });
    onClose();
  };

  const handleReset = () => {
    setDraft({ ...DEFAULT_NETWORK_SETTINGS });
  };

  return (
    <div className="fixed inset-0 z-[70] flex justify-end bg-black/55 backdrop-blur-xs">
      <div className="w-full max-w-md h-full bg-surface text-ink border-l border-hairline flex flex-col shadow-2xl">
        <div className="flex items-center justify-between px-5 h-14 border-b border-hairline shrink-0">
          <div className="flex items-center gap-2">
            <Server className="w-4 h-4 text-accent" />
            <h2 className="text-sm font-semibold">Signaling &amp; TURN Settings</h2>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-md flex items-center justify-center text-ink-muted hover:text-ink hover:bg-surface-subtle cursor-pointer"
            aria-label="Close network settings"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto scrollbar-quiet px-5 py-5 space-y-6 text-xs">
          {/* Signaling Backend Switcher */}
          <section className="space-y-2.5">
            <div>
              <h3 className="text-sm font-semibold text-ink">Signaling Backend</h3>
              <p className="text-xs text-ink-muted mt-0.5 leading-relaxed">
                Choose how two devices exchange WebRTC offers, answers, ICE candidates, and room presence.
              </p>
            </div>
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-lg bg-surface-subtle">
              {BACKEND_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    setDraft((d) => ({
                      ...d,
                      signalingMode: opt.id,
                      demoMode: opt.id === 'local',
                    }))
                  }
                  className={`py-2 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    draft.signalingMode === opt.id
                      ? 'bg-surface text-ink shadow-xs'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            {selectedBackend && (
              <p className="text-[11px] text-ink-muted">{selectedBackend.hint}</p>
            )}

            {draft.signalingMode === 'firebase' && !isSignedIn && (
              <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                Sign in with Google to write presence and signaling under <span className="font-mono">/rooms/&#123;roomId&#125;</span>. Guests fall back to WebSocket automatically.
              </p>
            )}

            {draft.signalingMode === 'local' && (
              <div className="flex items-start gap-2.5 p-3 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-900 leading-relaxed">
                <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  Local/Demo mode simulates a remote caller purely to preview the UI. Switch to <strong>Firebase</strong> or <strong>WebSocket</strong> for real 2-device WebRTC calls.
                </span>
              </div>
            )}
          </section>

          {/* Optional custom WebSocket URL */}
          <section className="space-y-2">
            <label className="block">
              <span className="font-semibold text-ink block mb-1">WebSocket Signaling URL (optional)</span>
              <input
                type="text"
                value={draft.customWsUrl}
                onChange={(e) => setDraft((d) => ({ ...d, customWsUrl: e.target.value }))}
                placeholder="Defaults to same-origin /ws/signal"
                className="w-full h-10 px-3 rounded-lg bg-surface-subtle font-mono text-xs text-ink placeholder:text-ink-muted/70 focus:outline-none focus:ring-2 focus:ring-accent/30"
              />
            </label>
          </section>

          {/* STUN Servers */}
          <section className="space-y-2 pt-4 border-t border-hairline">
            <label className="block">
              <span className="font-semibold text-ink block mb-1">STUN Servers (one per line)</span>
              <textarea
                rows={3}
                value={draft.stunUrls}
                onChange={(e) => setDraft((d) => ({ ...d, stunUrls: e.target.value }))}
                className="w-full p-2.5 rounded-lg bg-surface-subtle font-mono text-[11px] text-ink focus:outline-none focus:ring-2 focus:ring-accent/30"
              />
            </label>
          </section>

          {/* TURN Relay Servers */}
          <section className="space-y-3 pt-4 border-t border-hairline">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-ink">TURN Relay Server</h3>
                <p className="text-xs text-ink-muted mt-0.5 leading-relaxed">
                  Required when callers are on mobile cellular data (4G/5G), symmetric NAT, or strict firewalls.
                </p>
              </div>
              <span className={`text-[11px] font-mono shrink-0 ${turnReady ? 'text-accent' : 'text-ink-muted'}`}>
                {turnReady ? 'Configured' : 'Not set'}
              </span>
            </div>

            <label className="block">
              <span className="font-medium text-ink-muted block mb-1">TURN URL(s) (one per line)</span>
              <textarea
                rows={2}
                value={draft.turnUrls}
                onChange={(e) => setDraft((d) => ({ ...d, turnUrls: e.target.value }))}
                placeholder={'turn:global.relay.metered.ca:80\nturns:global.relay.metered.ca:443?transport=tcp'}
                className="w-full p-2.5 rounded-lg bg-surface-subtle font-mono text-[11px] text-ink placeholder:text-ink-muted/60 focus:outline-none focus:ring-2 focus:ring-accent/30"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block">
                <span className="font-medium text-ink-muted block mb-1">TURN Username</span>
                <input
                  type="text"
                  value={draft.turnUsername}
                  onChange={(e) => setDraft((d) => ({ ...d, turnUsername: e.target.value }))}
                  placeholder="username"
                  autoComplete="off"
                  className="w-full h-10 px-3 rounded-lg bg-surface-subtle font-mono text-xs text-ink placeholder:text-ink-muted/60 focus:outline-none focus:ring-2 focus:ring-accent/30"
                />
              </label>
              <label className="block">
                <span className="font-medium text-ink-muted block mb-1">TURN Credential</span>
                <input
                  type="password"
                  value={draft.turnCredential}
                  onChange={(e) => setDraft((d) => ({ ...d, turnCredential: e.target.value }))}
                  placeholder="password / token"
                  autoComplete="off"
                  className="w-full h-10 px-3 rounded-lg bg-surface-subtle font-mono text-xs text-ink placeholder:text-ink-muted/60 focus:outline-none focus:ring-2 focus:ring-accent/30"
                />
              </label>
            </div>

            <div className="p-3 rounded-lg bg-canvas border border-hairline text-[11px] text-ink-muted space-y-1 leading-relaxed">
              <p className="font-semibold text-ink">Firebase &amp; TURN setup summary</p>
              <p>• <strong>Firebase:</strong> Presence &amp; SDP/ICE signals write under <span className="font-mono">/rooms/&#123;roomId&#125;</span> and delete automatically on hangup.</p>
              <p>• <strong>TURN:</strong> Add free/test <span className="font-mono">turn:</span>/<span className="font-mono">turns:</span> credentials (e.g. Metered Open Relay or <span className="font-mono">coturn</span>) for cellular/NAT calls.</p>
            </div>
          </section>

          <div className="flex items-center justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-hairline text-xs font-medium text-ink-muted hover:text-ink hover:bg-surface-subtle cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg text-xs font-medium text-ink-muted hover:text-ink cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-lg bg-accent hover:bg-accent-hover text-white text-xs font-semibold cursor-pointer"
              >
                Save settings
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
