"""Regression checks for non-posting HUD data (fictional, local-only fixtures)."""
import sys
import unittest
from datetime import date
from pathlib import Path
from tempfile import TemporaryDirectory

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from hud.server.finance import load_finance_state


class CashflowTest(unittest.TestCase):
    def test_reminders_estimates_and_pending_spend(self):
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            data = root / 'data'
            data.mkdir()
            accounts = data / 'accounts.csv'
            accounts.write_text('date,category,institution,account_name,balance,currency,fx\n'
                                '2024-04-02,现金,Demo,A,800,CNY,1\n')
            def read(day='2024-04-13'):
                return load_finance_state(root, {'baselines': {'monthly_essential_expense_cny': 2000}},
                                          [], date.fromisoformat(day))
            old = read()
            self.assertIsNone(old['game_budget']['spent_cny'])
            flow = data / 'cashflow.csv'
            flow.write_text('date,kind,due_date,label,amount,currency,fx,ref_id,status\n'
                            '2024-04-10,cash_estimate,,,20,USD,7,a,open\n'
                            '2024-04-10,payday,2024-04-14,,,,,p,open\n'
                            '2024-04-10,bill,2024-04-19,Demo,42,CNY,1,b,open\n'
                            '2024-04-10,game_pending,,,,,,g,open\n')
            new = read()
            self.assertEqual(new['cashflow']['estimate']['amount_cny'], 140)
            self.assertEqual(new['runway']['months'], 0.07)
            self.assertEqual(new['cashflow']['reminders'][1]['amount_cny'], 42)
            self.assertEqual(len(read('2024-04-20')['cashflow']['reminders']), 1)
            for k in ('total_assets', 'trend', 'allocation', 'accounts', 'latest_date'):
                self.assertEqual(new[k], old[k])
            (data / 'expenses.csv').write_text('date,category,item,amount,currency,fx,ref_id\n'
                                               '2024-04-05,游戏充值,Demo,12,CNY,1,x\n')
            self.assertIsNone(read()['game_budget']['remaining_cny'])
            self.assertEqual(read()['game_budget']['recorded_cny'], 12)
            with flow.open('a') as f:
                f.write('2024-04-12,game_pending,,,,,,g,closed\n'
                        '2024-04-12,bill,,,,,,b,closed\n')
            self.assertEqual(read()['game_budget']['spent_cny'], 12)
            self.assertEqual(len(read()['cashflow']['reminders']), 1)
            with accounts.open('a') as f:
                f.write('2024-04-12,现金,Demo,A,125,CNY,1\n')
            self.assertIsNone(read()['cashflow']['estimate'])


if __name__ == '__main__':
    unittest.main()
