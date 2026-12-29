/**
 * GitHub REST API dual-repo loader & atomic file committer for Cloudflare Pages Functions.
 *
 * Uses only 2-7 subrequests (well within Cloudflare Workers Free 50-subrequest limit):
 * - my-life: 1 tarball request + native DecompressionStream('gzip') + POSIX PAX/GNU tar reader
 * - personal-finance: 3 tiny parallel CSV requests (skips multi-MB screenshots/)
 */

import type { HudEnv } from './auth';

const GITHUB_API = 'https://api.github.com';
const SHA_TTL_MS = 8_000;

const MYLIFE_ALLOW_TOP = new Set([
  'README.md',
  'AGENTS.md',
  'metrics',
  'journal',
  'thoughts',
  'decisions',
  'growth',
  'values',
  'life',
  'work',
  'finance',
  'goals',
  'achievements',
  'people',
]);
const MYLIFE_ALLOW_EXT = new Set(['.md', '.json', '.jsonl', '.txt', '.csv']);
const PF_DATA_FILES = ['data/accounts.csv', 'data/investments.csv', 'data/expenses.csv', 'data/cashflow.csv'];

export interface RepoSnapshot {
  mlFiles: Map<string, string>;
  pfFiles: Map<string, string>;
  pfConnected: boolean;
  cloudMeta: {
    cached: boolean;
    my_life_repo: string;
    my_life_sha: string;
    my_life_updated_at: string | null;
    finance_repo: string;
    finance_sha: string;
    finance_updated_at: string | null;
    branch: string;
  };
}

interface IsolateCache {
  mlSha: string;
  pfSha: string;
  mlUpdatedAt: string | null;
  pfUpdatedAt: string | null;
  mlFiles: Map<string, string>;
  pfFiles: Map<string, string>;
  pfConnected: boolean;
  checkedAt: number;
}

let cache: IsolateCache | null = null;
const td = new TextDecoder('utf-8');
const te = new TextEncoder();

function repoCfg(env: HudEnv) {
  const token = (env.HUD_GITHUB_TOKEN || '').trim();
  if (!token) throw new Error('缺少环境变量 HUD_GITHUB_TOKEN');
  const mlRepo = (env.HUD_MYLIFE_REPO || '').trim();
  if (!mlRepo) throw new Error('缺少环境变量 HUD_MYLIFE_REPO（格式：owner/repo）');
  const pfRepo = (env.HUD_FINANCE_REPO || '').trim();
  return {
    token,
    mlRepo,
    pfRepo,
    branch: (env.HUD_BRANCH || 'main').trim(),
  };
}

function ghHeaders(token: string, accept = 'application/vnd.github+json'): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
    Accept: accept,
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'vice-life-hud-cf/1.0',
  };
}

async function extractGhError(res: Response): Promise<string> {
  const txt = await res.text().catch(() => '');
  try {
    const j = JSON.parse(txt);
    return String(j.message || txt.slice(0, 200));
  } catch {
    return txt.slice(0, 200);
  }
}

async function getBranchHead(
  repo: string,
  branch: string,
  token: string
): Promise<{ sha: string; updatedAt: string | null } | null> {
  const url = `${GITHUB_API}/repos/${repo}/commits/${encodeURIComponent(branch)}`;
  const res = await fetch(url, { headers: ghHeaders(token) });
  if (res.status === 404) return null;
  if (!res.ok) {
    throw new Error(`读取 ${repo}@${branch} 失败 (HTTP ${res.status}): ${await extractGhError(res)}`);
  }
  const data: any = await res.json();
  const sha = String(data?.sha || '');
  if (!sha) return null;
  const updatedAt = String(data?.commit?.committer?.date || data?.commit?.author?.date || '') || null;
  return { sha, updatedAt };
}

function shouldKeepMyLifePath(rel: string): boolean {
  if (!rel || rel.startsWith('/') || rel.includes('..')) return false;
  const parts = rel.split('/');
  if (!parts[0] || !MYLIFE_ALLOW_TOP.has(parts[0])) return false;
  const dot = rel.lastIndexOf('.');
  if (dot < 0) return false;
  return MYLIFE_ALLOW_EXT.has(rel.slice(dot).toLowerCase());
}

function readTarString(buf: Uint8Array, start: number, len: number): string {
  let end = start;
  const max = start + len;
  while (end < max && buf[end] !== 0) end++;
  return td.decode(buf.subarray(start, end));
}

function parseTarFiles(tarBytes: Uint8Array): Map<string, string> {
  const out = new Map<string, string>();
  let offset = 0;
  let paxPath: string | null = null;

  while (offset + 512 <= tarBytes.length) {
    const header = tarBytes.subarray(offset, offset + 512);
    let allZero = true;
    for (let i = 0; i < 512; i++) {
      if (header[i] !== 0) {
        allZero = false;
        break;
      }
    }
    if (allZero) break;

    const name = readTarString(header, 0, 100);
    const sizeStr = readTarString(header, 124, 12).trim();
    const size = parseInt(sizeStr || '0', 8) || 0;
    const typeFlag = String.fromCharCode(header[156]);
    const prefix = readTarString(header, 345, 155);

    const dataStart = offset + 512;
    const dataEnd = dataStart + size;
    const nextOffset = dataStart + Math.ceil(size / 512) * 512;

    if (typeFlag === 'x' || typeFlag === 'g') {
      const paxText = td.decode(tarBytes.subarray(dataStart, dataEnd));
      for (const line of paxText.split('\n')) {
        const eq = line.indexOf(' path=');
        if (eq >= 0) {
          paxPath = line.slice(eq + 6);
        }
      }
    } else if (typeFlag === 'L') {
      paxPath = readTarString(tarBytes, dataStart, size);
    } else if (typeFlag === '0' || typeFlag === '\0') {
      const fullName = paxPath || (prefix ? `${prefix}/${name}` : name);
      paxPath = null;
      const slash = fullName.indexOf('/');
      if (slash >= 0) {
        const rel = fullName.slice(slash + 1);
        if (shouldKeepMyLifePath(rel)) {
          out.set(rel, td.decode(tarBytes.subarray(dataStart, dataEnd)));
        }
      }
    } else {
      paxPath = null;
    }

    offset = nextOffset;
  }
  return out;
}

async function gunzip(stream: ReadableStream<Uint8Array>): Promise<Uint8Array> {
  const ds = new DecompressionStream('gzip');
  const decompressed = stream.pipeThrough(ds as unknown as TransformStream<Uint8Array, Uint8Array>);
  const ab = await new Response(decompressed).arrayBuffer();
  return new Uint8Array(ab);
}

async function fetchMyLifeTarball(repo: string, sha: string, token: string): Promise<Map<string, string>> {
  const url = `${GITHUB_API}/repos/${repo}/tarball/${sha}`;
  let res = await fetch(url, { headers: ghHeaders(token, '*/*'), redirect: 'manual' });
  if (res.status >= 300 && res.status < 400) {
    const loc = res.headers.get('location');
    if (!loc) throw new Error(`下载 ${repo} 快照重定向缺少 Location`);
    const locHost = new URL(loc).hostname;
    const redirHeaders: Record<string, string> = { 'User-Agent': 'vice-life-hud-cf/1.0' };
    if (locHost.endsWith('.github.com')) {
      redirHeaders.Authorization = `Bearer ${token}`;
    }
    res = await fetch(loc, { headers: redirHeaders });
  }
  if (!res.ok || !res.body) {
    throw new Error(`下载 ${repo} 快照失败 (HTTP ${res.status}): ${await extractGhError(res)}`);
  }
  const tarBytes = await gunzip(res.body);
  return parseTarFiles(tarBytes);
}

function decodeBase64Utf8(b64: string): string {
  const bin = atob(b64.replace(/\s+/g, ''));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return td.decode(bytes);
}

function encodeBase64Utf8(text: string): string {
  const bytes = te.encode(text);
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

async function fetchFinanceCsvs(repo: string, sha: string, token: string): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  await Promise.all(
    PF_DATA_FILES.map(async (rel) => {
      const url = `${GITHUB_API}/repos/${repo}/contents/${rel}?ref=${encodeURIComponent(sha)}`;
      const res = await fetch(url, { headers: ghHeaders(token) });
      if (res.status === 404) return;
      if (!res.ok) {
        throw new Error(`读取 ${repo}/${rel} 失败 (HTTP ${res.status}): ${await extractGhError(res)}`);
      }
      const data: any = await res.json();
      if (typeof data?.content === 'string') {
        out.set(rel, decodeBase64Utf8(data.content));
      }
    })
  );
  return out;
}

export async function loadDualRepos(env: HudEnv, force = false): Promise<RepoSnapshot> {
  const { token, mlRepo, pfRepo, branch } = repoCfg(env);
  const now = Date.now();

  if (!force && cache && now - cache.checkedAt < SHA_TTL_MS) {
    return {
      mlFiles: new Map(cache.mlFiles),
      pfFiles: new Map(cache.pfFiles),
      pfConnected: cache.pfConnected,
      cloudMeta: {
        cached: true,
        my_life_repo: mlRepo,
        my_life_sha: cache.mlSha.slice(0, 7),
        my_life_updated_at: cache.mlUpdatedAt,
        finance_repo: pfRepo,
        finance_sha: cache.pfSha.slice(0, 7),
        finance_updated_at: cache.pfUpdatedAt,
        branch,
      },
    };
  }

  const [mlHead, pfHead] = await Promise.all([
    getBranchHead(mlRepo, branch, token),
    pfRepo ? getBranchHead(pfRepo, branch, token).catch(() => null) : Promise.resolve(null),
  ]);

  const mlSha = mlHead?.sha || '';
  const pfSha = pfHead?.sha || '';
  const mlUpdatedAt = mlHead?.updatedAt || null;
  const pfUpdatedAt = pfHead?.updatedAt || null;

  if (!mlSha) {
    throw new Error(`无法访问主仓库 ${mlRepo}@${branch}，请确认 Fine-Grained Token 已授权该仓库`);
  }

  const needMl = !cache || cache.mlSha !== mlSha;
  const needPf = Boolean(pfSha) && (!cache || cache.pfSha !== pfSha);

  const [mlFiles, pfFiles] = await Promise.all([
    needMl ? fetchMyLifeTarball(mlRepo, mlSha, token) : Promise.resolve(cache!.mlFiles),
    pfSha
      ? needPf
        ? fetchFinanceCsvs(pfRepo, pfSha, token)
        : Promise.resolve(cache!.pfFiles)
      : Promise.resolve(new Map<string, string>()),
  ]);

  const pfConnected = Boolean(pfSha) && pfFiles.size > 0;
  cache = {
    mlSha,
    pfSha,
    mlUpdatedAt,
    pfUpdatedAt,
    mlFiles,
    pfFiles,
    pfConnected,
    checkedAt: Date.now(),
  };

  return {
    mlFiles: new Map(mlFiles),
    pfFiles: new Map(pfFiles),
    pfConnected,
    cloudMeta: {
      cached: !needMl && !needPf,
      my_life_repo: mlRepo,
      my_life_sha: mlSha.slice(0, 7),
      my_life_updated_at: mlUpdatedAt,
      finance_repo: pfRepo,
      finance_sha: pfSha.slice(0, 7),
      finance_updated_at: pfUpdatedAt,
      branch,
    },
  };
}

export class GitHubConflictError extends Error {
  status = 409;
  constructor(message: string) {
    super(message);
    this.name = 'GitHubConflictError';
  }
}

export interface GitHubCommitResult {
  repo: string;
  path: string;
  commit_sha: string;
  committed_at: string;
  content: string;
  message: string;
  skipped?: boolean;
}

export function applyCommitToSnapshot(
  snap: RepoSnapshot,
  repoKind: 'my-life' | 'personal-finance',
  res: GitHubCommitResult
): void {
  if (repoKind === 'my-life') {
    snap.mlFiles.set(res.path, res.content);
    if (!res.skipped) {
      if (res.commit_sha) snap.cloudMeta.my_life_sha = res.commit_sha;
      if (res.committed_at) snap.cloudMeta.my_life_updated_at = res.committed_at;
    }
  } else {
    snap.pfFiles.set(res.path, res.content);
    snap.pfConnected = true;
    if (!res.skipped) {
      if (res.commit_sha) snap.cloudMeta.finance_sha = res.commit_sha;
      if (res.committed_at) snap.cloudMeta.finance_updated_at = res.committed_at;
    }
  }
}

function updateIsolateCacheAfterWrite(
  repoKind: 'my-life' | 'personal-finance',
  cleanPath: string,
  content: string,
  newCommitSha?: string,
  newCommitDate?: string
): void {
  if (!cache) return;
  if (repoKind === 'my-life') {
    cache.mlFiles.set(cleanPath, content);
    if (newCommitSha) cache.mlSha = newCommitSha;
    if (newCommitDate) cache.mlUpdatedAt = newCommitDate;
  } else {
    cache.pfFiles.set(cleanPath, content);
    cache.pfConnected = true;
    if (newCommitSha) cache.pfSha = newCommitSha;
    if (newCommitDate) cache.pfUpdatedAt = newCommitDate;
  }
  cache.checkedAt = Date.now();
}

async function fetchRemoteFileContent(
  repo: string,
  cleanPath: string,
  encodedPath: string,
  branch: string,
  token: string
): Promise<{ blobSha: string | undefined; latestContent: string }> {
  const url = `${GITHUB_API}/repos/${repo}/contents/${encodedPath}?ref=${encodeURIComponent(branch)}`;
  const getRes = await fetch(url, { headers: ghHeaders(token) });
  if (getRes.status === 404) {
    return { blobSha: undefined, latestContent: '' };
  }
  if (getRes.status !== 200) {
    throw new Error(`读取远端文件 ${repo}/${cleanPath} 失败 (HTTP ${getRes.status}): ${await extractGhError(getRes)}`);
  }

  const info: any = await getRes.json();
  const blobSha = typeof info?.sha === 'string' && info.sha ? info.sha : undefined;
  const encoding = typeof info?.encoding === 'string' ? info.encoding.toLowerCase() : '';
  const size = Number(info?.size || 0);
  const rawContent = typeof info?.content === 'string' ? info.content : '';

  if (encoding === 'none' || (!rawContent && size > 0)) {
    if (!blobSha) {
      throw new Error(`远端文件 ${repo}/${cleanPath} 内容为空且缺少 blob SHA，拒绝覆盖历史数据`);
    }
    const blobUrl = `${GITHUB_API}/repos/${repo}/git/blobs/${encodeURIComponent(blobSha)}`;
    const blobRes = await fetch(blobUrl, { headers: ghHeaders(token) });
    if (!blobRes.ok) {
      throw new Error(
        `读取远端大文件 blob ${repo}/${cleanPath} 失败 (HTTP ${blobRes.status}): ${await extractGhError(blobRes)}`
      );
    }
    const blobInfo: any = await blobRes.json();
    const blobB64 = typeof blobInfo?.content === 'string' ? blobInfo.content : '';
    if (!blobB64 && size > 0) {
      throw new Error(`远端文件 ${repo}/${cleanPath} blob 内容为空，拒绝覆盖历史数据`);
    }
    return { blobSha, latestContent: blobB64 ? decodeBase64Utf8(blobB64) : '' };
  }

  if (rawContent) {
    if (encoding && encoding !== 'base64') {
      throw new Error(`不支持的远端文件编码 ${encoding} (${repo}/${cleanPath})`);
    }
    return { blobSha, latestContent: decodeBase64Utf8(rawContent) };
  }

  return { blobSha, latestContent: '' };
}

export async function updateGitHubFile(
  env: HudEnv,
  repoKind: 'my-life' | 'personal-finance',
  relPath: string,
  updater: (latestContent: string) => { content: string; changed?: boolean } | null,
  message: string,
  maxRetries = 2
): Promise<GitHubCommitResult> {
  const { token, mlRepo, pfRepo, branch } = repoCfg(env);
  const repo = repoKind === 'my-life' ? mlRepo : pfRepo;
  if (!repo) throw new Error('未配置环境变量 HUD_FINANCE_REPO，无法写入财务仓库');
  const cleanPath = relPath.replace(/^\/+/, '');
  const encodedPath = cleanPath
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
  const url = `${GITHUB_API}/repos/${repo}/contents/${encodedPath}`;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const { blobSha, latestContent } = await fetchRemoteFileContent(repo, cleanPath, encodedPath, branch, token);

    const updated = updater(latestContent);
    if (!updated || updated.changed === false) {
      updateIsolateCacheAfterWrite(repoKind, cleanPath, latestContent);
      return {
        repo,
        path: cleanPath,
        commit_sha: '',
        committed_at: '',
        content: latestContent,
        message,
        skipped: true,
      };
    }

    const payload: Record<string, any> = {
      message,
      content: encodeBase64Utf8(updated.content),
      branch,
    };
    if (blobSha) payload.sha = blobSha;

    const putRes = await fetch(url, {
      method: 'PUT',
      headers: { ...ghHeaders(token), 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify(payload),
    });

    if (putRes.status === 409 || putRes.status === 422) {
      if (attempt < maxRetries) {
        continue;
      }
      throw new GitHubConflictError(`远端 ${repo}/${cleanPath} 刚刚被其他设备更新，请刷新页面后重试`);
    }
    if (putRes.status !== 200 && putRes.status !== 201) {
      throw new Error(`提交到 ${repo}/${cleanPath} 失败 (HTTP ${putRes.status}): ${await extractGhError(putRes)}`);
    }

    const resp: any = await putRes.json();
    const newCommitSha = String(resp?.commit?.sha || '');
    const newCommitDate =
      String(resp?.commit?.committer?.date || resp?.commit?.author?.date || '') || new Date().toISOString();

    updateIsolateCacheAfterWrite(repoKind, cleanPath, updated.content, newCommitSha, newCommitDate);

    return {
      repo,
      path: cleanPath,
      commit_sha: newCommitSha.slice(0, 7),
      committed_at: newCommitDate,
      content: updated.content,
      message,
    };
  }

  throw new GitHubConflictError(`远端 ${repo}/${cleanPath} 并发写入冲突，请刷新页面后重试`);
}

export async function commitGitHubFile(
  env: HudEnv,
  repoKind: 'my-life' | 'personal-finance',
  relPath: string,
  content: string,
  message: string,
  expectedBlobSha?: string | null
): Promise<GitHubCommitResult> {
  const { token, mlRepo, pfRepo, branch } = repoCfg(env);
  const repo = repoKind === 'my-life' ? mlRepo : pfRepo;
  if (!repo) throw new Error('未配置环境变量 HUD_FINANCE_REPO，无法写入财务仓库');
  const cleanPath = relPath.replace(/^\/+/, '');
  const encodedPath = cleanPath
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
  const url = `${GITHUB_API}/repos/${repo}/contents/${encodedPath}`;

  let blobSha: string | undefined;
  if (expectedBlobSha !== undefined) {
    blobSha = expectedBlobSha || undefined;
  } else {
    const getRes = await fetch(`${url}?ref=${encodeURIComponent(branch)}`, { headers: ghHeaders(token) });
    if (getRes.status === 200) {
      const info: any = await getRes.json();
      blobSha = info?.sha;
    } else if (getRes.status !== 404) {
      throw new Error(`读取远端文件 ${repo}/${cleanPath} 失败 (HTTP ${getRes.status}): ${await extractGhError(getRes)}`);
    }
  }

  const payload: Record<string, any> = {
    message,
    content: encodeBase64Utf8(content),
    branch,
  };
  if (blobSha) payload.sha = blobSha;

  const putRes = await fetch(url, {
    method: 'PUT',
    headers: { ...ghHeaders(token), 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify(payload),
  });
  if (putRes.status === 409 || putRes.status === 422) {
    throw new GitHubConflictError(`远端 ${repo}/${cleanPath} 刚刚被其他设备更新，请刷新页面后重试`);
  }
  if (putRes.status !== 200 && putRes.status !== 201) {
    throw new Error(`提交到 ${repo}/${cleanPath} 失败 (HTTP ${putRes.status}): ${await extractGhError(putRes)}`);
  }

  const resp: any = await putRes.json();
  const newCommitSha = String(resp?.commit?.sha || '');
  const newCommitDate =
    String(resp?.commit?.committer?.date || resp?.commit?.author?.date || '') || new Date().toISOString();

  updateIsolateCacheAfterWrite(repoKind, cleanPath, content, newCommitSha, newCommitDate);

  return {
    repo,
    path: cleanPath,
    commit_sha: newCommitSha.slice(0, 7),
    committed_at: newCommitDate,
    content,
    message,
  };
}
