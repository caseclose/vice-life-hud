import { demoApi, resetDemoSandbox } from './demoApi';
import { HudState, ToastPayload } from './types';

export const IS_DEMO_MODE = import.meta.env.VITE_DEMO_MODE === '1';

export { resetDemoSandbox };

export interface AuthSession {
  mode: 'local' | 'cloud';
  auth_required: boolean;
  authenticated: boolean;
  configured: boolean;
  config_error?: string | null;
}

export class ApiError extends Error {
  status: number;
  authRequired: boolean;
  constructor(message: string, status: number, authRequired = false) {
    super(message);
    this.status = status;
    this.authRequired = authRequired;
  }
}

type FeedbackHandler = (payload: {
  toast?: ToastPayload;
  level_ups?: Array<{ dim: string; code: string; zh: string; level: number }>;
  unauthorized?: boolean;
}) => void;

let feedbackHandler: FeedbackHandler | null = null;

export function setApiFeedbackHandler(fn: FeedbackHandler | null) {
  feedbackHandler = fn;
}

function emitFeedback(data: any) {
  if (feedbackHandler && data && (data.toast || (Array.isArray(data.level_ups) && data.level_ups.length > 0))) {
    feedbackHandler({ toast: data.toast, level_ups: data.level_ups });
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
    ...init,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && feedbackHandler) {
      feedbackHandler({ unauthorized: true });
    }
    throw new ApiError(
      data.error || `Request failed (${res.status})`,
      res.status,
      Boolean(data.auth_required || res.status === 401)
    );
  }
  emitFeedback(data);
  return data as T;
}

async function runDemo<T>(promise: Promise<T>): Promise<T> {
  const data = await promise;
  emitFeedback(data);
  return data;
}

export interface PostEventPayload {
  id?: string;
  date?: string;
  ts?: string;
  dim?: string;
  type: string;
  value?: number | null;
  delta?: number;
  unit?: string;
  note?: string;
  tags?: string[];
  source?: string;
  evidence?: string;
  meta?: Record<string, any>;
}

const liveApi = {
  getSession: () => request<AuthSession>('/api/auth/session'),
  login: (password: string, remember = true) =>
    request<{ ok: boolean; authenticated: boolean; mode: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ password, remember }),
    }),
  logout: () =>
    request<{ ok: boolean; authenticated: boolean }>('/api/auth/logout', {
      method: 'POST',
    }),
  getState: (refresh = false) => request<HudState>(`/api/state${refresh ? '?refresh=1' : ''}`),
  getDoc: (path: string) =>
    request<{ path: string; title: string; words: number; content: string }>(
      `/api/doc?path=${encodeURIComponent(path)}`
    ),
  postEvent: (payload: PostEventPayload) =>
    request<{ ok: boolean; inserted: boolean; xp: number; message?: string; state: HudState }>('/api/events', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  postEventsBatch: (events: Array<Record<string, any>>) =>
    request<{ ok: boolean; inserted: number; skipped: number; state: HudState }>('/api/events/batch', {
      method: 'POST',
      body: JSON.stringify({ events }),
    }),
  toggleMissionStep: (mission_id: string, step_id: string) =>
    request<{ ok: boolean; done: boolean; state: HudState }>('/api/missions/toggle', {
      method: 'POST',
      body: JSON.stringify({ mission_id, step_id }),
    }),
  addMission: (payload: Record<string, any>) =>
    request<{ ok: boolean; state: HudState }>('/api/missions', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateAdvice: (index: number, state: string, feedback: string) =>
    request<{ ok: boolean; state: HudState }>('/api/advice/update', {
      method: 'POST',
      body: JSON.stringify({ index, state, feedback }),
    }),
  patchBaselines: (payload: Record<string, any>) =>
    request<{ ok: boolean; state: HudState }>('/api/config/baselines', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  addFinanceAccount: (payload: Record<string, any>) =>
    request<{ ok: boolean; inserted: boolean; duplicate?: boolean; message?: string; state: HudState }>(
      '/api/finance/account',
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  addFinanceInvestment: (payload: Record<string, any>) =>
    request<{ ok: boolean; inserted: boolean; duplicate?: boolean; message?: string; state: HudState }>(
      '/api/finance/investment',
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  addFinanceExpense: (payload: Record<string, any>) =>
    request<{ ok: boolean; state: HudState }>('/api/finance/expense', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  importVivoExport: (payload: { filename: string; content_base64: string; password?: string; dry_run: boolean }) =>
    request<any>('/api/import/vivo-export', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  importKeepSync: (payload: { account: string; password: string; dry_run: boolean }) =>
    request<any>('/api/import/keep-sync', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getGitStatus: () => request<any>('/api/git/status'),
};

const wrappedDemoApi: typeof liveApi = {
  getSession: () => runDemo(demoApi.getSession()),
  login: () => runDemo(demoApi.login()),
  logout: () => runDemo(demoApi.logout()),
  getState: (refresh = false) => runDemo(demoApi.getState(refresh)),
  getDoc: (path: string) => runDemo(demoApi.getDoc(path)),
  postEvent: (payload: PostEventPayload) => runDemo(demoApi.postEvent(payload)),
  postEventsBatch: (events: Array<Record<string, any>>) => runDemo(demoApi.postEventsBatch(events)),
  toggleMissionStep: (mission_id: string, step_id: string) =>
    runDemo(demoApi.toggleMissionStep(mission_id, step_id)),
  addMission: (payload: Record<string, any>) => runDemo(demoApi.addMission(payload)),
  updateAdvice: (index: number, state: string, feedback: string) =>
    runDemo(demoApi.updateAdvice(index, state, feedback)),
  patchBaselines: (payload: Record<string, any>) => runDemo(demoApi.patchBaselines(payload)),
  addFinanceAccount: (payload: Record<string, any>) => runDemo(demoApi.addFinanceAccount(payload)),
  addFinanceInvestment: (payload: Record<string, any>) => runDemo(demoApi.addFinanceInvestment(payload)),
  addFinanceExpense: (payload: Record<string, any>) => runDemo(demoApi.addFinanceExpense(payload)),
  importVivoExport: () => runDemo(demoApi.importVivoExport()),
  importKeepSync: () => runDemo(demoApi.importKeepSync()),
  getGitStatus: () => runDemo(demoApi.getGitStatus()),
};

export const api = IS_DEMO_MODE ? wrappedDemoApi : liveApi;

export function fmtMoney(val: number, privacy: boolean, digits = 0): string {
  if (privacy) return '¥ ••••••';
  return '¥' + val.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function fmtShortMoney(val: number, privacy: boolean): string {
  if (privacy) return '¥ •••';
  const sign = val < 0 ? '-' : '';
  const a = Math.abs(val);
  if (a >= 1e8) return `${sign}¥${(a / 1e8).toFixed(2)}亿`;
  if (a >= 1e4) return `${sign}¥${(a / 1e4).toFixed(1)}万`;
  return `${sign}¥${a.toLocaleString('zh-CN', { maximumFractionDigits: 0 })}`;
}
