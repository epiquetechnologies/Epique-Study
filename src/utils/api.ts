export function isNativeAndroid(): boolean {
  if (typeof window === 'undefined') return false;
  const bridge = (window as unknown as { EpiqueAndroid?: { isNativeAndroid?: () => boolean } })
    .EpiqueAndroid;
  return Boolean(
    bridge && (typeof bridge.isNativeAndroid === 'function' ? bridge.isNativeAndroid() : true),
  );
}

export function isNativeDesktop(): boolean {
  if (typeof window === 'undefined') return false;
  const bridge = (
    window as unknown as { EpiqueDesktop?: { isNativeDesktop?: () => boolean } }
  ).EpiqueDesktop;
  return Boolean(
    bridge && (typeof bridge.isNativeDesktop === 'function' ? bridge.isNativeDesktop() : true),
  );
}

export function isNativeStandaloneApp(): boolean {
  return isNativeAndroid() || isNativeDesktop();
}

export function apiUrl(path: string): string {
  const base =
    typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE_URL
      ? String(import.meta.env.VITE_API_BASE_URL).replace(/\/+$/, '')
      : '';
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return base ? `${base}${cleanPath}` : cleanPath;
}
