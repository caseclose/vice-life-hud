import React, { useState } from 'react';
import { Upload, Watch, X } from 'lucide-react';
import { api } from '../api';
import { useLang } from '../i18n';
import { HudState } from '../types';

export const VivoImportModal: React.FC<{
  open: boolean;
  onClose: () => void;
  onUpdated: (state: HudState) => void;
}> = ({ open, onClose, onUpdated }) => {
  const { t } = useLang();
  const [subTab, setSubTab] = useState<'export' | 'keep' | 'json'>('export');
  const [fileName, setFileName] = useState('');
  const [fileB64, setFileB64] = useState('');
  const [zipPwd, setZipPwd] = useState('');
  const [preview, setPreview] = useState<any>(null);

  const [keepAccount, setKeepAccount] = useState('');
  const [keepPwd, setKeepPwd] = useState('');

  const [jsonText, setJsonText] = useState(
    JSON.stringify(
      [
        {
          date: new Date().toISOString().slice(0, 10),
          dim: 'physique',
          type: 'sleep_hit',
          value: 7.4,
          unit: 'h',
          note: 'Wearable sleep sync 7.4h',
          source: 'wearable_import',
        },
        {
          date: new Date().toISOString().slice(0, 10),
          dim: 'physique',
          type: 'steps',
          value: 7850,
          unit: 'steps',
          note: 'Daily steps 7,850',
          source: 'wearable_import',
        },
        {
          date: new Date().toISOString().slice(0, 10),
          dim: 'physique',
          type: 'stand',
          value: 11,
          unit: '次',
          note: 'Stand breaks 11x',
          source: 'wearable_import',
        },
      ],
      null,
      2
    )
  );

  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  if (!open) return null;

  const onFilePick = (file: File | undefined) => {
    if (!file) return;
    setFileName(file.name);
    setPreview(null);
    setErr('');
    setMsg('');
    const reader = new FileReader();
    reader.onload = () => {
      const res = String(reader.result || '');
      const idx = res.indexOf(',');
      setFileB64(idx >= 0 ? res.slice(idx + 1) : res);
    };
    reader.readAsDataURL(file);
  };

  const runVivoExport = async (dryRun: boolean) => {
    if (!fileB64) {
      setErr(
        t(
          'Please pick an exported .zip / .xlsx / .csv file first',
          '请先选择导出的 .zip / .xlsx / .csv 文件',
          '先に .zip / .xlsx / .csv ファイルを選択してください'
        )
      );
      return;
    }
    setBusy(true);
    setErr('');
    setMsg('');
    try {
      const res = await api.importVivoExport({
        filename: fileName,
        content_base64: fileB64,
        password: zipPwd.trim() || undefined,
        dry_run: dryRun,
      });
      if (dryRun) {
        setPreview(res);
        setMsg(
          t(
            `Preview ready: scanned ${res.files_scanned?.length || 0} tables, parsed ${res.count} health events`,
            `预览成功：扫描 ${res.files_scanned?.length || 0} 个表，解析出 ${res.count} 条健康事件`,
            `プレビュー完了：${res.files_scanned?.length || 0} テーブルから ${res.count} 件のイベントを抽出`
          )
        );
      } else {
        setMsg(
          t(
            `Import complete: inserted ${res.inserted}, skipped ${res.skipped} duplicates`,
            `导入完成：新增 ${res.inserted} 条，幂等跳过 ${res.skipped} 条`,
            `インポート完了：新規 ${res.inserted} 件、重複スキップ ${res.skipped} 件`
          )
        );
        if (res.state) onUpdated(res.state);
      }
    } catch (ex: any) {
      setErr(ex.message || t('Parse failed', '解析失败', '解析に失敗しました'));
    } finally {
      setBusy(false);
    }
  };

  const runKeepSync = async () => {
    setBusy(true);
    setErr('');
    setMsg('');
    try {
      const res = await api.importKeepSync({ account: keepAccount, password: keepPwd, dry_run: false });
      setMsg(
        t(
          `Keep synced: inserted ${res.inserted} workouts, skipped ${res.skipped} duplicates`,
          `Keep 同步成功：新增 ${res.inserted} 条运动记录，跳过重复 ${res.skipped} 条`,
          `Keep 同期完了：新規 ${res.inserted} 件、重複スキップ ${res.skipped} 件`
        )
      );
      if (res.state) onUpdated(res.state);
    } catch (ex: any) {
      setErr(ex.message || t('Keep sync failed', 'Keep 同步失败', 'Keep 同期に失敗しました'));
    } finally {
      setBusy(false);
    }
  };

  const runJsonBatch = async () => {
    setBusy(true);
    setErr('');
    setMsg('');
    try {
      const parsed = JSON.parse(jsonText);
      const arr = Array.isArray(parsed) ? parsed : [parsed];
      const res = await api.postEventsBatch(arr);
      setMsg(
        t(
          `Batch imported: inserted ${res.inserted}, skipped ${res.skipped} duplicates`,
          `批量写入成功：新增 ${res.inserted} 条，跳过重复 ${res.skipped} 条`,
          `一括取込完了：新規 ${res.inserted} 件、重複スキップ ${res.skipped} 件`
        )
      );
      if (res.state) onUpdated(res.state);
    } catch (ex: any) {
      setErr(ex.message || t('Invalid JSON or write error', 'JSON 格式或写入错误', 'JSON 形式または書込エラー'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="backdrop" onClick={onClose}>
      <div className="modal-panel wide" onClick={(e) => e.stopPropagation()}>
        <div className="card-head">
          <h3 className="card-title">
            <Watch size={16} />{' '}
            {t('WEARABLE & HEALTH DATA SYNC', '穿戴设备 & 健康数据同步中心', 'ウェアラブル & ヘルスデータ同期')}
          </h3>
          <button className="btn btn-icon" onClick={onClose} aria-label={t('Close', '关闭', '閉じる')}>
            <X size={16} />
          </button>
        </div>

        <div className="muted-gap" style={{ marginTop: 0, marginBottom: 14 }}>
          {t(
            'Three idempotent zero-friction import paths (deduplicated by event ID): ① Official Health Export ZIP/Excel/CSV, ② Keep Workout Bridge, ③ Structured JSON batch from AI screenshot parsing.',
            '打通三条零阻塞同步路径（全部按 ID 幂等去重）：① 官方导出 ZIP/Excel/CSV 批量导入、② Keep 自动同步运动桥、③ 截图发 AI 后一键导入结构化 JSON。',
            'ID 重複排除に対応した3つの取込ルート：① 公式エクスポート ZIP/Excel/CSV 一括取込、② Keep 運動ブリッジ同期、③ AI スクショ解析 JSON の一括登録。'
          )}
        </div>

        <div style={{ display: 'flex', gap: 8, marginBottom: 14, flexWrap: 'wrap' }}>
          <button className={`btn btn-sm ${subTab === 'export' ? 'btn-primary' : ''}`} onClick={() => setSubTab('export')}>
            {t('1. Export Package (.zip / .xlsx / .csv)', '1. 官方导出包 (.zip / .xlsx / .csv)', '1. エクスポート (.zip/.xlsx/.csv)')}
          </button>
          <button className={`btn btn-sm ${subTab === 'keep' ? 'btn-primary' : ''}`} onClick={() => setSubTab('keep')}>
            {t('2. Keep Workout Bridge', '2. Keep 运动桥接', '2. Keep 運動連携')}
          </button>
          <button className={`btn btn-sm ${subTab === 'json' ? 'btn-primary' : ''}`} onClick={() => setSubTab('json')}>
            {t('3. JSON Batch Import', '3. AI 读截图 JSON 批量导入', '3. JSON 一括インポート')}
          </button>
        </div>

        {subTab === 'export' && (
          <div className="stack" style={{ gap: 12 }}>
            <div style={{ fontSize: 12.5, color: 'var(--ink-dim)' }}>
              {t(
                'Pick your exported health archive (.zip, .xlsx, or .csv) to preview parsed events before idempotent import.',
                '直接选择导出的健康数据压缩包或表格文件，预览解析结果后一键去重导入。',
                'エクスポートした健康データ（.zip / .xlsx / .csv）を選択し、プレビュー確認後に重複排除インポートできます。'
              )}
            </div>
            <div className="form-grid">
              <div>
                <label className="field-label">
                  {t('Select file (.zip / .xlsx / .csv)', '选择导出文件 (.zip / .xlsx / .csv)', 'ファイル選択 (.zip / .xlsx / .csv)')}
                </label>
                <input
                  className="input"
                  type="file"
                  accept=".zip,.xlsx,.csv"
                  onChange={(e) => onFilePick(e.target.files?.[0])}
                />
              </div>
              <div>
                <label className="field-label">
                  {t('ZIP Password (optional)', 'ZIP 解压密码（可选）', 'ZIP パスワード（任意）')}
                </label>
                <input
                  className="input"
                  type="password"
                  value={zipPwd}
                  onChange={(e) => setZipPwd(e.target.value)}
                  placeholder={t('Leave blank if unprotected', '无密码可留空', 'なければ空欄')}
                />
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn" disabled={busy || !fileB64} onClick={() => runVivoExport(true)}>
                <Upload size={14} /> {t('Preview Parse', '预览解析结果', '解析プレビュー')}
              </button>
              <button className="btn btn-primary" disabled={busy || !fileB64} onClick={() => runVivoExport(false)}>
                {t('Import Events (Deduped)', '正式写入事件流（自动去重）', 'イベントへ正式取込')}
              </button>
            </div>
            {preview?.events?.length > 0 && (
              <div style={{ maxHeight: 220, overflowY: 'auto', border: '1px solid var(--border)', borderRadius: 'var(--radius)' }}>
                <table className="table-clean">
                  <thead>
                    <tr>
                      <th>{t('Date', '日期', '日付')}</th>
                      <th>{t('Type', '类型', '種別')}</th>
                      <th>{t('Value', '数值', '値')}</th>
                      <th>{t('Note', '说明', 'メモ')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.events.slice(0, 20).map((ev: any) => (
                      <tr key={ev.id}>
                        <td>{ev.date}</td>
                        <td>{ev.type}</td>
                        <td>
                          {ev.value}
                          {ev.unit}
                        </td>
                        <td>{ev.note}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {subTab === 'keep' && (
          <div className="stack" style={{ gap: 12 }}>
            <div style={{ fontSize: 12.5, color: 'var(--ink-dim)' }}>
              {t(
                'Link your wearable app to Keep to sync runs, hikes, and rides automatically. Credentials are used locally only; session tokens live in gitignored hud/.runtime/ and are never committed.',
                '在穿戴设备健康 App 绑定 Keep 后，录制的跑步/徒步/骑行会自动流入 Keep。凭证仅用于本机拉取，token 仅存于已被 gitignore 的 hud/.runtime/，绝不进入仓库。',
                'ウェアラブルを Keep に連携すると運動記録を自動取得できます。認証情報はローカル取得専用で、トークンは gitignore 対象の hud/.runtime/ のみに保存されます。'
              )}
            </div>
            <div className="form-grid">
              <div>
                <label className="field-label">
                  {t('Keep Phone or Email (optional if cached)', 'Keep 手机号或邮箱（已有本地缓存可留空）', 'Keep 電話番号またはメール')}
                </label>
                <input
                  className="input"
                  value={keepAccount}
                  onChange={(e) => setKeepAccount(e.target.value)}
                  placeholder="phone / email"
                />
              </div>
              <div>
                <label className="field-label">{t('Keep Password', 'Keep 密码', 'Keep パスワード')}</label>
                <input
                  className="input"
                  type="password"
                  value={keepPwd}
                  onChange={(e) => setKeepPwd(e.target.value)}
                  placeholder="••••••••"
                />
              </div>
            </div>
            <div>
              <button className="btn btn-primary" disabled={busy} onClick={runKeepSync}>
                {busy
                  ? t('Pulling from Keep...', '正在从 Keep 拉取...', 'Keep から取得中...')
                  : t('Sync Keep Workouts to Physique', '拉取 Keep 运动记录并同步到 Physique', 'Keep 運動記録を Physique に同期')}
              </button>
            </div>
          </div>
        )}

        {subTab === 'json' && (
          <div className="stack" style={{ gap: 12 }}>
            <div style={{ fontSize: 12.5, color: 'var(--ink-dim)' }}>
              {t(
                'Paste a structured JSON array of events (e.g. extracted by your AI agent from health screenshots) for one-click idempotent batch import:',
                '把健康 App 里的睡眠 / 运动 / 步数 / 站立 / 体重截图发给 AI 提取为 JSON，粘贴在下方即可一键去重入库：',
                'AI エージェントが健康スクショから抽出した JSON 配列を貼り付けて、ワンクリックで重複排除インポートできます：'
              )}
            </div>
            <textarea
              className="textarea"
              rows={9}
              style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}
              value={jsonText}
              onChange={(e) => setJsonText(e.target.value)}
            />
            <div>
              <button className="btn btn-primary" disabled={busy} onClick={runJsonBatch}>
                {busy
                  ? t('Importing...', '导入中...', 'インポート中...')
                  : t('Batch Import & Refresh HUD', '批量写入并刷新 HUD', '一括登録して HUD を更新')}
              </button>
            </div>
          </div>
        )}

        {msg && <div style={{ marginTop: 12, color: 'var(--good)', fontSize: 12.5, fontWeight: 600 }}>{msg}</div>}
        {err && <div style={{ marginTop: 12, color: 'var(--danger)', fontSize: 12.5 }}>{err}</div>}
      </div>
    </div>
  );
};
