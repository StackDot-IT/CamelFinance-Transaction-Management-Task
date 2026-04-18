import { Plan } from '@prisma/client';

export interface User {
  id: number;
  username: string;
  email: string;
  plan: Plan;
  expiryDate: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface NewUser {
  username: string;
  email: string;
  plan: Plan;
  expiryDate: string;
}
