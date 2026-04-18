import { NewUser, User } from '../domain/entities/User';
import { PrismaExecutor } from '../infrastructure/database/PrismaExecutor';
import { toDateString, toUtcDate } from '../utils/dateHelpers';

type UserRecord = {
  id: number;
  username: string;
  email: string;
  plan: User['plan'];
  expiryDate: Date;
  createdAt: Date;
  updatedAt: Date;
};

export class UserRepository {
  async findByUsername(tx: PrismaExecutor, username: string): Promise<User | null> {
    const record = await tx.user.findUnique({ where: { username } });
    return record ? this.toEntity(record) : null;
  }

  async updateExpiry(tx: PrismaExecutor, username: string, newExpiry: string): Promise<void> {
    await tx.user.update({
      where: { username },
      data: { expiryDate: toUtcDate(newExpiry) },
    });
  }

  async create(tx: PrismaExecutor, user: NewUser): Promise<void> {
    await tx.user.create({
      data: {
        username: user.username,
        email: user.email,
        plan: user.plan,
        expiryDate: toUtcDate(user.expiryDate),
      },
    });
  }

  private toEntity(record: UserRecord): User {
    return {
      id: record.id,
      username: record.username,
      email: record.email,
      plan: record.plan,
      expiryDate: toDateString(record.expiryDate),
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    };
  }
}
