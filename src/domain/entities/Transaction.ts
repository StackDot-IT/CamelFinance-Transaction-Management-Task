import { Plan } from '@prisma/client';

export interface RawTransaction {
  transaction_id: string;
  username: string;
  email: string;
  plan: string;
  amount: string;
  transaction_date: string;
}

export interface Transaction {
  transactionId: string;
  username: string;
  email: string;
  plan: Plan;
  amount: number;
  transactionDate: string;
}
