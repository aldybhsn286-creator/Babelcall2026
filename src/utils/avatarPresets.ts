import callerPortrait from '../assets/images/avatar_caller_portrait_1798462570092.jpg';
import studioBackdrop from '../assets/images/call_studio_backdrop_1798462569529.jpg';

export interface BuiltinAvatarPreset {
  id: string; // e.g. 'preset:cartoon_brainy'
  label: string;
  previewSrc: string;
  category?: 'cartoon' | 'classic';
}

function makeSvgDataUri(
  bgA: string,
  bgB: string,
  accent: string,
  glyph: 'smile' | 'star' | 'wave' | 'spark'
): string {
  const glyphMarkup =
    glyph === 'smile'
      ? `<circle cx="48" cy="40" r="14" fill="${accent}"/><path d="M24 78c4-14 14-20 24-20s20 6 24 20" fill="${accent}" opacity="0.9"/>`
      : glyph === 'star'
      ? `<polygon points="48,16 56,36 78,38 61,52 66,74 48,62 30,74 35,52 18,38 40,36" fill="${accent}"/>`
      : glyph === 'wave'
      ? `<circle cx="48" cy="48" r="24" fill="none" stroke="${accent}" stroke-width="5"/><circle cx="48" cy="48" r="10" fill="${accent}"/>`
      : `<path d="M48 16l7 21 21 7-21 7-7 21-7-21-21-7 21-7z" fill="${accent}"/>`;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${bgA}"/><stop offset="100%" stop-color="${bgB}"/></linearGradient></defs><rect width="96" height="96" rx="48" fill="url(#g)"/>${glyphMarkup}</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

interface CartoonAvatarSpec {
  id: string;
  label: string;
  bgA: string;
  bgB: string;
  skin: string;
  skinShade: string;
  hatColor: string;
  hatBand?: string;
  style: 'brainy' | 'elder' | 'girl' | 'cool' | 'baby' | 'chef' | 'sporty' | 'heart';
}

function makeCuteCartoonSvg(spec: CartoonAvatarSpec): string {
  const { bgA, bgB, skin, skinShade, hatColor, hatBand = '#E2E8F0', style } = spec;

  const hairBack =
    style === 'girl'
      ? `<path d="M22 46c-4 18 0 31 8 36 3-8 4-20 4-28z" fill="#FBBF24"/><path d="M74 46c4 18 0 31-8 36-3-8-4-20-4-28z" fill="#FBBF24"/><circle cx="24" cy="70" r="6" fill="#F59E0B"/><circle cx="72" cy="70" r="6" fill="#F59E0B"/>`
      : '';

  const hatMarkup =
    style === 'chef'
      ? `<circle cx="36" cy="24" r="11" fill="${hatColor}"/><circle cx="48" cy="18" r="13" fill="${hatColor}"/><circle cx="60" cy="24" r="11" fill="${hatColor}"/><rect x="30" y="27" width="36" height="11" rx="5" fill="${hatColor}" stroke="${hatBand}" stroke-width="1.5"/>`
      : style === 'sporty'
      ? `<path d="M27 38c1-14 10-23 22-23s20 8 20 23z" fill="${hatColor}"/><path d="M25 36h46c2 0 3 2 2 4-10-2-36-2-48 0-1-2 0-4 0-4z" fill="${hatBand}"/><path d="M62 34c5-2 10 0 12 4" stroke="${hatBand}" stroke-width="4" stroke-linecap="round" fill="none"/>`
      : `<path d="M26 39c0-17 11-28 24-27 11 1 20 9 21 20-7-5-14-4-19 2-8-3-18-1-26 5z" fill="${hatColor}"/><path d="M26 39c2-4 10-7 22-7 13 0 21 3 23 7-15-2-30-2-45 0z" fill="${hatBand}" opacity="0.55"/>`;

  const accessory =
    style === 'brainy'
      ? `<circle cx="39" cy="52" r="8.5" fill="none" stroke="#1E293B" stroke-width="2.6"/><circle cx="57" cy="52" r="8.5" fill="none" stroke="#1E293B" stroke-width="2.6"/><line x1="47.5" y1="52" x2="48.5" y2="52" stroke="#1E293B" stroke-width="2.6"/><line x1="25" y1="50" x2="30.5" y2="51" stroke="#1E293B" stroke-width="2.4"/><line x1="65.5" y1="51" x2="71" y2="50" stroke="#1E293B" stroke-width="2.4"/>`
      : style === 'elder'
      ? `<path d="M27 56c1 16 9 26 21 26s20-10 21-26c-4 6-10 10-21 10s-17-4-21-10z" fill="#FFFFFF"/><path d="M36 62c4-3 8-3 12 0 4-3 8-3 12 0" fill="none" stroke="#CBD5E1" stroke-width="2" stroke-linecap="round"/>`
      : style === 'cool'
      ? `<rect x="29" y="45" width="17" height="12" rx="4" fill="#0F172A"/><rect x="50" y="45" width="17" height="12" rx="4" fill="#0F172A"/><line x1="46" y1="50" x2="50" y2="50" stroke="#0F172A" stroke-width="3"/><line x1="32" y1="48" x2="38" y2="52" stroke="#38BDF8" stroke-width="1.8" opacity="0.65"/>`
      : style === 'girl'
      ? `<path d="M32 45l-3-3M35 43l-1-3M64 45l3-3M61 43l1-3" stroke="#0F172A" stroke-width="2" stroke-linecap="round"/><path d="M62 24c4-5 11-4 10 2-1 4-6 5-10 2z" fill="#F43F5E"/><path d="M62 24c-4-5-11-4-10 2 1 4 6 5 10 2z" fill="#FB7185"/><circle cx="62" cy="25" r="2.6" fill="#BE123C"/>`
      : style === 'heart'
      ? `<path d="M48 31c-2-4-8-4-9 1-1 4 4 7 9 10 5-3 10-6 9-10-1-5-7-5-9-1z" fill="#FB7185"/>`
      : style === 'baby'
      ? `<circle cx="48" cy="64" r="5" fill="#F43F5E"/><circle cx="48" cy="64" r="3" fill="#FFFFFF" opacity="0.85"/><path d="M45 64c0-2 6-2 6 0" fill="none" stroke="#F43F5E" stroke-width="2"/>`
      : '';

  const blush =
    style === 'girl' || style === 'baby' || style === 'heart'
      ? `<ellipse cx="33" cy="59" rx="4.5" ry="2.6" fill="#FB7185" opacity="0.45"/><ellipse cx="63" cy="59" rx="4.5" ry="2.6" fill="#FB7185" opacity="0.45"/>`
      : '';

  const mouth =
    style === 'elder'
      ? `<path d="M43 65c3 3 7 3 10 0" stroke="#991B1B" stroke-width="2.2" stroke-linecap="round" fill="none"/>`
      : style === 'baby'
      ? ''
      : style === 'cool'
      ? `<path d="M41 64c5 4 12 3 16-2" stroke="#0F172A" stroke-width="2.6" stroke-linecap="round" fill="none"/>`
      : `<path d="M39 63c4 6 14 6 18 0" stroke="#0F172A" stroke-width="2.6" stroke-linecap="round" fill="none"/><path d="M41 64c3 3 11 3 14 0" fill="#FFFFFF" opacity="0.8"/>`;

  const eyes =
    style === 'cool'
      ? ''
      : `<ellipse cx="40" cy="52" rx="4.8" ry="6.2" fill="#FFFFFF"/><ellipse cx="56" cy="52" rx="4.8" ry="6.2" fill="#FFFFFF"/><circle cx="41" cy="53" r="2.6" fill="#0F172A"/><circle cx="57" cy="53" r="2.6" fill="#0F172A"/><circle cx="42" cy="51.8" r="1" fill="#FFFFFF"/><circle cx="58" cy="51.8" r="1" fill="#FFFFFF"/>`;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${bgA}"/>
        <stop offset="100%" stop-color="${bgB}"/>
      </linearGradient>
    </defs>
    <rect width="96" height="96" rx="48" fill="url(#bg)"/>
    <circle cx="48" cy="54" r="36" fill="#FFFFFF" opacity="0.08"/>
    <path d="M27 89c3-13 11-18 21-18s18 5 21 18z" fill="${hatColor}"/>
    ${hairBack}
    <circle cx="25" cy="54" r="6" fill="${skinShade}"/>
    <circle cx="71" cy="54" r="6" fill="${skinShade}"/>
    <ellipse cx="48" cy="53" rx="22" ry="20" fill="${skin}"/>
    <ellipse cx="48" cy="46" rx="18" ry="12" fill="#FFFFFF" opacity="0.14"/>
    ${eyes}
    <ellipse cx="48" cy="57" rx="5.5" ry="4" fill="${skinShade}"/>
    <ellipse cx="46.5" cy="55.8" rx="1.8" ry="1.1" fill="#FFFFFF" opacity="0.5"/>
    ${blush}
    ${mouth}
    ${hatMarkup}
    ${accessory}
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export const BUILTIN_AVATAR_PRESETS: BuiltinAvatarPreset[] = [
  // Stylized cute cartoon avatars (boys & girls)
  {
    id: 'preset:cartoon_brainy',
    label: 'Smart Glasses',
    category: 'cartoon',
    previewSrc: makeCuteCartoonSvg({
      id: 'cartoon_brainy',
      label: 'Smart Glasses',
      bgA: '#0EA5E9',
      bgB: '#1D4ED8',
      skin: '#38BDF8',
      skinShade: '#0284C7',
      hatColor: '#F8FAFC',
      style: 'brainy',
    }),
  },
  {
    id: 'preset:cartoon_girl',
    label: 'Cute Princess',
    category: 'cartoon',
    previewSrc: makeCuteCartoonSvg({
      id: 'cartoon_girl',
      label: 'Cute Princess',
      bgA: '#EC4899',
      bgB: '#9333EA',
      skin: '#60A5FA',
      skinShade: '#3B82F6',
      hatColor: '#FFFFFF',
      style: 'girl',
    }),
  },
  {
    id: 'preset:cartoon_papa',
    label: 'Wise Leader',
    category: 'cartoon',
    previewSrc: makeCuteCartoonSvg({
      id: 'cartoon_papa',
      label: 'Wise Leader',
      bgA: '#B91C1C',
      bgB: '#7F1D1D',
      skin: '#38BDF8',
      skinShade: '#0284C7',
      hatColor: '#EF4444',
      hatBand: '#991B1B',
      style: 'elder',
    }),
  },
  {
    id: 'preset:cartoon_cool',
    label: 'Cool Shades',
    category: 'cartoon',
    previewSrc: makeCuteCartoonSvg({
      id: 'cartoon_cool',
      label: 'Cool Shades',
      bgA: '#0F766E',
      bgB: '#047857',
      skin: '#38BDF8',
      skinShade: '#0369A1',
      hatColor: '#F1F5F9',
      style: 'cool',
    }),
  },
  {
    id: 'preset:cartoon_baby',
    label: 'Sweet Baby',
    category: 'cartoon',
    previewSrc: makeCuteCartoonSvg({
      id: 'cartoon_baby',
      label: 'Sweet Baby',
      bgA: '#F59E0B',
      bgB: '#EA580C',
      skin: '#7DD3FC',
      skinShade: '#38BDF8',
      hatColor: '#FFFFFF',
      style: 'baby',
    }),
  },
  {
    id: 'preset:cartoon_chef',
    label: 'Happy Chef',
    category: 'cartoon',
    previewSrc: makeCuteCartoonSvg({
      id: 'cartoon_chef',
      label: 'Happy Chef',
      bgA: '#4338CA',
      bgB: '#1E1B4B',
      skin: '#38BDF8',
      skinShade: '#0284C7',
      hatColor: '#FFFFFF',
      style: 'chef',
    }),
  },
  {
    id: 'preset:cartoon_sporty',
    label: 'Active Athlete',
    category: 'cartoon',
    previewSrc: makeCuteCartoonSvg({
      id: 'cartoon_sporty',
      label: 'Active Athlete',
      bgA: '#059669',
      bgB: '#064E3B',
      skin: '#60A5FA',
      skinShade: '#2563EB',
      hatColor: '#10B981',
      hatBand: '#ECFDF5',
      style: 'sporty',
    }),
  },
  {
    id: 'preset:cartoon_heart',
    label: 'Pink Heart',
    category: 'cartoon',
    previewSrc: makeCuteCartoonSvg({
      id: 'cartoon_heart',
      label: 'Pink Heart',
      bgA: '#F43F5E',
      bgB: '#BE123C',
      skin: '#7DD3FC',
      skinShade: '#38BDF8',
      hatColor: '#FFF1F2',
      hatBand: '#FECDD3',
      style: 'heart',
    }),
  },
  // Classic avatars
  {
    id: 'preset:caller',
    label: 'Classic Dark',
    category: 'classic',
    previewSrc: callerPortrait,
  },
  {
    id: 'preset:studio',
    label: 'Night Glow',
    category: 'classic',
    previewSrc: studioBackdrop,
  },
  {
    id: 'preset:emerald',
    label: 'Emerald',
    category: 'classic',
    previewSrc: makeSvgDataUri('#075E54', '#00A884', '#E9EDEF', 'smile'),
  },
  {
    id: 'preset:ocean',
    label: 'Ocean Blue',
    category: 'classic',
    previewSrc: makeSvgDataUri('#0F4C81', '#1D9BF0', '#FFFFFF', 'wave'),
  },
  {
    id: 'preset:sunset',
    label: 'Warm Sunset',
    category: 'classic',
    previewSrc: makeSvgDataUri('#7C2D12', '#EA580C', '#FEF3C7', 'star'),
  },
  {
    id: 'preset:violet',
    label: 'Midnight Purple',
    category: 'classic',
    previewSrc: makeSvgDataUri('#4C1D95', '#8B5CF6', '#F5F3FF', 'spark'),
  },
];

export function resolveAvatarUrl(photoURL?: string | null): string {
  const clean = (photoURL || '').trim();
  if (!clean) return '';
  if (clean.startsWith('preset:')) {
    const found = BUILTIN_AVATAR_PRESETS.find((p) => p.id === clean);
    return found?.previewSrc || '';
  }
  return clean;
}

export async function fileToDataUrl(file: File): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.readAsDataURL(file);
  });
}

export async function compressAvatarImage(file: File, maxBytes = 38000): Promise<string> {
  const dataUrl = await fileToDataUrl(file);
  return cropImageToDataUrl(dataUrl, {
    aspect: 1,
    outputWidth: 160,
    outputHeight: 160,
    zoom: 1,
    offsetX: 0,
    offsetY: 0,
    maxBytes,
  });
}

export async function compressCoverImage(file: File, maxBytes = 42000): Promise<string> {
  const dataUrl = await fileToDataUrl(file);
  return cropImageToDataUrl(dataUrl, {
    aspect: 16 / 7,
    outputWidth: 640,
    outputHeight: 280,
    zoom: 1,
    offsetX: 0,
    offsetY: 0,
    maxBytes,
  });
}

export interface CropParams {
  aspect: number; // width / height
  outputWidth: number;
  outputHeight: number;
  zoom: number; // >= 1
  offsetX: number; // normalized [-1..1] shift inside crop box
  offsetY: number; // normalized [-1..1] shift inside crop box
  maxBytes?: number;
}

export async function cropImageToDataUrl(imageSrc: string, params: CropParams): Promise<string> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Unsupported image format.'));
    image.src = imageSrc;
  });

  const maxBytes = params.maxBytes ?? 40000;
  const zoom = Math.max(1, Math.min(3.5, params.zoom));
  const imgAspect = img.naturalWidth / Math.max(1, img.naturalHeight);

  // Base crop dimensions that fill target aspect ratio at zoom = 1
  let baseW = img.naturalWidth;
  let baseH = img.naturalHeight;
  if (imgAspect > params.aspect) {
    baseW = img.naturalHeight * params.aspect;
  } else {
    baseH = img.naturalWidth / params.aspect;
  }

  const cropW = baseW / zoom;
  const cropH = baseH / zoom;
  const maxShiftX = Math.max(0, (img.naturalWidth - cropW) / 2);
  const maxShiftY = Math.max(0, (img.naturalHeight - cropH) / 2);

  const centerX = img.naturalWidth / 2 - params.offsetX * maxShiftX;
  const centerY = img.naturalHeight / 2 - params.offsetY * maxShiftY;
  const sx = Math.max(0, Math.min(img.naturalWidth - cropW, centerX - cropW / 2));
  const sy = Math.max(0, Math.min(img.naturalHeight - cropH, centerY - cropH / 2));

  const canvas = document.createElement('canvas');
  canvas.width = params.outputWidth;
  canvas.height = params.outputHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not process the image in this browser.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, cropW, cropH, 0, 0, canvas.width, canvas.height);

  for (const quality of [0.84, 0.72, 0.58, 0.44, 0.32, 0.24]) {
    const out = canvas.toDataURL('image/jpeg', quality);
    if (out.length <= maxBytes) {
      return out;
    }
  }

  // Fallback shrink slightly if ultra-detailed cover image still exceeds Firestore byte cap
  const smallCanvas = document.createElement('canvas');
  smallCanvas.width = Math.round(params.outputWidth * 0.75);
  smallCanvas.height = Math.round(params.outputHeight * 0.75);
  const sctx = smallCanvas.getContext('2d');
  if (sctx) {
    sctx.drawImage(canvas, 0, 0, smallCanvas.width, smallCanvas.height);
    for (const quality of [0.68, 0.5, 0.36, 0.26]) {
      const out = smallCanvas.toDataURL('image/jpeg', quality);
      if (out.length <= maxBytes) return out;
    }
  }

  throw new Error('Image is too large even after compression. Choose a smaller one.');
}
