// Shared studio cutout & architectural scene URL resolver.
// Uses Vite eager asset globbing so every built-in `mirror_*.jpg` look/garment asset
// resolves cleanly to its precomputed transparent RGBA `.webp` cutout (zero mismatched
// room backgrounds, zero wardrobes/stools/plinths) and every architectural scene plate
// resolves reliably in both dev and production builds.

const CUTOUT_MODULES = import.meta.glob('../assets/images/cutouts/*.webp', {
  eager: true,
  import: 'default',
}) as Record<string, string>;

const CUTOUT_BY_BASENAME = new Map<string, string>(
  Object.entries(CUTOUT_MODULES).map(([filePath, resolvedUrl]) => {
    const file = filePath.split('/').pop() ?? '';
    return [file.replace(/\.webp$/i, ''), resolvedUrl];
  }),
);

const SCENE_MODULES = import.meta.glob('../assets/images/scene_*.jpg', {
  eager: true,
  import: 'default',
}) as Record<string, string>;

const SCENE_BY_BASENAME = new Map<string, string>(
  Object.entries(SCENE_MODULES).map(([filePath, resolvedUrl]) => {
    const file = filePath.split('/').pop() ?? '';
    return [file.replace(/\.jpe?g$/i, ''), resolvedUrl];
  }),
);

function extractCleanStem(rawUrl: string): { filename: string; stem: string } {
  const clean = rawUrl.split('?')[0].split('#')[0];
  const filename = clean.split('/').pop() ?? '';
  const stem = filename
    .replace(/-[A-Za-z0-9_-]{6,16}\.(jpe?g|png|webp)$/i, '')
    .replace(/\.(jpe?g|png|webp)$/i, '');
  return { filename, stem };
}

export function resolveStudioCutoutUrl(originalUrl: string): {
  url: string;
  hasNativeAlpha: boolean;
} {
  if (!originalUrl) {
    return { url: originalUrl, hasNativeAlpha: false };
  }
  const { filename, stem } = extractCleanStem(originalUrl);
  const direct = CUTOUT_BY_BASENAME.get(stem);
  if (direct) {
    return { url: direct, hasNativeAlpha: true };
  }

  for (const [base, cutoutUrl] of CUTOUT_BY_BASENAME.entries()) {
    if (filename.startsWith(base)) {
      return { url: cutoutUrl, hasNativeAlpha: true };
    }
  }

  return { url: originalUrl, hasNativeAlpha: false };
}

export function resolveStudioSceneImageUrl(sceneImageUrl: string | null): string | null {
  if (!sceneImageUrl) return null;
  const { filename, stem } = extractCleanStem(sceneImageUrl);
  const direct = SCENE_BY_BASENAME.get(stem);
  if (direct) return direct;

  for (const [base, resolvedUrl] of SCENE_BY_BASENAME.entries()) {
    if (filename.startsWith(base)) return resolvedUrl;
  }
  return sceneImageUrl;
}
