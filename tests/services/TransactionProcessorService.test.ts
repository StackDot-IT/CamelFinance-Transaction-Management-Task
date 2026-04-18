import { Plan, Prisma } from '@prisma/client';
import { TransactionProcessorService } from '../../src/services/TransactionProcessorService';
import { UserRepository } from '../../src/repositories/UserRepository';
import { ProcessedTransactionRepository } from '../../src/repositories/ProcessedTransactionRepository';
import { CsvReaderService } from '../../src/services/CsvReaderService';
import { TransactionValidator } from '../../src/services/TransactionValidator';
import { ExpiryCalculator } from '../../src/services/ExpiryCalculator';
import { PrismaService } from '../../src/infrastructure/database/PrismaService';
import { Logger } from '../../src/utils/Logger';
import { RawTransaction } from '../../src/domain/entities/Transaction';
import { User } from '../../src/domain/entities/User';

type TxCallback<T> = (tx: Prisma.TransactionClient) => Promise<T>;

function buildRow(overrides: Partial<RawTransaction> = {}): RawTransaction {
  return {
    transaction_id: 'TXN-1001',
    username: 'john_doe',
    email: 'john@example.com',
    plan: 'monthly',
    amount: '9.99',
    transaction_date: '2026-04-10',
    ...overrides,
  };
}

function buildUser(overrides: Partial<User> = {}): User {
  return {
    id: 1,
    username: 'john_doe',
    email: 'john@example.com',
    plan: Plan.monthly,
    expiryDate: '2026-05-10',
    createdAt: new Date('2026-03-10T00:00:00Z'),
    updatedAt: new Date('2026-03-10T00:00:00Z'),
    ...overrides,
  };
}

describe('TransactionProcessorService', () => {
  let tx: Prisma.TransactionClient;
  let prisma: jest.Mocked<PrismaService>;
  let users: jest.Mocked<UserRepository>;
  let processed: jest.Mocked<ProcessedTransactionRepository>;
  let csvReader: jest.Mocked<CsvReaderService>;
  let logger: jest.Mocked<Logger>;
  let service: TransactionProcessorService;

  beforeEach(() => {
    tx = {} as Prisma.TransactionClient;

    prisma = {
      $transaction: jest.fn().mockImplementation(
        async <T>(callback: TxCallback<T>): Promise<T> => callback(tx),
      ),
      close: jest.fn(),
    } as unknown as jest.Mocked<PrismaService>;

    users = {
      findByUsername: jest.fn(),
      updateExpiry: jest.fn().mockResolvedValue(undefined),
      create: jest.fn().mockResolvedValue(undefined),
    } as unknown as jest.Mocked<UserRepository>;

    processed = {
      exists: jest.fn(),
      markProcessed: jest.fn().mockResolvedValue(undefined),
    } as unknown as jest.Mocked<ProcessedTransactionRepository>;

    csvReader = {
      read: jest.fn(),
    } as unknown as jest.Mocked<CsvReaderService>;

    logger = {
      info: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
    };

    service = new TransactionProcessorService(
      prisma,
      users,
      processed,
      csvReader,
      new TransactionValidator(),
      new ExpiryCalculator(),
      logger,
    );
  });

  it('updates expiry for an existing user', async () => {
    csvReader.read.mockReturnValue([buildRow()]);
    processed.exists.mockResolvedValue(false);
    users.findByUsername.mockResolvedValue(buildUser());

    const summary = await service.run('path.csv');

    expect(summary.updated).toBe(1);
    expect(summary.created).toBe(0);
    expect(summary.skipped).toHaveLength(0);
    expect(users.updateExpiry).toHaveBeenCalledWith(tx, 'john_doe', '2026-06-09');
    expect(processed.markProcessed).toHaveBeenCalledWith(tx, 'TXN-1001');
    expect(prisma.$transaction).toHaveBeenCalledWith(
      expect.any(Function),
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  });

  it('creates a new user when the username does not exist', async () => {
    csvReader.read.mockReturnValue([
      buildRow({
        transaction_id: 'TXN-1005',
        username: 'new_user_01',
        email: 'newuser@example.com',
        plan: 'yearly',
        amount: '99.99',
        transaction_date: '2026-04-14',
      }),
    ]);
    processed.exists.mockResolvedValue(false);
    users.findByUsername.mockResolvedValue(null);

    const summary = await service.run('path.csv');

    expect(summary.created).toBe(1);
    expect(summary.updated).toBe(0);
    expect(users.create).toHaveBeenCalledWith(tx, {
      username: 'new_user_01',
      email: 'newuser@example.com',
      plan: Plan.yearly,
      expiryDate: '2027-04-14',
    });
  });

  it('skips transactions that are already processed', async () => {
    csvReader.read.mockReturnValue([buildRow()]);
    processed.exists.mockResolvedValue(true);

    const summary = await service.run('path.csv');

    expect(summary.skipped).toHaveLength(1);
    expect(summary.skipped[0]).toEqual({ transactionId: 'TXN-1001', reason: 'already processed' });
    expect(users.findByUsername).not.toHaveBeenCalled();
    expect(users.updateExpiry).not.toHaveBeenCalled();
    expect(users.create).not.toHaveBeenCalled();
  });

  it('skips a row when username or plan is missing without touching the database', async () => {
    csvReader.read.mockReturnValue([buildRow({ transaction_id: 'TXN-BAD', username: '' })]);

    const summary = await service.run('path.csv');

    expect(summary.skipped).toHaveLength(1);
    expect(summary.skipped[0].reason).toContain('username or plan');
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('skips a row with an invalid plan', async () => {
    csvReader.read.mockReturnValue([buildRow({ transaction_id: 'TXN-BAD', plan: 'quarterly' })]);

    const summary = await service.run('path.csv');

    expect(summary.skipped).toHaveLength(1);
    expect(summary.skipped[0].reason).toContain('invalid plan');
  });

  it('logs a warning when the email differs but still updates the expiry', async () => {
    csvReader.read.mockReturnValue([buildRow({ email: 'different@example.com' })]);
    processed.exists.mockResolvedValue(false);
    users.findByUsername.mockResolvedValue(buildUser());

    const summary = await service.run('path.csv');

    expect(summary.updated).toBe(1);
    const warning = logger.warn.mock.calls.find((call) => call[0].includes('email mismatch'));
    expect(warning).toBeDefined();
    expect(users.updateExpiry).toHaveBeenCalled();
  });

  it('chains expiry updates across multiple rows for the same user', async () => {
    csvReader.read.mockReturnValue([
      buildRow({ transaction_id: 'TXN-1001' }),
      buildRow({ transaction_id: 'TXN-1004', transaction_date: '2026-04-13' }),
    ]);

    processed.exists.mockResolvedValue(false);
    users.findByUsername
      .mockResolvedValueOnce(buildUser({ expiryDate: '2026-05-10' }))
      .mockResolvedValueOnce(buildUser({ expiryDate: '2026-06-09' }));

    const summary = await service.run('path.csv');

    expect(summary.updated).toBe(2);
    expect(users.updateExpiry).toHaveBeenNthCalledWith(1, tx, 'john_doe', '2026-06-09');
    expect(users.updateExpiry).toHaveBeenNthCalledWith(2, tx, 'john_doe', '2026-07-09');
  });

  it('marks a transaction as skipped when the Prisma transaction throws', async () => {
    csvReader.read.mockReturnValue([buildRow()]);
    processed.exists.mockResolvedValue(false);
    users.findByUsername.mockRejectedValue(new Error('serialization failure'));

    const summary = await service.run('path.csv');

    expect(summary.updated).toBe(0);
    expect(summary.skipped).toHaveLength(1);
    expect(summary.skipped[0].reason).toBe('serialization failure');
    expect(logger.error).toHaveBeenCalled();
  });

  it('uses Serializable isolation for every transaction', async () => {
    csvReader.read.mockReturnValue([buildRow()]);
    processed.exists.mockResolvedValue(false);
    users.findByUsername.mockResolvedValue(buildUser());

    await service.run('path.csv');

    const options = prisma.$transaction.mock.calls[0][1];
    expect(options).toEqual({
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    });
  });

  it('returns a correct summary for a mixed batch', async () => {
    csvReader.read.mockReturnValue([
      buildRow({ transaction_id: 'TXN-EXISTING', username: 'existing_user' }),
      buildRow({
        transaction_id: 'TXN-NEW',
        username: 'brand_new',
        email: 'new@example.com',
        plan: 'yearly',
      }),
      buildRow({ transaction_id: 'TXN-BAD', username: '', plan: '' }),
    ]);

    processed.exists.mockResolvedValue(false);
    users.findByUsername
      .mockResolvedValueOnce(
        buildUser({ username: 'existing_user', email: 'existing@example.com', expiryDate: '2026-05-01' }),
      )
      .mockResolvedValueOnce(null);

    const summary = await service.run('path.csv');

    expect(summary.updated).toBe(1);
    expect(summary.created).toBe(1);
    expect(summary.skipped).toHaveLength(1);
    expect(summary.total).toBe(3);
  });
});
