/**
 * Cloudflare Pages Functions catch-all API handler for VICE LIFE HUD (/api/*).
 *
 * - Zero credit card, zero phone verification, zero cold-start sleep
 * - Fail-closed HMAC-SHA256 HttpOnly cookie auth
 * - Direct GitHub REST API read/write to your private my-life & optional personal-finance repos
 */

import {
  clearSessionCookie,
  cloudConfigStatus,
  isAuthenticated,
  mintSessionCookie,
  verifyPassword,
  type HudEnv,
} from '../_lib/auth';
import {
  appendEventToFiles,
  computeHudState,
  computeStandTotalForDay,
  computeTeaTotalForDay,
  computeWaterTotalForDay,
  getBeijingNow,
  isTsStrictlyAfter,
  latestStandOnceTsForDay,
  loadConfigFromFiles,
  loadEventsFromFiles,
  roundNonNegInt,
  safeReadDoc,
  updateAdviceLedgerText,
} from '../_lib/engine';
import {
  appendAccountCsv,
  appendExpenseCsv,
  appendInvestmentCsv,
  parseCsv,
} from '../_lib/finance';
import {
  applyCommitToSnapshot,
  loadDualRepos,
  updateGitHubFile,
  type GitHubCommitResult,
} from '../_lib/github';

interface PagesContext {
  request: Request;
  env: HudEnv;
}

class ApiBadRequestError extends Error {
  status = 400;
  constructor(message: string) {
    super(message);
    this.name = 'ApiBadRequestError';
  }
}

function eventRelPathForDate(evDate: string, fallbackYear: number): string {
  const yr = /^\d{4}$/.test(evDate.slice(0, 4)) ? evDate.slice(0, 4) : String(fallbackYear);
  return `metrics/events-${yr}.jsonl`;
}

export function prepareEventForAppend(
  mlFiles: Map<string, string>,
  rawBody: Record<string, any>,
  cfg: Record<string, any>,
  nowInfo: ReturnType<typeof getBeijingNow>,
  tzOffset = 8
): { event: Record<string, any>; etype: string; allowUpdate: boolean; rule: Record<string, any> | undefined; relPath: string } {
  const body: Record<string, any> = { ...rawBody };
  const rules = cfg.xp_rules?.events || {};
  let etype = String(body.type || '').trim();
  if (!etype) throw new ApiBadRequestError('缺少事件类型 type');

  const blCfg = cfg.baselines || {};
  const evDate = String(body.date || nowInfo.todayIso).slice(0, 10);
  body.date = evDate;
  const relPath = eventRelPathForDate(evDate, nowInfo.year);

  const hasDelta = body.delta !== undefined && body.delta !== null && body.delta !== '';
  let deltaNum: number | null = null;
  if (hasDelta) {
    const parsedDelta = Number(body.delta);
    if (!Number.isFinite(parsedDelta) || parsedDelta <= 0) {
      throw new ApiBadRequestError('delta 必须是大于 0 的数字');
    }
    deltaNum = parsedDelta;
  }

  const val = body.value;
  let allowUpdate = false;

  if (etype === 'workout' && val != null && val !== '') {
    etype = Number(val) >= 45 ? 'workout_long' : 'workout_short';
    body.type = etype;
    if (!body.unit) body.unit = 'min';
  } else if (etype === 'sleep' && val != null && val !== '') {
    const target = Number(blCfg.sleep_target_hours || 7.0);
    etype = Number(val) >= target ? 'sleep_hit' : 'sleep_log';
    body.type = etype;
    if (!body.unit) body.unit = 'h';
  } else if ((etype === 'steps' || etype === 'steps_hit' || etype === 'steps_log') && val != null && val !== '') {
    const target = Math.trunc(Number(blCfg.daily_steps_target || 9000));
    const vInt = roundNonNegInt(Number(val));
    etype = vInt >= target ? 'steps_hit' : 'steps_log';
    body.type = etype;
    body.dim = 'physique';
    body.value = vInt;
    body.unit = 'steps';
    if (!body.id) body.id = `${evDate}:steps_daily`;
    if (!String(body.note || '').trim()) {
      body.note = `今日步数 ${vInt.toLocaleString('en-US')} 步${vInt >= target ? '（达标）' : ''}`;
    }
    allowUpdate = true;
  } else if (etype === 'stand' || etype === 'stand_hit' || etype === 'stand_log') {
    if (deltaNum !== null || (val != null && val !== '')) {
      const target = Math.trunc(Number(blCfg.daily_stand_hours_target || 10));
      let vInt: number;
      if (deltaNum !== null) {
        const events = loadEventsFromFiles(mlFiles);
        const curTotal = computeStandTotalForDay(events, evDate, tzOffset) ?? 0;
        vInt = roundNonNegInt(curTotal + deltaNum);
        if (!body.ts) {
          const latestOnceTs = latestStandOnceTsForDay(events, evDate, tzOffset);
          if (latestOnceTs && isTsStrictlyAfter(latestOnceTs, nowInfo.iso, tzOffset)) {
            body.ts = latestOnceTs;
          }
        }
      } else {
        vInt = roundNonNegInt(Number(val));
      }
      etype = vInt >= target ? 'stand_hit' : 'stand_log';
      body.type = etype;
      body.dim = 'physique';
      body.value = vInt;
      body.unit = '次';
      if (!body.id) body.id = `${evDate}:stand_daily`;
      if (!String(body.note || '').trim()) {
        body.note = `今日起立 ${vInt} 次${vInt >= target ? '（达标）' : ''}`;
      }
      allowUpdate = true;
    }
  } else if (etype === 'water' || etype === 'water_hit' || etype === 'water_log') {
    if (deltaNum !== null || (val != null && val !== '')) {
      const target = Math.trunc(Number(blCfg.daily_water_target_ml || 2500));
      let vInt: number;
      if (deltaNum !== null) {
        const events = loadEventsFromFiles(mlFiles);
        const curTotal = computeWaterTotalForDay(events, evDate) ?? 0;
        vInt = roundNonNegInt(curTotal + deltaNum);
      } else {
        vInt = roundNonNegInt(Number(val));
      }
      etype = vInt >= target ? 'water_hit' : 'water_log';
      body.type = etype;
      body.dim = 'physique';
      body.value = vInt;
      body.unit = 'ml';
      if (!body.id) body.id = `${evDate}:water_daily`;
      if (!String(body.note || '').trim()) {
        body.note = `今日喝水 ${vInt} ml${vInt >= target ? '（达标）' : ''}`;
      }
      allowUpdate = true;
    }
  } else if (etype === 'tea' || etype === 'tea_hit' || etype === 'tea_log') {
    if (deltaNum !== null || (val != null && val !== '')) {
      const target = Math.trunc(Number(blCfg.daily_tea_target || 1));
      let vInt: number;
      if (deltaNum !== null) {
        const events = loadEventsFromFiles(mlFiles);
        const curTotal = computeTeaTotalForDay(events, evDate) ?? 0;
        vInt = roundNonNegInt(curTotal + deltaNum);
      } else {
        vInt = roundNonNegInt(Number(val));
      }
      etype = vInt >= target ? 'tea_hit' : 'tea_log';
      body.type = etype;
      body.dim = 'physique';
      body.value = vInt;
      body.unit = '次';
      if (!body.id) body.id = `${evDate}:tea_daily`;
      if (!String(body.note || '').trim()) {
        body.note = `今日下午茶 ${vInt} 次${vInt >= target ? '（达标）' : ''}`;
      }
      allowUpdate = true;
    }
  }

  delete body.delta;
  const rule = rules[etype];
  if (rule && !body.dim) body.dim = rule.dim;

  return { event: body, etype, allowUpdate, rule, relPath };
}

function jsonResponse(payload: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store, private, max-age=0',
    'X-Frame-Options': 'DENY',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'X-Robots-Tag': 'noindex, nofollow',
    ...(extraHeaders || {}),
  };
  return new Response(JSON.stringify(payload), { status, headers });
}

function detectLevelUps(prevState: Record<string, any>, newState: Record<string, any>) {
  const prevLvs = new Map<string, number>();
  for (const a of prevState.attributes || []) prevLvs.set(a.id, a.level);
  const ups: Array<{ dim: string; code: string; zh: string; level: number }> = [];
  for (const a of newState.attributes || []) {
    const oldLv = prevLvs.get(a.id) ?? a.level;
    if (a.level > oldLv) {
      ups.push({ dim: a.id, code: a.code, zh: a.zh, level: a.level });
    }
  }
  return ups;
}

function recordCommit(
  commits: Array<{ repo: string; path: string; commit_sha: string; committed_at: string; message: string }>,
  res: GitHubCommitResult
) {
  if (!res.skipped) {
    commits.push({
      repo: res.repo,
      path: res.path,
      commit_sha: res.commit_sha,
      committed_at: res.committed_at,
      message: res.message,
    });
  }
}

function parseVivoCsvText(
  filename: string,
  text: string,
  todayIso: string,
  baselines?: Record<string, any>
): { events: Array<Record<string, any>>; warnings: string[] } {
  const rows = parseCsv(text);
  const events: Array<Record<string, any>> = [];
  const warnings: string[] = [];
  if (!rows.length) {
    warnings.push(`文件 ${filename} 中未解析出表格行`);
    return { events, warnings };
  }
  const sleepTarget = Number(baselines?.sleep_target_hours || 7.0);
  const stepsTarget = Math.trunc(Number(baselines?.daily_steps_target || 9000));
  const standTarget = Math.trunc(Number(baselines?.daily_stand_hours_target || 10));
  const waterTarget = Math.trunc(Number(baselines?.daily_water_target_ml || 2500));

  const headers = Object.keys(rows[0]).join(' ').toLowerCase();
  const isSleep = /(睡眠|sleep|深睡|浅睡)/.test(headers);
  const isWeight = /(体重|weight|腰围|体脂)/.test(headers);
  const isWorkout = /(运动|exercise|workout|配速|骑行|跑步|爬升)/.test(headers);
  const hasSteps = /(步数|step|walk_step)/.test(headers);
  const hasStand = /(站立|起立|活动小时|stand|active_hour)/.test(headers);
  const hasWater = /(喝水|饮水|water|hydration)/.test(headers);

  const pick = (row: Record<string, string>, keys: string[]) => {
    for (const [k, v] of Object.entries(row)) {
      if (!v) continue;
      const kl = k.toLowerCase();
      if (keys.some((kw) => kl.includes(kw))) return v;
    }
    return '';
  };

  for (const row of rows) {
    const rawDate = pick(row, ['日期', '时间', 'date', 'time', 'day']);
    const dm = /(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(rawDate);
    const dStr = dm ? `${dm[1]}-${dm[2].padStart(2, '0')}-${dm[3].padStart(2, '0')}` : todayIso;

    if (isSleep) {
      const rawDur = pick(row, ['总时长', '睡眠时长', 'duration', 'hours', 'sleep']);
      const val = Number(String(rawDur).replace(/[^\d.]/g, ''));
      if (val > 0) {
        const hrs = val > 24 ? Math.round((val / 60) * 100) / 100 : Math.round(val * 100) / 100;
        events.push({
          id: `vivo:sleep:${dStr}`,
          date: dStr,
          dim: 'physique',
          type: hrs >= sleepTarget ? 'sleep_hit' : 'sleep_log',
          value: hrs,
          unit: 'h',
          note: `vivo 健康睡眠 ${hrs}h`,
          tags: ['vivo', '睡眠'],
          source: 'vivo_export',
          evidence: `vivo:${filename}`,
        });
      }
      continue;
    }
    if (isWeight) {
      const rawW = pick(row, ['体重', 'weight']);
      const w = Number(String(rawW).replace(/[^\d.]/g, ''));
      if (w >= 30 && w <= 250) {
        events.push({
          id: `vivo:weight:${dStr}`,
          date: dStr,
          dim: 'physique',
          type: 'body_measure',
          value: Math.round(w * 10) / 10,
          unit: 'kg',
          note: `vivo 健康体重记录 ${w.toFixed(1)}kg`,
          tags: ['vivo', '体重'],
          source: 'vivo_export',
          evidence: `vivo:${filename}`,
        });
      }
      continue;
    }

    let matchedDaily = false;
    if (hasSteps && !isWorkout) {
      const st = Number(String(pick(row, ['总步数', '步数', 'steps', 'step', 'walk_step'])).replace(/[^\d.]/g, ''));
      if (st >= 100 && st <= 100000) {
        const stInt = roundNonNegInt(st);
        events.push({
          id: `${dStr}:steps_daily`,
          date: dStr,
          dim: 'physique',
          type: stInt >= stepsTarget ? 'steps_hit' : 'steps_log',
          value: stInt,
          unit: 'steps',
          note: `vivo 健康每日步数 ${stInt} 步`,
          tags: ['vivo', '步数'],
          source: 'vivo_export',
          evidence: `vivo:${filename}`,
        });
        matchedDaily = true;
      }
    }
    if (hasStand) {
      const sh = Number(String(pick(row, ['站立小时', '站立次数', '活动小时', '站立', '起立', 'stand', 'active_hour'])).replace(/[^\d.]/g, ''));
      if (sh >= 1 && sh <= 24) {
        const shInt = roundNonNegInt(sh);
        events.push({
          id: `${dStr}:stand_daily`,
          date: dStr,
          dim: 'physique',
          type: shInt >= standTarget ? 'stand_hit' : 'stand_log',
          value: shInt,
          unit: '次',
          note: `vivo 健康起立 ${shInt} 次`,
          tags: ['vivo', '起立'],
          source: 'vivo_export',
          evidence: `vivo:${filename}`,
        });
        matchedDaily = true;
      }
    }
    if (hasWater) {
      const wt = Number(String(pick(row, ['饮水量', '喝水', '饮水', 'water', 'hydration'])).replace(/[^\d.]/g, ''));
      if (wt > 0) {
        const ml = roundNonNegInt(wt <= 10 ? wt * 1000 : wt);
        if (ml >= 50 && ml <= 10000) {
          events.push({
            id: `${dStr}:water_daily`,
            date: dStr,
            dim: 'physique',
            type: ml >= waterTarget ? 'water_hit' : 'water_log',
            value: ml,
            unit: 'ml',
            note: `vivo 健康饮水 ${ml} ml`,
            tags: ['vivo', '喝水'],
            source: 'vivo_export',
            evidence: `vivo:${filename}`,
          });
          matchedDaily = true;
        }
      }
    }
    if (matchedDaily && !isWorkout) continue;

    const rawDur = pick(row, ['时长', 'duration', 'minute', '分钟']);
    const rawKind = pick(row, ['类型', '运动', 'sport', 'type']) || '中等强度运动';
    const mins = Number(String(rawDur).replace(/[^\d.]/g, ''));
    if (mins >= 10) {
      const m = Math.round(mins * 10) / 10;
      events.push({
        id: `vivo:workout:${dStr}:${Math.round(m)}`,
        date: dStr,
        dim: 'physique',
        type: m >= 45 ? 'workout_long' : 'workout_short',
        value: m,
        unit: 'min',
        note: `vivo 运动 · ${rawKind} ${Math.round(m)}分钟`,
        tags: ['vivo', '运动'],
        source: 'vivo_export',
        evidence: `vivo:${filename}`,
      });
    }
  }
  return { events, warnings };
}

export async function handlePagesApi(request: Request, env: HudEnv): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method.toUpperCase();

  if (method === 'OPTIONS') {
    return new Response(null, { status: 204 });
  }

  const secure = url.protocol === 'https:';
  const tzOffset = Number(env.HUD_TZ_OFFSET_HOURS || '8') || 8;
  const { configured, error: configErr } = await cloudConfigStatus(env);
  const authed = configured ? await isAuthenticated(env, request.headers.get('cookie')) : false;

  // --- Public Auth Routes ---
  if (path === '/api/auth/session' && method === 'GET') {
    return jsonResponse({
      mode: 'cloud',
      auth_required: true,
      authenticated: authed,
      configured,
      config_error: configured ? null : configErr,
    });
  }

  if (path === '/api/auth/logout' && method === 'POST') {
    return jsonResponse(
      { ok: true, authenticated: false },
      200,
      { 'Set-Cookie': clearSessionCookie(secure) }
    );
  }

  if (path === '/api/auth/login' && method === 'POST') {
    if (!configured) return jsonResponse({ error: configErr }, 503);
    let body: any = {};
    try {
      body = await request.json();
    } catch {
      return jsonResponse({ error: '请求体 JSON 无效' }, 400);
    }
    const clientKey =
      request.headers.get('cf-connecting-ip') ||
      (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() ||
      'default';
    const check = await verifyPassword(env, String(body.password || ''), clientKey);
    if (!check.ok) {
      return jsonResponse({ error: check.error || '口令错误', authenticated: false }, check.locked ? 429 : 401);
    }
    const cookie = await mintSessionCookie(env, body.remember !== false, secure);
    return jsonResponse({ ok: true, authenticated: true, mode: 'cloud' }, 200, { 'Set-Cookie': cookie });
  }

  // --- Fail-Closed Guard ---
  if (!configured) {
    return jsonResponse({ error: configErr, configured: false }, 503);
  }
  if (!authed) {
    return jsonResponse({ error: '请先输入口令解锁 VICE LIFE HUD', auth_required: true }, 401);
  }

  try {
    // --- Authenticated Read Routes ---
    if (method === 'GET' && path === '/api/state') {
      const force = url.searchParams.get('refresh') === '1';
      const snap = await loadDualRepos(env, force);
      const state = computeHudState(snap.mlFiles, snap.pfFiles, snap.pfConnected, snap.cloudMeta, tzOffset);
      return jsonResponse(state);
    }

    if (method === 'GET' && path === '/api/doc') {
      const rel = url.searchParams.get('path') || '';
      const snap = await loadDualRepos(env, false);
      const doc = safeReadDoc(snap.mlFiles, rel);
      if (!doc) return jsonResponse({ error: '文档不存在或路径受限' }, 404);
      return jsonResponse(doc);
    }

    if (method === 'GET' && path === '/api/git/status') {
      const snap = await loadDualRepos(env, true);
      return jsonResponse({
        mode: 'cloud',
        my_life: { available: true, branch: snap.cloudMeta.branch, sha: snap.cloudMeta.my_life_sha, dirty: false, changed_count: 0 },
        personal_finance: { available: snap.pfConnected, branch: snap.cloudMeta.branch, sha: snap.cloudMeta.finance_sha, dirty: false, changed_count: 0 },
      });
    }

    // --- Authenticated Mutation Routes (GitHub Direct Write) ---
    if (method === 'POST' || method === 'PATCH') {
      let body: Record<string, any> = {};
      try {
        body = (await request.json()) as Record<string, any>;
      } catch (e: any) {
        return jsonResponse({ error: `JSON 解析失败: ${e?.message || e}` }, 400);
      }

      const nowInfo = getBeijingNow(tzOffset);
      const snap = await loadDualRepos(env, true);
      const prevState = computeHudState(snap.mlFiles, snap.pfFiles, snap.pfConnected, snap.cloudMeta, tzOffset);
      const commits: Array<{ repo: string; path: string; commit_sha: string; committed_at: string; message: string }> = [];
      let resPayload: Record<string, any> = { ok: true };
      let toast: Record<string, any> | null = null;

      if (method === 'PATCH' && path === '/api/config/baselines') {
        const allowed = new Set([
          'sleep_target_hours', 'sleep_ideal_hours',
          'weekly_workout_target', 'weekly_workout_minutes_target',
          'daily_steps_target', 'daily_stand_hours_target', 'daily_water_target_ml',
          'game_monthly_cap_cny', 'monthly_essential_expense_cny',
          'monthly_essential_expense_calibrated',
          'weight_baseline_kg', 'weight_target_kg', 'waist_baseline_cm',
        ]);
        let updatedBaselines: Record<string, any> = {};
        const cRes = await updateGitHubFile(
          env,
          'my-life',
          'metrics/config.json',
          (latestText) => {
            const tmp = new Map(snap.mlFiles);
            if (latestText) tmp.set('metrics/config.json', latestText);
            const cfg = loadConfigFromFiles(tmp);
            const bl = (cfg.baselines = cfg.baselines || {});
            for (const [k, v] of Object.entries(body)) {
              if (allowed.has(k)) bl[k] = v;
            }
            updatedBaselines = { ...bl };
            return { content: `${JSON.stringify(cfg, null, 2)}\n`, changed: true };
          },
          'hud: 更新体格与财务基线配置'
        );
        applyCommitToSnapshot(snap, 'my-life', cRes);
        recordCommit(commits, cRes);
        toast = { kind: 'info', headline: '基线配置已更新', detail: '角色目标与计算口径已实时生效' };
        resPayload = { ok: true, baselines: updatedBaselines };
      } else if (method === 'POST' && path === '/api/events') {
        const rawType = String(body.type || '').trim();
        if (!rawType) return jsonResponse({ error: '缺少事件类型 type' }, 400);
        const rawVal = body.value;
        const evDate = String(body.date || nowInfo.todayIso).slice(0, 10);
        const relPath = eventRelPathForDate(evDate, nowInfo.year);

        // Validate delta upfront so invalid requests fail fast before any GitHub call
        if (body.delta !== undefined && body.delta !== null && body.delta !== '') {
          const dn = Number(body.delta);
          if (!Number.isFinite(dn) || dn <= 0) {
            return jsonResponse({ error: 'delta 必须是大于 0 的数字' }, 400);
          }
        }

        if (rawType === 'body_measure' && rawVal != null && rawVal !== '') {
          const unit = String(body.unit || 'kg');
          if (unit === 'kg' || unit === 'cm') {
            const numV = Number(rawVal);
            const msg = unit === 'kg' ? `hud: 建立体重基线 ${numV}kg` : `hud: 建立腰围基线 ${numV}cm`;
            const blRes = await updateGitHubFile(
              env,
              'my-life',
              'metrics/config.json',
              (latestText) => {
                const tmp = new Map(snap.mlFiles);
                if (latestText) tmp.set('metrics/config.json', latestText);
                const cfg = loadConfigFromFiles(tmp);
                const bl = (cfg.baselines = cfg.baselines || {});
                if (unit === 'kg' && bl.weight_baseline_kg == null) {
                  bl.weight_baseline_kg = numV;
                  return { content: `${JSON.stringify(cfg, null, 2)}\n`, changed: true };
                }
                if (unit === 'cm' && bl.waist_baseline_cm == null) {
                  bl.waist_baseline_cm = numV;
                  return { content: `${JSON.stringify(cfg, null, 2)}\n`, changed: true };
                }
                return { content: latestText, changed: false };
              },
              msg
            );
            applyCommitToSnapshot(snap, 'my-life', blRes);
            recordCommit(commits, blRes);
          }
        }

        const cfg = loadConfigFromFiles(snap.mlFiles);
        let finalRecord: Record<string, any> = {};
        let finalInserted = false;
        let finalEtype = rawType;
        let finalRule: Record<string, any> | undefined;

        const previewLabel = String(body.note || rawType).slice(0, 40);
        const evCommit = await updateGitHubFile(
          env,
          'my-life',
          relPath,
          (latestContent) => {
            const tmp = new Map(snap.mlFiles);
            tmp.set(relPath, latestContent);
            const prepared = prepareEventForAppend(tmp, body, cfg, nowInfo, tzOffset);
            const r = appendEventToFiles(tmp, prepared.event, nowInfo, prepared.allowUpdate);
            finalRecord = r.record;
            finalInserted = r.inserted;
            finalEtype = prepared.etype;
            finalRule = prepared.rule;
            if (!r.inserted) {
              return { content: latestContent, changed: false };
            }
            return { content: r.newContent, changed: true };
          },
          `hud: 记录事件 ${previewLabel}`
        );
        applyCommitToSnapshot(snap, 'my-life', evCommit);
        recordCommit(commits, evCommit);

        const xpGain = finalInserted && finalRule ? Number(finalRule.xp || 0) : 0;
        const dimCode = String(finalRecord.dim || 'physique').toUpperCase();
        toast = finalInserted
          ? {
              kind: xpGain > 0 ? 'xp' : finalEtype === 'freeroam_exp' || finalEtype === 'rest_recovery' ? 'clear' : 'info',
              headline: xpGain > 0 ? `${dimCode} ▲ +${xpGain} XP` : `${dimCode} · 已记录`,
              detail: finalRecord.note || finalRule?.label || finalEtype,
              dim: finalRecord.dim,
              xp: xpGain,
            }
          : {
              kind: 'info',
              headline: `${dimCode} · 该记录已存在`,
              detail: '该记录已存在，未重复写入',
              dim: finalRecord.dim,
              xp: 0,
            };
        resPayload = {
          ok: true,
          inserted: finalInserted,
          event: finalRecord,
          xp: xpGain,
          ...(finalInserted ? {} : { message: '该记录已存在，未重复写入' }),
        };
      } else if (method === 'POST' && path === '/api/events/batch') {
        const items = body.events;
        if (!Array.isArray(items) || !items.length) return jsonResponse({ error: 'events 必须是非空数组' }, 400);
        const cfg = loadConfigFromFiles(snap.mlFiles);
        const byFile = new Map<string, Array<Record<string, any>>>();
        for (const ev of items) {
          if (!ev || typeof ev !== 'object') continue;
          const dStr = String(ev.date || nowInfo.todayIso).slice(0, 10);
          const relPath = eventRelPathForDate(dStr, nowInfo.year);
          const list = byFile.get(relPath) || [];
          list.push(ev);
          byFile.set(relPath, list);
        }

        let totalInserted = 0;
        let totalSkipped = 0;
        for (const [relPath, fileItems] of byFile.entries()) {
          let fileInserted = 0;
          let fileSkipped = 0;
          const cRes = await updateGitHubFile(
            env,
            'my-life',
            relPath,
            (latestContent) => {
              fileInserted = 0;
              fileSkipped = 0;
              const tmp = new Map(snap.mlFiles);
              tmp.set(relPath, latestContent);
              let curContent = latestContent;
              for (const ev of fileItems) {
                const prepared = prepareEventForAppend(tmp, ev, cfg, nowInfo, tzOffset);
                const r = appendEventToFiles(tmp, prepared.event, nowInfo, prepared.allowUpdate);
                if (r.inserted) {
                  fileInserted++;
                  curContent = r.newContent;
                } else {
                  fileSkipped++;
                }
              }
              return { content: curContent, changed: fileInserted > 0 };
            },
            `hud: 批量导入 ${fileItems.length} 条行为事件`
          );
          applyCommitToSnapshot(snap, 'my-life', cRes);
          recordCommit(commits, cRes);
          totalInserted += fileInserted;
          totalSkipped += fileSkipped;
        }
        toast = {
          kind: totalInserted > 0 ? 'xp' : 'info',
          headline: `批量导入完成 · 新增 ${totalInserted} 条`,
          detail: `幂等跳过重复 ${totalSkipped} 条`,
        };
        resPayload = { ok: true, inserted: totalInserted, skipped: totalSkipped };
      } else if (method === 'POST' && path === '/api/missions/toggle') {
        const mid = String(body.mission_id || '');
        const sid = String(body.step_id || '');
        let newDone = false;
        let stepTitle = '';
        let missionTitle = '';
        let missionDim = 'craft';
        let allDone = false;

        const cfgRes = await updateGitHubFile(
          env,
          'my-life',
          'metrics/config.json',
          (latestText) => {
            const tmp = new Map(snap.mlFiles);
            if (latestText) tmp.set('metrics/config.json', latestText);
            const cfg = loadConfigFromFiles(tmp);
            const targetM = (cfg.missions || []).find((m: any) => m.id === mid);
            if (!targetM) throw new ApiBadRequestError(`找不到任务 ${mid}`);
            const targetS = (targetM.steps || []).find((s: any) => s.id === sid);
            if (!targetS) throw new ApiBadRequestError(`找不到任务节点 ${sid}`);
            newDone = !Boolean(targetS.done);
            targetS.done = newDone;
            if (newDone) targetS.done_date = nowInfo.todayIso;
            else delete targetS.done_date;
            stepTitle = String(targetS.title || '');
            missionTitle = String(targetM.title || '');
            missionDim = String(targetM.dim || 'craft');
            allDone = (targetM.steps || []).every((s: any) => s.done);
            return { content: `${JSON.stringify(cfg, null, 2)}\n`, changed: true };
          },
          `hud: 更新任务节点 ${mid}/${sid}`
        );
        applyCommitToSnapshot(snap, 'my-life', cfgRes);
        recordCommit(commits, cfgRes);

        if (newDone) {
          const evRel = eventRelPathForDate(nowInfo.todayIso, nowInfo.year);
          const evRes = await updateGitHubFile(
            env,
            'my-life',
            evRel,
            (latestContent) => {
              const tmp = new Map(snap.mlFiles);
              tmp.set(evRel, latestContent);
              const r = appendEventToFiles(
                tmp,
                {
                  id: `mission:${mid}:${sid}`,
                  date: nowInfo.todayIso,
                  dim: missionDim,
                  type: 'mission_step',
                  note: `完成节点：${stepTitle}（${missionTitle}）`,
                  source: 'hud_mission',
                  evidence: 'metrics/config.json',
                },
                nowInfo
              );
              return { content: r.inserted ? r.newContent : latestContent, changed: r.inserted };
            },
            `hud: 任务节点事件 ${stepTitle.slice(0, 36)}`
          );
          applyCommitToSnapshot(snap, 'my-life', evRes);
          recordCommit(commits, evRes);

          toast = {
            kind: allDone ? 'mission' : 'xp',
            headline: allDone ? 'MISSION PASSED!' : `${missionDim.toUpperCase()} ▲ +30 XP`,
            detail: allDone ? missionTitle : stepTitle,
            xp: 30,
          };
        }
        resPayload = { ok: true, done: newDone };
      } else if (method === 'POST' && path === '/api/missions') {
        const title = String(body.title || '').trim();
        if (!title) return jsonResponse({ error: '任务标题不能为空' }, 400);
        let stepsRaw: string[] = Array.isArray(body.steps)
          ? body.steps.map((s: any) => String(s).trim()).filter(Boolean)
          : String(body.steps || '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
        if (!stepsRaw.length) stepsRaw = [title];
        const newM = {
          id: `m-${nowInfo.stampTag}`,
          title,
          kind: String(body.kind || 'side'),
          dim: String(body.dim || 'craft'),
          deadline: body.deadline || null,
          status: 'active',
          notes: String(body.notes || '').trim(),
          steps: stepsRaw.map((st, idx) => ({ id: `s${idx + 1}`, title: st, done: false })),
        };
        const cfgRes = await updateGitHubFile(
          env,
          'my-life',
          'metrics/config.json',
          (latestText) => {
            const tmp = new Map(snap.mlFiles);
            if (latestText) tmp.set('metrics/config.json', latestText);
            const cfg = loadConfigFromFiles(tmp);
            cfg.missions = [newM, ...(cfg.missions || [])];
            return { content: `${JSON.stringify(cfg, null, 2)}\n`, changed: true };
          },
          `hud: 新增任务 ${title.slice(0, 40)}`
        );
        applyCommitToSnapshot(snap, 'my-life', cfgRes);
        recordCommit(commits, cfgRes);
        toast = { kind: 'mission', headline: 'NEW MISSION ACCEPTED', detail: title };
        resPayload = { ok: true, mission: newM };
      } else if (method === 'POST' && path === '/api/advice/update') {
        const idx = Number(body.index);
        const newState = String(body.state || '').trim();
        const feedback = String(body.feedback || '').trim();
        const updatedRef: { current: Record<string, any> | null } = { current: null };
        const advRes = await updateGitHubFile(
          env,
          'my-life',
          'thoughts/AI建议台账.md',
          (latestText) => {
            const upd = updateAdviceLedgerText(latestText, idx, newState, feedback, nowInfo.todayIso);
            if (!upd) throw new ApiBadRequestError(`找不到台账条目 #${idx}`);
            updatedRef.current = upd.updated;
            return { content: upd.newText, changed: true };
          },
          `hud: 更新 AI 建议台账 #${idx} -> ${newState}`
        );
        applyCommitToSnapshot(snap, 'my-life', advRes);
        recordCommit(commits, advRes);
        toast = {
          kind: newState !== '待定' ? 'xp' : 'info',
          headline: `台账更新 · ${newState}`,
          detail: String(updatedRef.current?.advice || '').slice(0, 48),
        };
        resPayload = { ok: true, updated: updatedRef.current };
      } else if (method === 'POST' && path === '/api/finance/account') {
        if (!snap.pfConnected) return jsonResponse({ error: '未连接到 personal-finance 私有仓' }, 400);
        let accRes: ReturnType<typeof appendAccountCsv> = { inserted: false, duplicate: false };
        const dStr = String(body.date || nowInfo.todayIso).slice(0, 10);
        const pfCommit = await updateGitHubFile(
          env,
          'personal-finance',
          'data/accounts.csv',
          (latestCsv) => {
            accRes = appendAccountCsv(latestCsv, body, nowInfo.todayIso);
            if (!accRes.inserted || !accRes.newCsv) {
              return { content: latestCsv, changed: false };
            }
            return { content: accRes.newCsv, changed: true };
          },
          `data(hud): 录入 ${dStr} ${body.institution || ''} ${body.account_name || ''}`
        );
        applyCommitToSnapshot(snap, 'personal-finance', pfCommit);
        recordCommit(commits, pfCommit);
        toast = {
          kind: accRes.inserted ? 'xp' : 'info',
          headline: accRes.inserted ? 'FINANCE · 账户快照已写入' : 'FINANCE · 重复记录已跳过',
          detail: `${body.institution || ''} ${body.account_name || ''}`,
        };
        resPayload = { ok: true, inserted: accRes.inserted, duplicate: accRes.duplicate, message: accRes.message, row: accRes.row };
      } else if (method === 'POST' && path === '/api/finance/investment') {
        if (!snap.pfConnected) return jsonResponse({ error: '未连接到 personal-finance 私有仓' }, 400);
        let invRes: ReturnType<typeof appendInvestmentCsv> = { inserted: false, duplicate: false };
        const dStr = String(body.date || nowInfo.todayIso).slice(0, 10);
        const pfCommit = await updateGitHubFile(
          env,
          'personal-finance',
          'data/investments.csv',
          (latestCsv) => {
            invRes = appendInvestmentCsv(latestCsv, body, nowInfo.todayIso);
            if (!invRes.inserted || !invRes.newCsv) {
              return { content: latestCsv, changed: false };
            }
            return { content: invRes.newCsv, changed: true };
          },
          `data(hud): 录入 ${dStr} 持仓 ${body.name || ''}`
        );
        applyCommitToSnapshot(snap, 'personal-finance', pfCommit);
        recordCommit(commits, pfCommit);

        if (invRes.inserted && body.is_dca) {
          const evRel = eventRelPathForDate(dStr, nowInfo.year);
          const evCommit = await updateGitHubFile(
            env,
            'my-life',
            evRel,
            (latestContent) => {
              const tmp = new Map(snap.mlFiles);
              tmp.set(evRel, latestContent);
              const r = appendEventToFiles(
                tmp,
                {
                  date: dStr,
                  dim: 'discipline',
                  type: 'finance_dca',
                  note: `按纪律定投 · ${body.name || ''}`,
                  source: 'hud_finance',
                  evidence: 'finance/README.md',
                },
                nowInfo
              );
              return { content: r.inserted ? r.newContent : latestContent, changed: r.inserted };
            },
            `hud: 记录定投纪律 ${body.name || ''}`
          );
          applyCommitToSnapshot(snap, 'my-life', evCommit);
          recordCommit(commits, evCommit);
        }
        toast = {
          kind: invRes.inserted ? 'xp' : 'info',
          headline: invRes.inserted ? 'FINANCE · 持仓已写入双仓同步' : 'FINANCE · 重复持仓已跳过',
          detail: `${body.institution || ''} ${body.name || ''}`,
        };
        resPayload = { ok: true, inserted: invRes.inserted, duplicate: invRes.duplicate, message: invRes.message, row: invRes.row };
      } else if (method === 'POST' && path === '/api/finance/expense') {
        const refId = String(body.ref_id || `exp:${nowInfo.todayIso}:${nowInfo.timeTag}`);
        body.ref_id = refId;
        const dStr = String(body.date || nowInfo.todayIso).slice(0, 10);
        let pfRes: ReturnType<typeof appendExpenseCsv> | null = null;
        if (snap.pfConnected) {
          const pfCommit = await updateGitHubFile(
            env,
            'personal-finance',
            'data/expenses.csv',
            (latestCsv) => {
              pfRes = appendExpenseCsv(latestCsv, body, nowInfo.todayIso, nowInfo.timeTag);
              if (!pfRes.inserted || !pfRes.newCsv) {
                return { content: latestCsv, changed: false };
              }
              return { content: pfRes.newCsv, changed: true };
            },
            `data(hud): 录入支出 ${dStr} ${body.category || ''} ${body.item || ''}`
          );
          applyCommitToSnapshot(snap, 'personal-finance', pfCommit);
          recordCommit(commits, pfCommit);
        }
        const cat = String(body.category || '游戏充值');
        if (cat.includes('游戏')) {
          const amtCny = pfRes ? (pfRes as ReturnType<typeof appendExpenseCsv>).amount_cny : Number(body.amount || 0);
          const evRel = eventRelPathForDate(dStr, nowInfo.year);
          const evCommit = await updateGitHubFile(
            env,
            'my-life',
            evRel,
            (latestContent) => {
              const tmp = new Map(snap.mlFiles);
              tmp.set(evRel, latestContent);
              const r = appendEventToFiles(
                tmp,
                {
                  id: `game_topup:${refId}`,
                  date: dStr,
                  dim: 'discipline',
                  type: 'game_topup',
                  value: amtCny,
                  unit: 'cny',
                  note: `${body.item || '游戏充值'}（¥${Math.round(amtCny)}）`,
                  source: 'hud_finance',
                  evidence: 'thoughts/游戏充值的四道闸门.md',
                  meta: { ref_id: refId },
                },
                nowInfo
              );
              return { content: r.inserted ? r.newContent : latestContent, changed: r.inserted };
            },
            `hud: 同步游戏预算消耗 ${body.item || ''}`
          );
          applyCommitToSnapshot(snap, 'my-life', evCommit);
          recordCommit(commits, evCommit);
        }
        toast = {
          kind: cat.includes('游戏') ? 'warn' : 'info',
          headline: cat.includes('游戏') ? `游戏预算已扣减 · ${body.item || ''}` : '支出已记录',
          detail: '已同步写入 personal-finance 与看板血条',
        };
        const pfOut = pfRes as ReturnType<typeof appendExpenseCsv> | null;
        resPayload = { ok: true, pf_result: pfOut ? { inserted: pfOut.inserted, ref_id: pfOut.ref_id, amount_cny: pfOut.amount_cny } : null };
      } else if (method === 'POST' && path === '/api/import/vivo-export') {
        const filename = String(body.filename || 'vivo_export.csv');
        const b64 = String(body.content_base64 || '');
        const dryRun = body.dry_run !== false;
        if (!b64) return jsonResponse({ error: '缺少文件内容 content_base64' }, 400);
        if (filename.toLowerCase().endsWith('.zip') || filename.toLowerCase().endsWith('.xlsx')) {
          return jsonResponse(
            {
              error: '云端边缘模式支持直接上传 .csv / .json 导出文件；加密 .zip / .xlsx 导出包请发截图给 AI 用「JSON 批量导入」或在本机 Mac HUD 解析。',
            },
            400
          );
        }
        const bin = atob(b64.replace(/\s+/g, ''));
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        const text = new TextDecoder('utf-8').decode(bytes);
        const cfg = loadConfigFromFiles(snap.mlFiles);
        const parsed = parseVivoCsvText(filename, text, nowInfo.todayIso, cfg.baselines);
        if (dryRun) {
          return jsonResponse({ ok: true, dry_run: true, ...parsed });
        }

        const byFile = new Map<string, Array<Record<string, any>>>();
        for (const ev of parsed.events) {
          const dStr = String(ev.date || nowInfo.todayIso).slice(0, 10);
          const relPath = eventRelPathForDate(dStr, nowInfo.year);
          const list = byFile.get(relPath) || [];
          list.push(ev);
          byFile.set(relPath, list);
        }

        let totalInserted = 0;
        let totalSkipped = 0;
        for (const [relPath, fileEvents] of byFile.entries()) {
          let fileInserted = 0;
          let fileSkipped = 0;
          const cRes = await updateGitHubFile(
            env,
            'my-life',
            relPath,
            (latestContent) => {
              fileInserted = 0;
              fileSkipped = 0;
              const tmp = new Map(snap.mlFiles);
              tmp.set(relPath, latestContent);
              let curContent = latestContent;
              for (const ev of fileEvents) {
                const isDaily = ['steps_hit', 'steps_log', 'stand_hit', 'stand_log', 'water_hit', 'water_log', 'tea_hit', 'tea_log'].includes(String(ev.type || ''));
                const r = appendEventToFiles(tmp, ev, nowInfo, isDaily);
                if (r.inserted) {
                  fileInserted++;
                  curContent = r.newContent;
                } else {
                  fileSkipped++;
                }
              }
              return { content: curContent, changed: fileInserted > 0 };
            },
            `hud: 导入 vivo 健康数据 ${fileEvents.length} 条`
          );
          applyCommitToSnapshot(snap, 'my-life', cRes);
          recordCommit(commits, cRes);
          totalInserted += fileInserted;
          totalSkipped += fileSkipped;
        }
        toast = {
          kind: totalInserted > 0 ? 'xp' : 'info',
          headline: `VIVO 健康导入 · 新增 ${totalInserted} 条`,
          detail: `来自 ${filename}（跳过重复 ${totalSkipped} 条）`,
        };
        resPayload = { ok: true, dry_run: false, inserted: totalInserted, skipped: totalSkipped };
      } else if (method === 'POST' && path === '/api/import/keep-sync') {
        return jsonResponse(
          { error: 'Keep 登录同步建议在本机 Mac HUD 执行，或把 vivo/Keep 截图发给 AI 转成 JSON 粘贴到批量导入。' },
          400
        );
      } else {
        return jsonResponse({ error: `未知接口: ${path}` }, 404);
      }

      const newState = computeHudState(snap.mlFiles, snap.pfFiles, snap.pfConnected, snap.cloudMeta, tzOffset);
      const levelUps = detectLevelUps(prevState, newState);
      return jsonResponse({
        ...resPayload,
        toast,
        level_ups: levelUps,
        cloud_commits: commits,
        state: newState,
      });
    }

    return jsonResponse({ error: `未知接口: ${method} ${path}` }, 404);
  } catch (err: any) {
    const status = Number(err?.status) || 500;
    return jsonResponse({ error: err?.message || String(err) }, status);
  }
}

export async function onRequest(context: PagesContext): Promise<Response> {
  return handlePagesApi(context.request, context.env);
}
