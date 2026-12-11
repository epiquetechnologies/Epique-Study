import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

import { BETA_CODE_HASHES, normalizeBetaCode } from '../src/utils/betaCodes';

export const GUEST_TRIAL_MS = 5 * 60 * 1000; // 5 minutes guest trial
export { BETA_CODE_HASHES, normalizeBetaCode };

export interface RedeemedCodeRecord {
  usedAt: number;
  trialStartedAt: number;
  guestId: string;
}

interface BetaStateFile {
  redeemed: Record<string, RedeemedCodeRecord>;
}

export interface BetaTokenPayload {
  codeHash: string;
  trialStartedAt: number;
  issuedAt: number;
  guestId: string;
}

export interface BetaStoreOptions {
  dataDir?: string;
  validHashes?: readonly string[];
  signingSecret?: string;
}

export function hashBetaCode(normalizedCode: string): string {
  return crypto.createHash('sha256').update(normalizedCode).digest('hex');
}

export function createBetaStore(options?: BetaStoreOptions) {
  const dataDir = options?.dataDir ?? path.resolve(process.cwd(), '.data');
  const statePath = path.join(dataDir, 'beta-state.json');
  const secretPath = path.join(dataDir, 'beta-secret.key');
  const validSet = new Set(options?.validHashes ?? BETA_CODE_HASHES);

  fs.mkdirSync(dataDir, { recursive: true });

  const resolveSecret = (): string => {
    if (options?.signingSecret) return options.signingSecret;
    const envSecret = process.env.BETA_SIGNING_SECRET?.trim();
    if (envSecret && envSecret.length >= 16) return envSecret;
    if (fs.existsSync(secretPath)) {
      const existing = fs.readFileSync(secretPath, 'utf8').trim();
      if (existing.length >= 32) return existing;
    }
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(secretPath, generated, { mode: 0o600 });
    return generated;
  };

  const secret = resolveSecret();

  const loadState = (): BetaStateFile => {
    try {
      if (!fs.existsSync(statePath)) {
        return { redeemed: {} };
      }
      const parsed = JSON.parse(fs.readFileSync(statePath, 'utf8')) as Partial<BetaStateFile>;
      return {
        redeemed: parsed && typeof parsed.redeemed === 'object' && parsed.redeemed ? parsed.redeemed : {},
      };
    } catch {
      return { redeemed: {} };
    }
  };

  const saveState = (state: BetaStateFile) => {
    const tmp = `${statePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(state, null, 2), { mode: 0o600 });
    fs.renameSync(tmp, statePath);
  };

  const state: BetaStateFile = loadState();

  const signToken = (payload: BetaTokenPayload): string => {
    const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    const sig = crypto.createHmac('sha256', secret).update(body).digest('base64url');
    return `${body}.${sig}`;
  };

  const verifyToken = (token: string | undefined | null): BetaTokenPayload | null => {
    if (!token || typeof token !== 'string') return null;
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [body, sig] = parts;
    if (!body || !sig) return null;
    const expectedSig = crypto.createHmac('sha256', secret).update(body).digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    try {
      const decoded = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as BetaTokenPayload;
      if (
        typeof decoded?.codeHash !== 'string' ||
        typeof decoded?.trialStartedAt !== 'number' ||
        !validSet.has(decoded.codeHash)
      ) {
        return null;
      }
      return decoded;
    } catch {
      return null;
    }
  };

  const redeemCode = (
    rawCode: string,
    guestIdInput?: string,
  ):
    | { ok: true; betaToken: string; trialStartedAt: number; codeHash: string }
    | { ok: false; status: number; error: string } => {
    const normalized = normalizeBetaCode(rawCode);
    if (!/^EPQ-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(normalized)) {
      return {
        ok: false,
        status: 400,
        error: 'Enter a valid Beta Access Code in format EPQ-XXXX-XXXX.',
      };
    }

    const codeHash = hashBetaCode(normalized);
    if (!validSet.has(codeHash)) {
      return {
        ok: false,
        status: 403,
        error: 'Invalid Beta Access Code. Check your code or contact Epique Technologies.',
      };
    }

    if (state.redeemed[codeHash]) {
      return {
        ok: false,
        status: 409,
        error: 'This one-time Beta Access Code has already been redeemed.',
      };
    }

    const now = Date.now();
    const guestId =
      typeof guestIdInput === 'string' && guestIdInput.trim()
        ? guestIdInput.trim().slice(0, 64)
        : `guest_${crypto.randomBytes(6).toString('hex')}`;

    state.redeemed[codeHash] = {
      usedAt: now,
      trialStartedAt: now,
      guestId,
    };
    saveState(state);

    const payload: BetaTokenPayload = {
      codeHash,
      trialStartedAt: now,
      issuedAt: now,
      guestId,
    };

    return {
      ok: true,
      betaToken: signToken(payload),
      trialStartedAt: now,
      codeHash,
    };
  };

  // Sliding window per-minute and daily rate limiter for free-tier testing safety
  const minuteBuckets = new Map<string, number[]>();
  const dayBuckets = new Map<string, { day: string; count: number }>();

  const checkRateLimit = (params: {
    betaToken?: string;
    userUid?: string;
    now?: number;
  }): {
    allowed: boolean;
    status: number;
    code?: 'BETA_REQUIRED' | 'GUEST_TRIAL_EXPIRED' | 'RATE_LIMITED';
    error?: string;
    retryAfterMs?: number;
    trialRemainingMs?: number;
  } => {
    const now = params.now ?? Date.now();
    const cleanUid =
      typeof params.userUid === 'string' && /^[a-zA-Z0-9_-]{6,128}$/.test(params.userUid.trim())
        ? params.userUid.trim()
        : '';

    const tokenData = verifyToken(params.betaToken);

    if (!tokenData && !cleanUid) {
      return {
        allowed: false,
        status: 401,
        code: 'BETA_REQUIRED',
        error: 'A one-time Beta Access Code is required before using Epique Study Studio.',
      };
    }

    if (!cleanUid && tokenData) {
      const record = state.redeemed[tokenData.codeHash];
      const startedAt = record?.trialStartedAt ?? tokenData.trialStartedAt;
      const elapsed = Math.max(0, now - startedAt);
      const remaining = Math.max(0, GUEST_TRIAL_MS - elapsed);
      if (remaining <= 0) {
        return {
          allowed: false,
          status: 403,
          code: 'GUEST_TRIAL_EXPIRED',
          trialRemainingMs: 0,
          error:
            'Your 5-minute Beta Guest Preview has ended. Please sign in with Google to continue studying.',
        };
      }
    }

    const identity = cleanUid ? `uid:${cleanUid}` : `guest:${tokenData!.codeHash}`;
    const maxPerMinute = cleanUid ? 12 : 5;
    const maxPerDay = cleanUid ? 120 : 12;

    const recent = (minuteBuckets.get(identity) ?? []).filter((ts) => now - ts < 60_000);
    if (recent.length >= maxPerMinute) {
      const oldest = recent[0];
      const retryAfterMs = Math.max(2000, 60_000 - (now - oldest));
      return {
        allowed: false,
        status: 429,
        code: 'RATE_LIMITED',
        retryAfterMs,
        error: `Free-tier Beta pacing: please wait ${Math.ceil(retryAfterMs / 1000)}s before your next message.`,
      };
    }

    const today = new Date(now).toISOString().slice(0, 10);
    const dayRec = dayBuckets.get(identity);
    const currentDayCount = dayRec && dayRec.day === today ? dayRec.count : 0;
    if (currentDayCount >= maxPerDay) {
      return {
        allowed: false,
        status: 429,
        code: 'RATE_LIMITED',
        retryAfterMs: 60_000,
        error: cleanUid
          ? 'Daily Beta AI study quota reached (120 prompts/day). You can still review saved courses offline!'
          : 'Guest preview limit reached. Sign in with Google to unlock full daily study capacity.',
      };
    }

    recent.push(now);
    minuteBuckets.set(identity, recent);
    dayBuckets.set(identity, { day: today, count: currentDayCount + 1 });

    return {
      allowed: true,
      status: 200,
      trialRemainingMs: tokenData
        ? Math.max(0, GUEST_TRIAL_MS - Math.max(0, now - (state.redeemed[tokenData.codeHash]?.trialStartedAt ?? tokenData.trialStartedAt)))
        : undefined,
    };
  };

  return {
    redeemCode,
    verifyToken,
    checkRateLimit,
    getStats: () => ({
      totalCodes: validSet.size,
      redeemedCount: Object.keys(state.redeemed).length,
    }),
  };
}
