import { config } from './config/env';
import { PrismaService } from './infrastructure/database/PrismaService';
import { UserRepository } from './repositories/UserRepository';
import { ProcessedTransactionRepository } from './repositories/ProcessedTransactionRepository';
import { CsvReaderService } from './services/CsvReaderService';
import { TransactionValidator } from './services/TransactionValidator';
import { ExpiryCalculator } from './services/ExpiryCalculator';
import { TransactionProcessorService } from './services/TransactionProcessorService';
import { FileLogger } from './utils/Logger';

async function bootstrap(): Promise<void> {
  const logger = new FileLogger();
  const prisma = new PrismaService();

  const processor = new TransactionProcessorService(
    prisma,
    new UserRepository(),
    new ProcessedTransactionRepository(),
    new CsvReaderService(),
    new TransactionValidator(),
    new ExpiryCalculator(),
    logger,
  );

  try {
    await processor.run(config.csvPath);
  } finally {
    await prisma.close();
    logger.close();
  }
}

bootstrap().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error('Fatal error:', message);
  process.exit(1);
});
