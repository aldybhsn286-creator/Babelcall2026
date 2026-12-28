import { NetworkSettings } from '../../shared/types';
import { FirestoreSignalingAdapter } from './firestoreAdapter';
import { SignalingAdapter, SignalingEvents, SignalingJoinParams } from './types';
import { WebSocketSignalingAdapter } from './websocketAdapter';

export type { SignalingAdapter, SignalingEvents, SignalingJoinParams, SignalingPeerPatch } from './types';

export function createSignalingAdapter(
  settings: NetworkSettings,
  joinParams: SignalingJoinParams,
  events: SignalingEvents
): SignalingAdapter {
  const canUseFirebase = Boolean(joinParams.uid);

  if (settings.signalingMode === 'websocket') {
    return new WebSocketSignalingAdapter(joinParams, settings.customWsUrl, events);
  }

  // Firebase mode (default when not Local/Demo or WebSocket)
  if (canUseFirebase) {
    return new FirestoreSignalingAdapter(joinParams, events);
  }

  events.onError('Sign in with Google to use Firebase signaling under /rooms — falling back to WebSocket.');
  return new WebSocketSignalingAdapter(joinParams, settings.customWsUrl, events);
}
