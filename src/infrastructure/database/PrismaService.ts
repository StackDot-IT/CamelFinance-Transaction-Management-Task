import { PrismaClient } from '@prisma/client';
import '../../config/env';

export class PrismaService extends PrismaClient {
  async close(): Promise<void> {
    await this.$disconnect();
  }
}
