import { useEffect, useState } from 'react';
import { SELF_HOSTED_SUBJECT_COVERS } from '../data/subjectArtwork';
import { getAssetBlobOffline, saveAssetBlobOffline } from './offlineDb';

const COVER_CACHE_NAME = 'epique-cover-assets-v2';

export function normalizeAssetUrl(url: string): string {
  if (!url) return url;
  return url.startsWith('/src/assets/images/')
    ? url.replace('/src/assets/images/', '/assets/images/')
    : url;
}

export const BUNDLED_COVER_ASSET_URLS: string[] = Array.from(
  new Set([
    '/assets/images/hero_study_atelier_1796658630790.jpg',
    '/assets/images/leaderboard_podium_minimal_1796665373827.jpg',
    '/assets/images/course_calculus_waves_1796658632221.jpg',
    '/assets/images/course_geography_earth_1796658631936.jpg',
    '/assets/images/course_organic_chem_1796658632762.jpg',
    '/assets/images/course_physics_mechanics_1796658632072.jpg',
    ...Object.values(SELF_HOSTED_SUBJECT_COVERS),
  ]),
);

const objectUrlCache = new Map<string, string>();
const inflightDownloads = new Map<string, Promise<string>>();
const listeners = new Set<() => void>();

function notifyAssetListeners() {
  for (const listener of listeners) {
    listener();
  }
}

function isCacheableImageUrl(url: string): boolean {
  if (!url) return false;
  if (url.startsWith('data:') || url.startsWith('blob:')) return false;
  return url.startsWith('/') || url.startsWith('http://') || url.startsWith('https://');
}

export async function ensureAssetCachedOffline(rawUrl: string): Promise<string> {
  const url = normalizeAssetUrl(rawUrl);
  if (!isCacheableImageUrl(url)) return url;

  const existingMemory = objectUrlCache.get(url);
  if (existingMemory) return existingMemory;

  const inflight = inflightDownloads.get(url);
  if (inflight) return inflight;

  const task = (async () => {
    try {
      // 1. Check permanent IndexedDB asset store first
      const idbBlob = await getAssetBlobOffline(url);
      if (idbBlob && idbBlob.size > 0) {
        const objUrl = URL.createObjectURL(idbBlob);
        objectUrlCache.set(url, objUrl);
        notifyAssetListeners();
        return objUrl;
      }

      // 2. Check Cache Storage next
      if (typeof caches !== 'undefined') {
        try {
          const cache = await caches.open(COVER_CACHE_NAME);
          const matched = await cache.match(url);
          if (matched) {
            const cachedBlob = await matched.blob();
            if (cachedBlob.size > 0) {
              await saveAssetBlobOffline(url, cachedBlob);
              const objUrl = URL.createObjectURL(cachedBlob);
              objectUrlCache.set(url, objUrl);
              notifyAssetListeners();
              return objUrl;
            }
          }
        } catch {
          // Cache Storage blocked or unavailable
        }
      }

      // 3. Download once and persist in both Cache Storage + IndexedDB
      const response = await fetch(url, { cache: 'force-cache' });
      if (!response.ok) return url;

      if (typeof caches !== 'undefined') {
        try {
          const cache = await caches.open(COVER_CACHE_NAME);
          await cache.put(url, response.clone());
        } catch {
          // non-fatal
        }
      }

      const blob = await response.blob();
      if (blob.size > 0) {
        await saveAssetBlobOffline(url, blob);
        const objUrl = URL.createObjectURL(blob);
        objectUrlCache.set(url, objUrl);
        notifyAssetListeners();
        return objUrl;
      }
      return url;
    } catch {
      return url;
    } finally {
      inflightDownloads.delete(url);
    }
  })();

  inflightDownloads.set(url, task);
  return task;
}

export async function prefetchAllCoverAssets(extraUrls: string[] = []): Promise<void> {
  if (typeof window === 'undefined') return;
  const targets = Array.from(
    new Set([...BUNDLED_COVER_ASSET_URLS, ...extraUrls.map(normalizeAssetUrl)]),
  ).filter(isCacheableImageUrl);
  // Download in gentle batches of 4 so startup stays snappy
  for (let i = 0; i < targets.length; i += 4) {
    const batch = targets.slice(i, i + 4);
    await Promise.all(batch.map((url) => ensureAssetCachedOffline(url)));
  }
}

export function getImmediateCachedAssetUrl(rawUrl: string): string {
  const url = normalizeAssetUrl(rawUrl);
  return objectUrlCache.get(url) || url;
}

export function useCachedAsset(rawUrl: string): string {
  const url = normalizeAssetUrl(rawUrl);
  const [resolvedUrl, setResolvedUrl] = useState<string>(() => getImmediateCachedAssetUrl(url));

  useEffect(() => {
    let active = true;
    const sync = () => {
      if (!active) return;
      setResolvedUrl(getImmediateCachedAssetUrl(url));
    };

    sync();
    listeners.add(sync);

    if (isCacheableImageUrl(url) && !objectUrlCache.has(url)) {
      ensureAssetCachedOffline(url).then((next) => {
        if (active && next) setResolvedUrl(next);
      });
    }

    return () => {
      active = false;
      listeners.delete(sync);
    };
  }, [url]);

  return resolvedUrl;
}
