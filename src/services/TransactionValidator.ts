import { RawTransaction, Transaction } from '../domain/entities/Transaction';
import { isValidPlan, Plan } from '../domain/enums/Plan';

export type ValidationResult =
  | { valid: true; transaction: Transaction }
  | { valid: false; reason: string };

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export class TransactionValidator {
  validate(row: RawTransaction): ValidationResult {
    const transactionId = (row.transaction_id ?? '').trim();
    const username = (row.username ?? '').trim();
    const email = (row.email ?? '').trim();
    const plan = (row.plan ?? '').trim();
    const transactionDate = (row.transaction_date ?? '').trim();
    const amount = (row.amount ?? '').trim();

    if (!transactionId) {
      return { valid: false, reason: 'missing transaction_id' };
    }

    if (!username || !plan) {
      return { valid: false, reason: 'missing username or plan' };
    }

    if (!isValidPlan(plan)) {
      return { valid: false, reason: `invalid plan "${plan}"` };
    }

    if (!DATE_PATTERN.test(transactionDate)) {
      return { valid: false, reason: `invalid transaction_date "${transactionDate}"` };
    }

    const parsedAmount = parseFloat(amount);
    if (Number.isNaN(parsedAmount)) {
      return { valid: false, reason: `invalid amount "${amount}"` };
    }

    return {
      valid: true,
      transaction: {
        transactionId,
        username,
        email,
        plan: plan as Plan,
        amount: parsedAmount,
        transactionDate,
      },
    };
  }
}
