import { NetworkSettings } from '../shared/types';

export const DEFAULT_STUN_SERVERS: readonly string[] = [
  'stun:stun.l.google.com:19302',
  'stun:stun1.l.google.com:19302',
  'stun:stun2.l.google.com:19302',
];

export const DEFAULT_STUN_URLS: string = DEFAULT_STUN_SERVERS.join('\n');

export const DEFAULT_RTC_CONFIG: NetworkSettings = {
  signalingMode: 'firebase',
  customWsUrl: '',
  stunUrls: DEFAULT_STUN_URLS,
  turnUrls: '',
  turnUsername: '',
  turnCredential: '',
  demoMode: false,
};
