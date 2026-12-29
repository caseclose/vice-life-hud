import { fmtMoney } from '../api';
import { useLang } from '../i18n';
import type { FinanceState } from '../types';

type Props = { finance: FinanceState; privacy: boolean };

export function Cashflow({ finance, privacy }: Props) {
  const { t } = useLang();
  const flow = finance.cashflow;
  if (!flow || (!flow.estimate && !flow.reminders.length)) return null;
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 18px', marginBottom: 12, fontSize: 13 }}>
      {flow.estimate && (
        <span>
          {t('Available cash', '可用现金', '手元資金')}{' '}
          <strong style={{ color: 'var(--gold)' }}>≈ {fmtMoney(flow.estimate.amount_cny, privacy)}</strong>
          {' · '}{flow.estimate.date}
        </span>
      )}
      {flow.reminders.map((r, i) => (
        <span key={i}>
          {r.date} {r.kind === 'payday' ? t('Expected payday', '预计发薪', '給与予定日')
            : t('Bill due', '应还提醒', '支払予定')}
          {!privacy && r.label && ' · ' + r.label}
          {r.amount_cny != null && <strong> {fmtMoney(r.amount_cny, privacy)}</strong>}
        </span>
      ))}
    </div>
  );
}

export function BudgetNote({ finance, privacy }: Props) {
  const { t } = useLang();
  const gb = finance.game_budget;
  if (gb.remaining_cny != null && gb.used_pct != null) {
    return <>{t('Remaining', '剩余额度', '残り枠')} {fmtMoney(gb.remaining_cny, privacy)}
      {' '}({Math.max(0, 100 - gb.used_pct).toFixed(0)}%)</>;
  }
  const pending = finance.cashflow?.game_pending;
  return <>
    {pending ? t('Top-ups reported, month and amount unverified', '已反馈有充值，月份和金额待核对', '課金の申告あり、対象月と金額は未確認')
      : t('No entries this month', '本月暂无充值流水', '今月の課金記録なし')}
    {pending && <> · {t('Reported', '反馈于', '申告日')} {pending.date}</>}
    {pending?.label && !privacy && <div style={{ marginTop: 5 }}>{pending.label}</div>}
    {!!gb.recorded_cny && <> · {t('Recorded', '本月已记', '今月記録済み')} {fmtMoney(gb.recorded_cny, privacy)}</>}
  </>;
}
