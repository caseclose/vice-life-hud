/**
 * Stateless HMAC-SHA256 Cookie authentication for Cloudflare Pages Functions.
 * Pure Web Crypto API (zero external dependencies).
 */

export interface HudEnv {
  HUD_GITHUB_TOKEN?: string;
  HUD_PASSWORD?: string;
  HUD_PASSWORD_SHA256?: string;
  HUD_SESSION_SECRET?: string;
  HUD_MYLIFE_REPO?: string;
  HUD_FINANCE_REPO?: string;
  HUD_BRANCH?: string;
  HUD_TZ_OFFSET_HOURS?: string;
}

const COOKIE_NAME = 'vice_hud_session';
const SESSION_TTL_REMEMBER = 30 * 24 * 3600;
const SESSION_TTL_SHORT = 12 * 3600;

const MAX_FAILS = 6;
const LOCKOUT_MS = 300_000;
const failMap = new Map<string, { fails: number; until: number }>();

const enc = new TextEncoder();

function toHex(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function timingSafeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function sha256Hex(text: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', enc.encode(text));
  return toHex(hash);
}

async function hmacSha256Hex(secretBytes: Uint8Array, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    secretBytes as unknown as BufferSource,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return toHex(sig);
}

async function expectedPasswordDigest(env: HudEnv): Promise<string | null> {
  const rawSha = (env.HUD_PASSWORD_SHA256 || '').trim().toLowerCase();
  if (rawSha.length === 64) return rawSha;
  const plain = env.HUD_PASSWORD || '';
  if (plain) return sha256Hex(plain);
  return null;
}

async function sessionSecretBytes(env: HudEnv): Promise<Uint8Array | null> {
  const explicit = (env.HUD_SESSION_SECRET || '').trim();
  if (explicit) {
    return new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(explicit)));
  }
  const pwdHash = await expectedPasswordDigest(env);
  if (!pwdHash) return null;
  const ghTok = (env.HUD_GITHUB_TOKEN || '').trim();
  return new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(`vice-hud:${pwdHash}:${ghTok}`)));
}

export async function cloudConfigStatus(env: HudEnv): Promise<{ configured: boolean; error: string }> {
  const missing: string[] = [];
  if (!(env.HUD_GITHUB_TOKEN || '').trim()) missing.push('HUD_GITHUB_TOKEN');
  if (!(env.HUD_MYLIFE_REPO || '').trim()) missing.push('HUD_MYLIFE_REPO (如 owner/my-life)');
  if ((await expectedPasswordDigest(env)) === null) missing.push('HUD_PASSWORD (或 HUD_PASSWORD_SHA256)');
  if (missing.length > 0) {
    return { configured: false, error: `云端环境变量未配置：${missing.join('、')}` };
  }
  return { configured: true, error: '' };
}

export async function verifyPassword(
  env: HudEnv,
  candidate: string,
  clientKey: string
): Promise<{ ok: boolean; error?: string; locked?: boolean }> {
  const now = Date.now();
  const prev = failMap.get(clientKey);
  if (prev && prev.until > now) {
    const wait = Math.ceil((prev.until - now) / 1000);
    return { ok: false, error: `尝试次数过多，请 ${wait} 秒后再试`, locked: true };
  }

  const expected = await expectedPasswordDigest(env);
  if (!expected) return { ok: false, error: '服务端未配置访问口令' };

  const candHash = await sha256Hex(candidate || '');
  if (timingSafeEqualStr(candHash, expected)) {
    failMap.delete(clientKey);
    return { ok: true };
  }

  const fails = (prev?.fails || 0) + 1;
  const until = fails >= MAX_FAILS ? now + LOCKOUT_MS : 0;
  failMap.set(clientKey, { fails, until });
  const left = Math.max(0, MAX_FAILS - fails);
  if (left === 0) {
    return { ok: false, error: '密码错误次数过多，已锁定 5 分钟', locked: true };
  }
  return { ok: false, error: `口令不正确（还可尝试 ${left} 次）` };
}

export async function mintSessionCookie(env: HudEnv, remember: boolean, secure: boolean): Promise<string> {
  const secret = await sessionSecretBytes(env);
  if (!secret) throw new Error('未配置会话密钥');
  const ttl = remember ? SESSION_TTL_REMEMBER : SESSION_TTL_SHORT;
  const exp = Math.floor(Date.now() / 1000) + ttl;
  const payload = `v1.${exp}`;
  const sig = await hmacSha256Hex(secret, payload);
  const parts = [
    `${COOKIE_NAME}=${payload}.${sig}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Strict',
  ];
  if (secure) parts.push('Secure');
  if (remember) parts.push(`Max-Age=${ttl}`);
  return parts.join('; ');
}

export function clearSessionCookie(secure: boolean): string {
  const parts = [
    `${COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Strict',
    'Max-Age=0',
  ];
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

function parseCookieValue(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx < 0) continue;
    if (part.slice(0, idx).trim() === name) {
      return part.slice(idx + 1).trim();
    }
  }
  return null;
}

export async function isAuthenticated(env: HudEnv, cookieHeader: string | null): Promise<boolean> {
  const token = parseCookieValue(cookieHeader, COOKIE_NAME);
  if (!token) return false;
  const secret = await sessionSecretBytes(env);
  if (!secret) return false;
  const parts = token.split('.');
  if (parts.length !== 3 || parts[0] !== 'v1') return false;
  const exp = Number(parts[1]);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return false;
  const expectedSig = await hmacSha256Hex(secret, `${parts[0]}.${parts[1]}`);
  return timingSafeEqualStr(parts[2], expectedSig);
}
