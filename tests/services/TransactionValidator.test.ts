import { Plan } from '@prisma/client';
import { TransactionValidator } from '../../src/services/TransactionValidator';
import { RawTransaction } from '../../src/domain/entities/Transaction';

describe('TransactionValidator', () => {
  const validator = new TransactionValidator();

  const baseRow: RawTransaction = {
    transaction_id: 'TXN-1001',
    username: 'john_doe',
    email: 'john@example.com',
    plan: 'monthly',
    amount: '9.99',
    transaction_date: '2026-04-10',
  };

  it('returns a valid transaction for a well-formed row', () => {
    const result = validator.validate(baseRow);

    expect(result.valid).toBe(true);
    if (result.valid) {
      expect(result.transaction).toEqual({
        transactionId: 'TXN-1001',
        username: 'john_doe',
        email: 'john@example.com',
        plan: Plan.monthly,
        amount: 9.99,
        transactionDate: '2026-04-10',
      });
    }
  });

  it('rejects a row with an empty transaction_id', () => {
    const result = validator.validate({ ...baseRow, transaction_id: '' });

    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.reason).toContain('transaction_id');
    }
  });

  it('rejects a row with an empty username', () => {
    const result = validator.validate({ ...baseRow, username: '' });

    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.reason).toContain('username or plan');
    }
  });

  it('rejects a row with an empty plan', () => {
    const result = validator.validate({ ...baseRow, plan: '' });

    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.reason).toContain('username or plan');
    }
  });

  it('rejects a row with an unknown plan value', () => {
    const result = validator.validate({ ...baseRow, plan: 'quarterly' });

    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.reason).toContain('invalid plan');
    }
  });

  it('rejects a row with a malformed transaction_date', () => {
    const result = validator.validate({ ...baseRow, transaction_date: '14/04/2026' });

    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.reason).toContain('invalid transaction_date');
    }
  });

  it('rejects a row with a non-numeric amount', () => {
    const result = validator.validate({ ...baseRow, amount: 'abc' });

    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.reason).toContain('invalid amount');
    }
  });
});
