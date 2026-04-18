import { Plan } from '@prisma/client';
import { ExpiryCalculator } from '../../src/services/ExpiryCalculator';

describe('ExpiryCalculator', () => {
  const calculator = new ExpiryCalculator();

  describe('extend', () => {
    it('adds 30 days for a monthly plan', () => {
      expect(calculator.extend('2026-05-10', Plan.monthly)).toBe('2026-06-09');
    });

    it('adds 365 days for a yearly plan', () => {
      expect(calculator.extend('2027-04-11', Plan.yearly)).toBe('2028-04-10');
    });

    it('handles end-of-month overflow', () => {
      expect(calculator.extend('2026-01-31', Plan.monthly)).toBe('2026-03-02');
    });

    it('handles a year that crosses a leap year', () => {
      expect(calculator.extend('2028-01-31', Plan.yearly)).toBe('2029-01-30');
    });
  });

  describe('fromTransactionDate', () => {
    it('adds 30 days to the transaction date for monthly', () => {
      expect(calculator.fromTransactionDate('2026-04-14', Plan.monthly)).toBe('2026-05-14');
    });

    it('adds 365 days to the transaction date for yearly', () => {
      expect(calculator.fromTransactionDate('2026-04-14', Plan.yearly)).toBe('2027-04-14');
    });
  });
});
