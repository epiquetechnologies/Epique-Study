import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

export const GUEST_TRIAL_MS = 5 * 60 * 1000; // 5 minutes guest trial

export const BETA_CODE_HASHES: readonly string[] = [
  '78396fef6b28418337a5daba6b5bb195901f46aea50cfb1dcd95353cc00b47cf',
  'c2464397fdcb89c331804cf64a5b288cb26416cab043e4de85ac5ad0330423a5',
  'ef49deef8108341fc82f0a9d9d0627655338ea158603e943c1271a6cb46e4935',
  '999a211fcb1ba4c9d8b0c79dd1f46448991487fe6adb80e0207a79b0583e9ba9',
  '1462418cf9fea04ec51248e9de569ff7d7a5d853eccdd1f9fdbf63cf1dbc9c9f',
  'ca5fe49605430d1929b7ba52d37727292db5560a9fd28a44e5b4fc084b69de73',
  '2ca16d3dd0e454b5d37edda82d53ddd8f3eb51bd0453b51c60136f1a4f857f5f',
  'cd8e0de963be817a856727f5881e45c792f4f741f066db546d3a8b33b0fc4fdf',
  'ca5544431d1701013e50d434fe5f91304fd08e652af1fddcafc49ca20d03e8d8',
  '8e1455ddcf81f93cee55fe5cd4ad46f279fbe0aeb7815ee2fb47781a8721ca22',
  'c788c0e93f7fb7f31cec47df765c5e738364ffff3f4bc397a46d2f735f52076c',
  'ae1ce680041293a863ba70b9658b88bd038b73fe3d39b99fb6a92beecc1a7274',
  'a1ba8868570ee595b18f3d8f8ffc79cf06a0ac306ea732cb67394a897a32011a',
  'd2b2a5568466810953381d167073b289390846140c6a6bc61f42b7b8f8a8878d',
  'baae467338ea4da068a254734abb16c86984e8506f5db0e8a7a19532afa8cd99',
  '0ae1efd3068d71eba95aef1080c38af3bb9f331f49fe1dca796ff957bb3b81a2',
  'c77ca930fb7eecaccfae23cbbd6500e97d7f0c984f896bf0ed52b9010d36b38b',
  '2fd47aaadb7b1d662298c9a3d08bcfcda4d080a9050a336ae554468e10af6d80',
  '02eda94150612b0c91ad622a4f61973e362324b466ac1d0b2f6e5727da5320c0',
  '5ca36892653c18e71f9a8489fb2c1f9f3c00944e64e94b6d3f6c615b4ce7d893',
  '96f251a117a6b436d81b9ef20544ce77ec7f96d4288a1cdc1d8c62e70aec0673',
  '23b99ea13c20c3ac16a2f06996930c2ae174368c03e4c7b17b0a90f706213ffd',
  '121d4bf898b539368140827ed3c793b524a8d2703091c86ff27125c8f6f22b68',
  'd242124418fdbb6f73a3d65a3802879fea51b8f9c0c282dc9560ff15dc3fc0e1',
  '5aa827b41c2fb34a3905c9918a42c6f5ad6d4b8b0585c31d5083fa98567b2a36',
  '208bf6cc4c5213a243eca6a5c6bb246f7435125218bfe50b5544f422d3a6e660',
  '9b0bcd651e056d3216cc866885abc0d9b77c1750d28d046bc1d10961940c2afb',
  'e462de8f64c1abc6ad82322d614e4f47454d81abd19ca50778fb254e7138e1d7',
  'd41817720aefe3779db47a019f0e930036ea0df29bd2caca0318887592af40ed',
  '152463268bdc2fbad7f2828555526146892c253f8c37e8087e012caa9aca0293',
  '660bc9445fb0d005117b5d33b695ec93cb78e2012926a45a72c1b80ffe78019a',
  '0668c2eb150f10cfdcb1f4c7473878fc7ea76a19ff2f97400b1b0015aa1e4db7',
  '5cb51491478ba596ebd36175de0e40379200ce241fe77fbaeeb16f36db35af78',
  'f722043c3c2616f3740f12fd6b797de24ff4f5ae5321226a3889a03ff5ad2380',
  '99d103b979ac07883e80802348111dd257ac2740772093bc2eb9d3cf8d3049ae',
  '5cec369c08404af6d8e617d5ac7a75dea1eb9fa7244f850778ee19fe51e0a7ab',
  '2d60a346894940e76f4d646ca4d7148bba54b36570a98a5f9a52d4b89b6cc888',
  '7648dbad918be5c5e1a30fa4fc07325ce277837fab3b482dbc3b0e305fc808dd',
  '793754bef0d07521642a46f91641c62cc827ce00415f9eb67716b4b177c1c9e6',
  '8c5b47ad2e3c80b4923ce530840c9ea33468a2dc61dca56aa1ecf5751b86bec7',
  'c0131119fdede90d827dc6b2bc4f22c7f6f6a3e301249cc349211ba475ab0ef6',
  '9a6422f5efd511f3c95c3752c5db751022d73f13327c945436c33c66ad43e465',
  '9ce9d28c47a3123f096d1bd31ab70bce25f7ffab52205c43dca8ced37efad701',
  '6478d1b4ec5e1c9d572aa6a54faaf2100cf08e399df87bad4a32e247e1bd5846',
  'b0b405bf516678b4d74db27dddf852795d6bdaf64388a2cbac6d675e16b7f169',
  'a0a926a0c68676719278a148372fd486bad906e68c4d817a0daa7da83bcebe0f',
  'db71aecfa0e2feefd4dbf5d39c14afde6d58fff863fe2646aa6478d22dffd218',
  'b3ad387bbbc724d1353333dfe0d40d5668e826178da6564b14af10c5cda18d5b',
  '00a08f26dbafdd2941936ab895ae1ed27d27f7bad926454177adb01b791db09d',
  '7343c0b61bab18e3d28e750c1978eadbd573e0797d8b34fa4cf5ed66bef400b6',
];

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

export function normalizeBetaCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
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
