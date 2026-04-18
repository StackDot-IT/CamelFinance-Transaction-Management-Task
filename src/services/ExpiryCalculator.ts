import { Plan, PLAN_DURATION_DAYS } from '../domain/enums/Plan';

export class ExpiryCalculator {
  extend(currentExpiry: string, plan: Plan): string {
    return this.addDays(currentExpiry, PLAN_DURATION_DAYS[plan]);
  }

  fromTransactionDate(transactionDate: string, plan: Plan): string {
    return this.addDays(transactionDate, PLAN_DURATION_DAYS[plan]);
  }

  private addDays(dateStr: string, days: number): string {
    const [year, month, day] = dateStr.split('-').map(Number);
    const date = new Date(year, month - 1, day);
    date.setDate(date.getDate() + days);

    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
}
