import { Plan } from '@prisma/client';

export { Plan };

export const PLAN_DURATION_DAYS: Record<Plan, number> = {
  monthly: 30,
  yearly: 365,
};

export function isValidPlan(value: string): value is Plan {
  return value === Plan.monthly || value === Plan.yearly;
}
