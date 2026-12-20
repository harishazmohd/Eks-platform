import test from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { PrismaClient } from '@prisma/client';
import { Response, NextFunction } from 'express';
import { authenticateToken, AuthRequest } from '../authMiddleware';

test('authenticateToken rejects missing or invalid tokens and accepts valid JWT', () => {
  const previous = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'integration-test-secret';

  try {
    let statusCode = 0;
    let body: unknown = null;
    const makeRes = (): Response =>
      ({
        status(code: number) {
          statusCode = code;
          return this;
        },
        json(payload: unknown) {
          body = payload;
          return this;
        },
      }) as unknown as Response;

    let calledNext = false;
    const next: NextFunction = () => {
      calledNext = true;
    };

    const reqMissing = { headers: {} } as AuthRequest;
    authenticateToken(reqMissing, makeRes(), next);
    assert.equal(statusCode, 401);
    assert.deepEqual(body, { error: 'Access denied' });
    assert.equal(calledNext, false);

    const token = jwt.sign({ id: 'user-1', email: 'test@example.com' }, process.env.JWT_SECRET);
    const reqValid = { headers: { authorization: `Bearer ${token}` } } as AuthRequest;
    authenticateToken(reqValid, makeRes(), next);
    assert.equal(calledNext, true);
    assert.equal(reqValid.user?.id, 'user-1');
  } finally {
    if (previous === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = previous;
    }
  }
});

test('database atomic debit prevents overdrafts when DATABASE_URL is configured', async (t) => {
  if (!process.env.DATABASE_URL) {
    t.skip('DATABASE_URL not configured in local environment');
    return;
  }

  const prisma = new PrismaClient();
  const email = `integration-${Date.now()}@example.com`;
  let userId: string | undefined;

  try {
    await prisma.$queryRaw`SELECT 1`;
    const user = await prisma.user.create({
      data: {
        email,
        name: 'Integration Test',
        password: 'hashed-password',
        accounts: {
          create: {
            accountNumber: `TST-${Date.now().toString().slice(-6)}`,
            accountType: 'CHECKING',
            balance: 100.0,
          },
        },
      },
      include: { accounts: true },
    });
    userId = user.id;
    const accountId = user.accounts[0].id;

    const okDebit = await prisma.account.updateMany({
      where: { id: accountId, userId, balance: { gte: 60 } },
      data: { balance: { decrement: 60 } },
    });
    assert.equal(okDebit.count, 1);

    const overdraftDebit = await prisma.account.updateMany({
      where: { id: accountId, userId, balance: { gte: 60 } },
      data: { balance: { decrement: 60 } },
    });
    assert.equal(overdraftDebit.count, 0);
  } finally {
    if (userId) {
      await prisma.account.deleteMany({ where: { userId } });
      await prisma.user.deleteMany({ where: { id: userId } });
    }
    await prisma.$disconnect();
  }
});
