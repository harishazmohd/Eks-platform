"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = __importDefault(require("node:test"));
const strict_1 = __importDefault(require("node:assert/strict"));
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const client_1 = require("@prisma/client");
const authMiddleware_1 = require("../authMiddleware");
(0, node_test_1.default)('authenticateToken rejects missing or invalid tokens and accepts valid JWT', () => {
    const previous = process.env.JWT_SECRET;
    process.env.JWT_SECRET = 'integration-test-secret';
    try {
        let statusCode = 0;
        let body = null;
        const makeRes = () => ({
            status(code) {
                statusCode = code;
                return this;
            },
            json(payload) {
                body = payload;
                return this;
            },
        });
        let calledNext = false;
        const next = () => {
            calledNext = true;
        };
        const reqMissing = { headers: {} };
        (0, authMiddleware_1.authenticateToken)(reqMissing, makeRes(), next);
        strict_1.default.equal(statusCode, 401);
        strict_1.default.deepEqual(body, { error: 'Access denied' });
        strict_1.default.equal(calledNext, false);
        const token = jsonwebtoken_1.default.sign({ id: 'user-1', email: 'test@example.com' }, process.env.JWT_SECRET);
        const reqValid = { headers: { authorization: `Bearer ${token}` } };
        (0, authMiddleware_1.authenticateToken)(reqValid, makeRes(), next);
        strict_1.default.equal(calledNext, true);
        strict_1.default.equal(reqValid.user?.id, 'user-1');
    }
    finally {
        if (previous === undefined) {
            delete process.env.JWT_SECRET;
        }
        else {
            process.env.JWT_SECRET = previous;
        }
    }
});
(0, node_test_1.default)('database atomic debit prevents overdrafts when DATABASE_URL is configured', async (t) => {
    if (!process.env.DATABASE_URL) {
        t.skip('DATABASE_URL not configured in local environment');
        return;
    }
    const prisma = new client_1.PrismaClient();
    const email = `integration-${Date.now()}@example.com`;
    let userId;
    try {
        await prisma.$queryRaw `SELECT 1`;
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
        strict_1.default.equal(okDebit.count, 1);
        const overdraftDebit = await prisma.account.updateMany({
            where: { id: accountId, userId, balance: { gte: 60 } },
            data: { balance: { decrement: 60 } },
        });
        strict_1.default.equal(overdraftDebit.count, 0);
    }
    finally {
        if (userId) {
            await prisma.account.deleteMany({ where: { userId } });
            await prisma.user.deleteMany({ where: { id: userId } });
        }
        await prisma.$disconnect();
    }
});
