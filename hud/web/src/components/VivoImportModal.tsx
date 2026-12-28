import React, { useState } from 'react';
import { Upload, Watch, X } from 'lucide-react';
import { api } from '../api';
import { HudState } from '../types';

export const VivoImportModal: React.FC<{
  open: boolean;
  onClose: () => void;
  onUpdated: (state: HudState) => void;
}> = ({ open, onClose, onUpdated }) => {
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
          note: 'vivo Watch GT2 截图同步睡眠 7.4h',
          source: 'vivo_screenshot',
        },
        {
          date: new Date().toISOString().slice(0, 10),
          dim: 'physique',
          type: 'steps',
          value: 7850,
          unit: 'steps',
          note: 'vivo Watch GT2 今日步数 7,850 步',
          source: 'vivo_screenshot',
        },
        {
          date: new Date().toISOString().slice(0, 10),
          dim: 'physique',
          type: 'stand',
          value: 11,
          unit: '次',
          note: 'vivo Watch GT2 起立活动 11 次',
          source: 'vivo_screenshot',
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
      setErr('请先选择 vivo 官网导出的 .zip / .xlsx / .csv 文件');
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
        setMsg(`预览成功：扫描 ${res.files_scanned?.length || 0} 个表，解析出 ${res.count} 条健康事件`);
      } else {
        setMsg(`导入完成：新增 ${res.inserted} 条，幂等跳过 ${res.skipped} 条`);
        if (res.state) onUpdated(res.state);
      }
    } catch (ex: any) {
      setErr(ex.message || '解析失败');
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
      setMsg(`Keep 同步成功：新增 ${res.inserted} 条运动记录，跳过重复 ${res.skipped} 条`);
      if (res.state) onUpdated(res.state);
    } catch (ex: any) {
      setErr(ex.message || 'Keep 同步失败');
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
      setMsg(`批量写入成功：新增 ${res.inserted} 条，跳过重复 ${res.skipped} 条`);
      if (res.state) onUpdated(res.state);
    } catch (ex: any) {
      setErr(ex.message || 'JSON 格式或写入错误');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="backdrop" onClick={onClose}>
      <div className="modal-panel wide" onClick={(e) => e.stopPropagation()}>
        <div className="card-head">
          <h3 className="card-title">
            <Watch size={16} /> VIVO WATCH GT2 &amp; iQOO 健康数据同步中心
          </h3>
          <button className="btn btn-icon" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="muted-gap" style={{ marginTop: 0, marginBottom: 14 }}>
          vivo 健康 App 不原生写入 Health Connect，本看板为你打通三条零阻塞同步路径：<strong>① vivo 官方导出 ZIP/Excel 批量导入</strong>、<strong>② vivo 健康 → Keep 自动同步运动桥</strong>、<strong>③ 截图发 AI 后一键导入结构化 JSON</strong>（全部按 ID 幂等去重）。
        </div>

        <div style={{ display: 'flex', gap: 8, marginBottom: 14, flexWrap: 'wrap' }}>
          <button className={`btn btn-sm ${subTab === 'export' ? 'btn-primary' : ''}`} onClick={() => setSubTab('export')}>
            1. vivo 官方导出包 (.zip / .xlsx / .csv)
          </button>
          <button className={`btn btn-sm ${subTab === 'keep' ? 'btn-primary' : ''}`} onClick={() => setSubTab('keep')}>
            2. vivo → Keep 运动桥接
          </button>
          <button className={`btn btn-sm ${subTab === 'json' ? 'btn-primary' : ''}`} onClick={() => setSubTab('json')}>
            3. AI 读截图 JSON 批量导入
          </button>
        </div>

        {subTab === 'export' && (
          <div className="stack" style={{ gap: 12 }}>
            <div style={{ fontSize: 12.5, color: 'var(--ink-dim)' }}>
              路径：vivo 官网「管理 vivo 应用数据 → 健康 → 导出接口」申请（通常半小时收到 ZIP 与短信解压密码），直接在此选择文件预览并去重导入。
            </div>
            <div className="form-grid">
              <div>
                <label className="field-label">选择导出文件 (.zip / .xlsx / .csv)</label>
                <input
                  className="input"
                  type="file"
                  accept=".zip,.xlsx,.csv"
                  onChange={(e) => onFilePick(e.target.files?.[0])}
                />
              </div>
              <div>
                <label className="field-label">ZIP 解压密码（如短信收到密码，可选）</label>
                <input
                  className="input"
                  type="password"
                  value={zipPwd}
                  onChange={(e) => setZipPwd(e.target.value)}
                  placeholder="无密码可留空"
                />
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn" disabled={busy || !fileB64} onClick={() => runVivoExport(true)}>
                <Upload size={14} /> 预览解析结果
              </button>
              <button className="btn btn-primary" disabled={busy || !fileB64} onClick={() => runVivoExport(false)}>
                正式写入事件流（自动去重）
              </button>
            </div>
            {preview?.events?.length > 0 && (
              <div style={{ maxHeight: 220, overflowY: 'auto', border: '1px solid var(--border)', borderRadius: 'var(--radius)' }}>
                <table className="table-clean">
                  <thead>
                    <tr>
                      <th>日期</th>
                      <th>类型</th>
                      <th>数值</th>
                      <th>说明</th>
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
              在手机「vivo 健康 App → 我的 → 第三方账号绑定」里绑定 <strong>Keep</strong> 后，Watch GT2 录制的户外跑/室内跑/徒步/骑行会自动流进 Keep。登录凭证仅用于本机拉取，会话 token 仅存于已被 gitignore 的 <code>hud/.runtime/</code>，绝不进入仓库。
            </div>
            <div className="form-grid">
              <div>
                <label className="field-label">Keep 手机号或邮箱（已有本地缓存可留空）</label>
                <input className="input" value={keepAccount} onChange={(e) => setKeepAccount(e.target.value)} placeholder="138xxxx / email" />
              </div>
              <div>
                <label className="field-label">Keep 密码</label>
                <input className="input" type="password" value={keepPwd} onChange={(e) => setKeepPwd(e.target.value)} placeholder="••••••••" />
              </div>
            </div>
            <div>
              <button className="btn btn-primary" disabled={busy} onClick={runKeepSync}>
                {busy ? '正在从 Keep 拉取...' : '拉取 Keep 运动记录并同步到 Physique'}
              </button>
            </div>
          </div>
        )}

        {subTab === 'json' && (
          <div className="stack" style={{ gap: 12 }}>
            <div style={{ fontSize: 12.5, color: 'var(--ink-dim)' }}>
              把 vivo 健康里的睡眠 / 运动 / 步数 / 站立 / 体重截图发给 AI（跟我平时帮你读财务截图一样），AI 直接写进 <code>metrics/events-YYYY.jsonl</code>，或者把生成的 JSON 贴在这里一键入库：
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
                {busy ? '导入中...' : '批量写入并刷新 HUD'}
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
