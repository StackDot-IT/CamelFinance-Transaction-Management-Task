import { Prisma } from '@prisma/client';
import { PrismaService } from '../infrastructure/database/PrismaService';
import { UserRepository } from '../repositories/UserRepository';
import { ProcessedTransactionRepository } from '../repositories/ProcessedTransactionRepository';
import { CsvReaderService } from './CsvReaderService';
import { TransactionValidator } from './TransactionValidator';
import { ExpiryCalculator } from './ExpiryCalculator';
import { Logger } from '../utils/Logger';
import { Transaction } from '../domain/entities/Transaction';

export interface SkippedTransaction {
  transactionId: string;
  reason: string;
}

export interface ProcessingSummary {
  total: number;
  updated: number;
  created: number;
  skipped: SkippedTransaction[];
}

type TransactionOutcome =
  | { kind: 'already_processed' }
  | { kind: 'updated'; previousExpiry: string; newExpiry: string; previousEmail: string }
  | { kind: 'created'; expiryDate: string };

export class TransactionProcessorService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly users: UserRepository,
    private readonly processed: ProcessedTransactionRepository,
    private readonly csvReader: CsvReaderService,
    private readonly validator: TransactionValidator,
    private readonly expiryCalculator: ExpiryCalculator,
    private readonly logger: Logger,
  ) {}

  async run(csvPath: string): Promise<ProcessingSummary> {
    this.logger.info('=== Transaction Processing Started ===');

    const rows = this.csvReader.read(csvPath);
    this.logger.info(`CSV loaded: ${rows.length} transactions`);

    const summary: ProcessingSummary = {
      total: rows.length,
      updated: 0,
      created: 0,
      skipped: [],
    };

    for (const row of rows) {
      const result = this.validator.validate(row);

      if (!result.valid) {
        const transactionId = row.transaction_id || 'UNKNOWN';
        summary.skipped.push({ transactionId, reason: result.reason });
        this.logger.warn(`SKIPPED: ${transactionId} — ${result.reason}`);
        continue;
      }

      await this.handleTransaction(result.transaction, summary);
    }

    this.logger.info(
      `=== Summary: ${summary.updated} updated, ${summary.created} created, ${summary.skipped.length} skipped ===`,
    );

    return summary;
  }

  private async handleTransaction(
    transaction: Transaction,
    summary: ProcessingSummary,
  ): Promise<void> {
    try {
      const outcome = await this.prisma.$transaction(
        async (tx) => this.runInTransaction(tx, transaction),
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
      this.recordOutcome(transaction, outcome, summary);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`ERROR: ${transaction.transactionId} — ${message}`);
      summary.skipped.push({ transactionId: transaction.transactionId, reason: message });
    }
  }

  private async runInTransaction(
    tx: Prisma.TransactionClient,
    transaction: Transaction,
  ): Promise<TransactionOutcome> {
    const alreadyProcessed = await this.processed.exists(tx, transaction.transactionId);
    if (alreadyProcessed) {
      return { kind: 'already_processed' };
    }

    const user = await this.users.findByUsername(tx, transaction.username);

    if (user) {
      const newExpiry = this.expiryCalculator.extend(user.expiryDate, transaction.plan);
      await this.users.updateExpiry(tx, transaction.username, newExpiry);
      await this.processed.markProcessed(tx, transaction.transactionId);
      return {
        kind: 'updated',
        previousEmail: user.email,
        previousExpiry: user.expiryDate,
        newExpiry,
      };
    }

    const expiryDate = this.expiryCalculator.fromTransactionDate(
      transaction.transactionDate,
      transaction.plan,
    );
    await this.users.create(tx, {
      username: transaction.username,
      email: transaction.email,
      plan: transaction.plan,
      expiryDate,
    });
    await this.processed.markProcessed(tx, transaction.transactionId);
    return { kind: 'created', expiryDate };
  }

  private recordOutcome(
    transaction: Transaction,
    outcome: TransactionOutcome,
    summary: ProcessingSummary,
  ): void {
    if (outcome.kind === 'already_processed') {
      summary.skipped.push({
        transactionId: transaction.transactionId,
        reason: 'already processed',
      });
      this.logger.warn(`SKIPPED: ${transaction.transactionId} — already processed`);
      return;
    }

    if (outcome.kind === 'updated') {
      if (outcome.previousEmail !== transaction.email) {
        this.logger.warn(
          `WARNING: ${transaction.username} — email mismatch (DB: ${outcome.previousEmail}, CSV: ${transaction.email}), expiry updated only`,
        );
      }
      this.logger.info(
        `UPDATED: ${transaction.username} — expiry: ${outcome.previousExpiry} → ${outcome.newExpiry}`,
      );
      summary.updated += 1;
      return;
    }

    this.logger.info(`CREATED: ${transaction.username} — expiry: ${outcome.expiryDate}`);
    summary.created += 1;
  }
}
