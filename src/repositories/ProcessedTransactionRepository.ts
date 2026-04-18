import { PrismaExecutor } from '../infrastructure/database/PrismaExecutor';

export class ProcessedTransactionRepository {
  async exists(tx: PrismaExecutor, transactionId: string): Promise<boolean> {
    const record = await tx.processedTransaction.findUnique({
      where: { transactionId },
      select: { id: true },
    });
    return record !== null;
  }

  async markProcessed(tx: PrismaExecutor, transactionId: string): Promise<void> {
    await tx.processedTransaction.create({
      data: { transactionId },
    });
  }
}
