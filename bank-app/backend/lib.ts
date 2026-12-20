import crypto from 'crypto';
import { Prisma } from '@prisma/client';

/**
 * HTTP-aware error thrown inside Prisma transactions so routes can return
 * deterministic 4xx status codes on atomic validation failures.
 */
export class HttpError extends Error {
  constructor(public readonly statusCode: number, message: string) {
    super(message);
    this.name = 'HttpError';
  }
}

export function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

export function isValidEmail(value: unknown): value is string {
  return typeof value === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export function parsePositiveAmount(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const num = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(num) || num <= 0) return null;
  const rounded = Math.round(num * 100) / 100;
  return rounded > 0 ? rounded : null;
}

export function parseNonNegativeAmount(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return 0;
  const num = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.round(num * 100) / 100;
}

export function toNumber(value: Prisma.Decimal | number | string | null | undefined): number {
  if (value === null || value === undefined) return 0;
  return Number(value);
}

export function generateAccountNumber(prefix: string): string {
  const digits = crypto.randomInt(100000, 1000000);
  return `${prefix}-${digits}`;
}

export function generateMaskedCardDetails(brand: string): { cardNumber: string; expiryDate: string } {
  const prefix = brand === 'MASTERCARD' ? '5425' : '4829';
  const last4 = crypto.randomInt(1000, 10000).toString();
  const now = new Date();
  const expMonth = String(now.getMonth() + 1).padStart(2, '0');
  const expYear = String((now.getFullYear() + 3) % 100).padStart(2, '0');
  return {
    cardNumber: `${prefix}••••••••${last4}`,
    expiryDate: `${expMonth}/${expYear}`,
  };
}

export function serializeAccount<T extends { balance: Prisma.Decimal | number }>(account: T) {
  return { ...account, balance: toNumber(account.balance) };
}

export function serializeTransaction<
  T extends { amount: Prisma.Decimal | number; account?: { balance: Prisma.Decimal | number } }
>(tx: T) {
  return {
    ...tx,
    amount: toNumber(tx.amount),
    ...(tx.account ? { account: serializeAccount(tx.account) } : {}),
  };
}

export function serializeLoan<T extends { amount: Prisma.Decimal | number; interestRate: Prisma.Decimal | number }>(
  loan: T
) {
  return {
    ...loan,
    amount: toNumber(loan.amount),
    interestRate: toNumber(loan.interestRate),
  };
}

export function serializeVault<
  T extends { targetAmount: Prisma.Decimal | number; currentAmount: Prisma.Decimal | number }
>(vault: T) {
  return {
    ...vault,
    targetAmount: toNumber(vault.targetAmount),
    currentAmount: toNumber(vault.currentAmount),
  };
}

export function serializeCard<T extends { dailyLimit: Prisma.Decimal | number }>(card: T) {
  return {
    ...card,
    dailyLimit: toNumber(card.dailyLimit),
  };
}
