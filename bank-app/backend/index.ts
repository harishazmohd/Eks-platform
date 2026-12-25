import express, { Request, Response } from 'express';
import cors from 'cors';
import { Prisma, PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { authenticateToken, AuthRequest, getJwtSecret } from './authMiddleware';
import {
  HttpError,
  generateAccountNumber,
  generateMaskedCardDetails,
  isNonEmptyString,
  isValidEmail,
  parseNonNegativeAmount,
  parsePositiveAmount,
  serializeAccount,
  serializeCard,
  serializeLoan,
  serializeTransaction,
  serializeVault,
  toNumber,
} from './lib';

const app = express();

let dbUrl = process.env.DATABASE_URL;
if (!dbUrl && process.env.DB_HOST && process.env.DB_USER && process.env.DB_PASSWORD && process.env.DB_NAME) {
  let port = process.env.DB_PORT || '5432';
  if (port.startsWith('tcp://')) {
    port = '5432';
  }
  const encodedUser = encodeURIComponent(process.env.DB_USER);
  const encodedPassword = encodeURIComponent(process.env.DB_PASSWORD);
  dbUrl = `postgresql://${encodedUser}:${encodedPassword}@${process.env.DB_HOST}:${port}/${process.env.DB_NAME}?sslmode=verify-full&sslrootcert=./global-bundle.pem`;
  console.log({ DB_URL_MASKED: dbUrl.replace(encodedPassword, '***') });
}

const prisma = new PrismaClient(dbUrl ? { datasources: { db: { url: dbUrl } } } : undefined);
const PORT = process.env.PORT || 8080;
const JWT_SECRET = getJwtSecret();

const VALID_ACCOUNT_TYPES = ['CHECKING', 'SAVINGS', 'CREDIT', 'VAULT'] as const;
const VALID_CARD_TYPES = ['VIRTUAL', 'PHYSICAL'] as const;

app.use(cors());
app.use(express.json());

function handleRouteError(res: Response, error: unknown, fallbackMessage: string): void {
  if (error instanceof HttpError) {
    res.status(error.statusCode).json({ error: error.message });
    return;
  }
  console.error(error);
  res.status(500).json({ error: fallbackMessage });
}

/**
 * Atomically checks ownership + sufficient funds and debits the account in one
 * SQL UPDATE inside the active transaction, preventing TOCTOU overdrafts.
 */
async function debitAccountTx(
  tx: Prisma.TransactionClient,
  accountId: string,
  userId: string,
  amount: number,
  notFoundMessage = 'Account not found or unauthorized'
) {
  const debited = await tx.account.updateMany({
    where: {
      id: accountId,
      userId,
      balance: { gte: amount },
    },
    data: { balance: { decrement: amount } },
  });

  if (debited.count === 0) {
    const existing = await tx.account.findFirst({
      where: { id: accountId, userId },
      select: { id: true },
    });
    if (!existing) {
      throw new HttpError(404, notFoundMessage);
    }
    throw new HttpError(400, 'Insufficient funds');
  }

  return tx.account.findUniqueOrThrow({ where: { id: accountId } });
}

// Root health check for ALB
app.get('/', (_req: Request, res: Response) => {
  res.status(200).json({ status: 'ok', service: 'bankapp-backend' });
});

// Health check
app.get('/health', async (_req: Request, res: Response) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.status(200).json({ status: 'ok', database: 'connected' });
  } catch (error) {
    console.error('Database connection failed during health check:', error);
    res.status(503).json({ status: 'error', database: 'disconnected' });
  }
});

// --- AUTH ROUTES ---

// Register
app.post('/api/auth/register', async (req: Request, res: Response): Promise<void> => {
  const { email, name, password } = req.body ?? {};
  if (!isValidEmail(email) || !isNonEmptyString(name) || typeof password !== 'string' || password.length < 6) {
    res.status(400).json({ error: 'Valid name, email, and password (min 6 characters) are required' });
    return;
  }

  const normalizedEmail = email.trim().toLowerCase();
  const normalizedName = name.trim();

  try {
    const existingUser = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (existingUser) {
      res.status(400).json({ error: 'User already exists' });
      return;
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    let user = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const checkingAccNum = generateAccountNumber('CHK');
        const savingsAccNum = generateAccountNumber('SAV');

        user = await prisma.user.create({
          data: {
            email: normalizedEmail,
            name: normalizedName,
            password: hashedPassword,
            accounts: {
              create: [
                {
                  accountNumber: checkingAccNum,
                  accountType: 'CHECKING',
                  balance: 1500.0,
                  transactions: {
                    create: {
                      type: 'DEPOSIT',
                      amount: 1500.0,
                      category: 'SALARY',
                      status: 'COMPLETED',
                      description: 'Initial Opening Bonus & Salary Deposit',
                    },
                  },
                },
                {
                  accountNumber: savingsAccNum,
                  accountType: 'SAVINGS',
                  balance: 500.0,
                  transactions: {
                    create: {
                      type: 'DEPOSIT',
                      amount: 500.0,
                      category: 'GENERAL',
                      status: 'COMPLETED',
                      description: 'Welcome Savings Reserve',
                    },
                  },
                },
              ],
            },
          },
          include: { accounts: true },
        });
        break;
      } catch (err) {
        const prismaErr = err as { code?: string; meta?: { target?: string[] } };
        if (prismaErr?.code === 'P2002' && prismaErr.meta?.target?.includes('email')) {
          throw new HttpError(400, 'User already exists');
        }
        if (prismaErr?.code === 'P2002' && attempt < 2) {
          continue;
        }
        throw err;
      }
    }

    if (!user) {
      throw new Error('Failed to generate unique account numbers');
    }

    res.status(201).json({
      message: 'User created successfully',
      user: { id: user.id, email: user.email, name: user.name },
    });
  } catch (error) {
    handleRouteError(res, error, 'Registration failed');
  }
});

// Login
app.post('/api/auth/login', async (req: Request, res: Response): Promise<void> => {
  const { email, password } = req.body ?? {};
  if (!isValidEmail(email) || typeof password !== 'string' || password.length === 0) {
    res.status(400).json({ error: 'Email and password are required' });
    return;
  }

  try {
    const user = await prisma.user.findUnique({ where: { email: email.trim().toLowerCase() } });
    if (!user) {
      res.status(400).json({ error: 'Invalid email or password' });
      return;
    }

    const validPassword = await bcrypt.compare(password, user.password);
    if (!validPassword) {
      res.status(400).json({ error: 'Invalid email or password' });
      return;
    }

    const token = jwt.sign({ id: user.id, email: user.email }, JWT_SECRET, { expiresIn: '24h' });
    res.status(200).json({ token, user: { id: user.id, email: user.email, name: user.name } });
  } catch {
    res.status(500).json({ error: 'Login failed' });
  }
});

// --- PROTECTED ROUTES ---

// Get user accounts
app.get('/api/accounts', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const accounts = await prisma.account.findMany({
      where: { userId: req.user!.id },
      orderBy: { createdAt: 'asc' },
    });
    res.status(200).json(accounts.map(serializeAccount));
  } catch {
    res.status(500).json({ error: 'Failed to fetch accounts' });
  }
});

// Create new account
app.post('/api/accounts/create', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  const { accountType, initialDeposit } = req.body ?? {};
  if (
    accountType !== undefined &&
    (typeof accountType !== 'string' ||
      !VALID_ACCOUNT_TYPES.includes(accountType as (typeof VALID_ACCOUNT_TYPES)[number]))
  ) {
    res.status(400).json({ error: 'Invalid account type' });
    return;
  }

  const type = typeof accountType === 'string' ? accountType : 'SAVINGS';
  const depositAmount = parseNonNegativeAmount(initialDeposit);
  if (depositAmount === null) {
    res.status(400).json({ error: 'Initial deposit must be a non-negative number' });
    return;
  }

  try {
    const prefix = type.slice(0, 3).toUpperCase();
    const accNumber = generateAccountNumber(prefix);

    const newAccount = await prisma.account.create({
      data: {
        userId: req.user!.id,
        accountNumber: accNumber,
        accountType: type,
        balance: depositAmount,
        ...(depositAmount > 0
          ? {
              transactions: {
                create: {
                  type: 'DEPOSIT',
                  amount: depositAmount,
                  category: 'GENERAL',
                  status: 'COMPLETED',
                  description: `Initial funding for new ${type} account`,
                },
              },
            }
          : {}),
      },
    });

    res.status(201).json(serializeAccount(newAccount));
  } catch (error) {
    handleRouteError(res, error, 'Failed to create account');
  }
});

// Deposit funds
app.post('/api/accounts/deposit', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  const { accountId, amount, category, description } = req.body ?? {};
  const parsedAmount = parsePositiveAmount(amount);

  if (!isNonEmptyString(accountId) || parsedAmount === null) {
    res.status(400).json({ error: 'Invalid deposit amount or account' });
    return;
  }

  try {
    const updatedAccount = await prisma.$transaction(async (tx) => {
      const account = await tx.account.findFirst({
        where: { id: accountId, userId: req.user!.id },
      });

      if (!account) {
        throw new HttpError(404, 'Account not found or unauthorized');
      }

      const updated = await tx.account.update({
        where: { id: account.id },
        data: { balance: { increment: parsedAmount } },
      });

      await tx.transaction.create({
        data: {
          accountId: account.id,
          type: 'DEPOSIT',
          amount: parsedAmount,
          category: isNonEmptyString(category) ? category.trim() : 'SALARY',
          status: 'COMPLETED',
          description: isNonEmptyString(description) ? description.trim() : 'Direct Deposit',
        },
      });

      return updated;
    });

    res.status(200).json({ message: 'Deposit successful', account: serializeAccount(updatedAccount) });
  } catch (error) {
    handleRouteError(res, error, 'Deposit failed');
  }
});

// Withdraw / Pay Bill funds
app.post('/api/accounts/withdraw', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  const { accountId, amount, category, description } = req.body ?? {};
  const parsedAmount = parsePositiveAmount(amount);

  if (!isNonEmptyString(accountId) || parsedAmount === null) {
    res.status(400).json({ error: 'Invalid withdrawal amount or account' });
    return;
  }

  try {
    const updatedAccount = await prisma.$transaction(async (tx) => {
      const updated = await debitAccountTx(tx, accountId, req.user!.id, parsedAmount);

      await tx.transaction.create({
        data: {
          accountId: updated.id,
          type: 'WITHDRAWAL',
          amount: parsedAmount,
          category: isNonEmptyString(category) ? category.trim() : 'UTILITIES',
          status: 'COMPLETED',
          description: isNonEmptyString(description) ? description.trim() : 'Bill Payment / Withdrawal',
        },
      });

      return updated;
    });

    res.status(200).json({ message: 'Withdrawal successful', account: serializeAccount(updatedAccount) });
  } catch (error) {
    handleRouteError(res, error, 'Withdrawal failed');
  }
});

// Transfer funds
app.post('/api/transactions/transfer', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  const { fromAccountId, toAccountNumber, amount, category, description } = req.body ?? {};
  const parsedAmount = parsePositiveAmount(amount);

  if (!isNonEmptyString(fromAccountId) || !isNonEmptyString(toAccountNumber) || parsedAmount === null) {
    res.status(400).json({ error: 'Invalid transfer details' });
    return;
  }

  try {
    await prisma.$transaction(async (tx) => {
      const toAccount = await tx.account.findUnique({
        where: { accountNumber: toAccountNumber.trim() },
      });

      if (!toAccount) {
        throw new HttpError(404, 'Destination account not found');
      }

      if (fromAccountId === toAccount.id) {
        throw new HttpError(400, 'Cannot transfer to the same account');
      }

      const fromAccount = await debitAccountTx(
        tx,
        fromAccountId,
        req.user!.id,
        parsedAmount,
        'Source account not found or unauthorized'
      );

      await tx.account.update({
        where: { id: toAccount.id },
        data: { balance: { increment: parsedAmount } },
      });

      await tx.transaction.create({
        data: {
          accountId: fromAccount.id,
          type: 'TRANSFER_OUT',
          amount: parsedAmount,
          category: isNonEmptyString(category) ? category.trim() : 'TRANSFER',
          status: 'COMPLETED',
          description: isNonEmptyString(description) ? description.trim() : `Transfer to ${toAccount.accountNumber}`,
        },
      });

      await tx.transaction.create({
        data: {
          accountId: toAccount.id,
          type: 'TRANSFER_IN',
          amount: parsedAmount,
          category: isNonEmptyString(category) ? category.trim() : 'TRANSFER',
          status: 'COMPLETED',
          description: isNonEmptyString(description) ? description.trim() : `Transfer from ${fromAccount.accountNumber}`,
        },
      });
    });

    res.status(200).json({ message: 'Transfer successful' });
  } catch (error) {
    handleRouteError(res, error, 'Transfer failed');
  }
});

// Get transaction history
app.get('/api/transactions/history', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userAccounts = await prisma.account.findMany({
      where: { userId: req.user!.id },
      select: { id: true },
    });

    const accountIds = userAccounts.map((a) => a.id);

    const transactions = await prisma.transaction.findMany({
      where: { accountId: { in: accountIds } },
      orderBy: { createdAt: 'desc' },
      include: { account: true },
    });

    res.status(200).json(transactions.map(serializeTransaction));
  } catch {
    res.status(500).json({ error: 'Failed to fetch history' });
  }
});

// Get beneficiaries
app.get('/api/beneficiaries', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const beneficiaries = await prisma.beneficiary.findMany({
      where: { userId: req.user!.id },
      orderBy: { createdAt: 'desc' },
    });
    res.status(200).json(beneficiaries);
  } catch {
    res.status(500).json({ error: 'Failed to fetch beneficiaries' });
  }
});

// Add beneficiary
app.post('/api/beneficiaries', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  const { name, accountNumber } = req.body ?? {};
  if (!isNonEmptyString(name) || !isNonEmptyString(accountNumber)) {
    res.status(400).json({ error: 'Missing name or account number' });
    return;
  }
  try {
    const beneficiary = await prisma.beneficiary.create({
      data: { userId: req.user!.id, name: name.trim(), accountNumber: accountNumber.trim() },
    });
    res.status(201).json(beneficiary);
  } catch (err: unknown) {
    const prismaError = err as { code?: string };
    if (prismaError?.code === 'P2002') {
      res.status(400).json({ error: 'Beneficiary with this account number already exists' });
      return;
    }
    res.status(500).json({ error: 'Failed to add beneficiary' });
  }
});

// Delete beneficiary
app.delete('/api/beneficiaries/:id', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  const { id } = req.params;
  try {
    const deleted = await prisma.beneficiary.deleteMany({
      where: { id, userId: req.user!.id },
    });
    if (deleted.count === 0) {
      res.status(404).json({ error: 'Beneficiary not found' });
      return;
    }
    res.status(200).json({ message: 'Beneficiary deleted successfully' });
  } catch {
    res.status(500).json({ error: 'Failed to delete beneficiary' });
  }
});

// Get loans
app.get('/api/loans', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const loans = await prisma.loan.findMany({
      where: { userId: req.user!.id },
      orderBy: { createdAt: 'desc' },
    });
    res.status(200).json(loans.map(serializeLoan));
  } catch {
    res.status(500).json({ error: 'Failed to fetch loans' });
  }
});

// Apply for loan
app.post('/api/loans/apply', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  const { amount, interestRate } = req.body ?? {};
  const parsedAmount = parsePositiveAmount(amount);

  if (parsedAmount === null) {
    res.status(400).json({ error: 'Invalid loan amount' });
    return;
  }

  let parsedRate = 5.0;
  if (interestRate !== undefined && interestRate !== null && interestRate !== '') {
    const rate = parsePositiveAmount(interestRate);
    if (rate === null || rate > 100) {
      res.status(400).json({ error: 'Interest rate must be between 0.01 and 100' });
      return;
    }
    parsedRate = rate;
  }

  try {
    const loan = await prisma.$transaction(async (tx) => {
      const createdLoan = await tx.loan.create({
        data: {
          userId: req.user!.id,
          amount: parsedAmount,
          interestRate: parsedRate,
          status: 'APPROVED',
        },
      });

      const checkingAccount =
        (await tx.account.findFirst({
          where: { userId: req.user!.id, accountType: 'CHECKING' },
        })) ||
        (await tx.account.findFirst({
          where: { userId: req.user!.id },
          orderBy: { createdAt: 'asc' },
        }));

      if (checkingAccount) {
        await tx.account.update({
          where: { id: checkingAccount.id },
          data: { balance: { increment: parsedAmount } },
        });
        await tx.transaction.create({
          data: {
            accountId: checkingAccount.id,
            type: 'DEPOSIT',
            amount: parsedAmount,
            category: 'LOAN_DISBURSEMENT',
            status: 'COMPLETED',
            description: `Instant Loan #${createdLoan.id.slice(0, 8)} Disbursed`,
          },
        });
      }

      return createdLoan;
    });

    res.status(201).json({ message: 'Loan approved and disbursed!', loan: serializeLoan(loan) });
  } catch (error) {
    handleRouteError(res, error, 'Failed to apply for loan');
  }
});

// Repay Loan
app.post('/api/loans/:id/pay', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  const { id } = req.params;
  const { accountId, amount } = req.body ?? {};
  const parsedAmount = parsePositiveAmount(amount);

  if (!isNonEmptyString(accountId) || parsedAmount === null) {
    res.status(400).json({ error: 'Invalid repayment amount or account' });
    return;
  }

  try {
    await prisma.$transaction(async (tx) => {
      const loan = await tx.loan.findFirst({
        where: { id, userId: req.user!.id },
      });

      if (!loan) {
        throw new HttpError(404, 'Loan not found');
      }

      const currentBalance = toNumber(loan.amount);
      if (loan.status === 'PAID' || currentBalance <= 0) {
        throw new HttpError(400, 'Loan is already paid');
      }

      if (parsedAmount > currentBalance) {
        throw new HttpError(400, 'Repayment amount exceeds remaining loan balance');
      }

      const account = await debitAccountTx(
        tx,
        accountId,
        req.user!.id,
        parsedAmount,
        'Account not found or unauthorized'
      );

      const remainingAmount = Math.max(0, Math.round((currentBalance - parsedAmount) * 100) / 100);
      await tx.loan.update({
        where: { id: loan.id },
        data: {
          amount: remainingAmount,
          status: remainingAmount === 0 ? 'PAID' : 'APPROVED',
        },
      });

      await tx.transaction.create({
        data: {
          accountId: account.id,
          type: 'WITHDRAWAL',
          amount: parsedAmount,
          category: 'LOAN_REPAYMENT',
          status: 'COMPLETED',
          description: `Repayment for Loan #${loan.id.slice(0, 8)}`,
        },
      });
    });

    res.status(200).json({ message: 'Loan repayment successful' });
  } catch (error) {
    handleRouteError(res, error, 'Failed to repay loan');
  }
});

// Analytics & Insights Summary
app.get('/api/analytics/summary', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const accounts = await prisma.account.findMany({
      where: { userId: req.user!.id },
      include: { transactions: true },
    });

    let totalBalance = 0;
    let totalInflow = 0;
    let totalOutflow = 0;
    const categoryTotals: Record<string, number> = {};

    accounts.forEach((acc) => {
      totalBalance += toNumber(acc.balance);
      acc.transactions.forEach((tx) => {
        const txAmount = toNumber(tx.amount);
        if (tx.type === 'DEPOSIT' || tx.type === 'TRANSFER_IN') {
          totalInflow += txAmount;
        } else if (tx.type === 'WITHDRAWAL' || tx.type === 'TRANSFER_OUT') {
          totalOutflow += txAmount;
          const cat = tx.category || 'GENERAL';
          categoryTotals[cat] = (categoryTotals[cat] || 0) + txAmount;
        }
      });
    });

    const categoryBreakdown = Object.entries(categoryTotals)
      .map(([category, amount]) => ({
        category,
        amount: Math.round(amount * 100) / 100,
        percentage: totalOutflow > 0 ? Math.round((amount / totalOutflow) * 100) : 0,
      }))
      .sort((a, b) => b.amount - a.amount);

    res.status(200).json({
      totalBalance: Math.round(totalBalance * 100) / 100,
      totalInflow: Math.round(totalInflow * 100) / 100,
      totalOutflow: Math.round(totalOutflow * 100) / 100,
      netSavings: Math.round((totalInflow - totalOutflow) * 100) / 100,
      savingsRate:
        totalInflow > 0 ? Math.max(0, Math.round(((totalInflow - totalOutflow) / totalInflow) * 100)) : 0,
      categoryBreakdown,
    });
  } catch {
    res.status(500).json({ error: 'Failed to calculate analytics' });
  }
});

// --- SMART VAULTS / SAVINGS GOALS ROUTES ---

// Get user vaults
app.get('/api/vaults', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const vaults = await prisma.vault.findMany({
      where: { userId: req.user!.id },
      orderBy: { createdAt: 'desc' },
    });
    res.status(200).json(vaults.map(serializeVault));
  } catch {
    res.status(500).json({ error: 'Failed to fetch vaults' });
  }
});

// Create vault
app.post('/api/vaults', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  const { name, targetAmount, initialDeposit, accountId, category } = req.body ?? {};
  const parsedTarget = parsePositiveAmount(targetAmount);
  const parsedInitial = parseNonNegativeAmount(initialDeposit);

  if (!isNonEmptyString(name) || parsedTarget === null || parsedInitial === null) {
    res.status(400).json({ error: 'Invalid vault name, target amount, or initial deposit' });
    return;
  }

  if (parsedInitial > 0 && !isNonEmptyString(accountId)) {
    res.status(400).json({ error: 'Funding accountId is required when initialDeposit is positive' });
    return;
  }

  const trimmedName = name.trim();
  const vaultCategory = isNonEmptyString(category) ? category.trim() : 'SAVINGS';

  try {
    const vault = await prisma.$transaction(async (tx) => {
      if (parsedInitial > 0 && isNonEmptyString(accountId)) {
        const account = await debitAccountTx(
          tx,
          accountId,
          req.user!.id,
          parsedInitial,
          'Funding account not found or unauthorized'
        );

        await tx.transaction.create({
          data: {
            accountId: account.id,
            type: 'WITHDRAWAL',
            amount: parsedInitial,
            category: 'SAVINGS',
            status: 'COMPLETED',
            description: `Initial funding for vault: ${trimmedName}`,
          },
        });
      }

      return tx.vault.create({
        data: {
          userId: req.user!.id,
          name: trimmedName,
          targetAmount: parsedTarget,
          currentAmount: parsedInitial,
          category: vaultCategory,
        },
      });
    });

    res.status(201).json(serializeVault(vault));
  } catch (error) {
    handleRouteError(res, error, 'Failed to create vault');
  }
});

// Deposit into vault
app.post('/api/vaults/:id/deposit', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  const { id } = req.params;
  const { accountId, amount } = req.body ?? {};
  const parsedAmount = parsePositiveAmount(amount);

  if (!isNonEmptyString(accountId) || parsedAmount === null) {
    res.status(400).json({ error: 'Invalid deposit amount or account' });
    return;
  }

  try {
    const updatedVault = await prisma.$transaction(async (tx) => {
      const vault = await tx.vault.findFirst({
        where: { id, userId: req.user!.id },
      });
      if (!vault) {
        throw new HttpError(404, 'Vault not found');
      }

      const account = await debitAccountTx(tx, accountId, req.user!.id, parsedAmount);

      await tx.transaction.create({
        data: {
          accountId: account.id,
          type: 'WITHDRAWAL',
          amount: parsedAmount,
          category: 'SAVINGS',
          status: 'COMPLETED',
          description: `Deposit to Vault: ${vault.name}`,
        },
      });

      return tx.vault.update({
        where: { id: vault.id },
        data: { currentAmount: { increment: parsedAmount } },
      });
    });

    res.status(200).json({
      message: 'Funds deposited to vault successfully',
      vault: serializeVault(updatedVault),
    });
  } catch (error) {
    handleRouteError(res, error, 'Failed to deposit into vault');
  }
});

// Withdraw from vault
app.post('/api/vaults/:id/withdraw', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  const { id } = req.params;
  const { accountId, amount } = req.body ?? {};
  const parsedAmount = parsePositiveAmount(amount);

  if (!isNonEmptyString(accountId) || parsedAmount === null) {
    res.status(400).json({ error: 'Invalid withdrawal amount or destination account' });
    return;
  }

  try {
    const updatedVault = await prisma.$transaction(async (tx) => {
      const account = await tx.account.findFirst({
        where: { id: accountId, userId: req.user!.id },
      });
      if (!account) {
        throw new HttpError(404, 'Destination account not found');
      }

      const debited = await tx.vault.updateMany({
        where: {
          id,
          userId: req.user!.id,
          currentAmount: { gte: parsedAmount },
        },
        data: { currentAmount: { decrement: parsedAmount } },
      });

      if (debited.count === 0) {
        const existing = await tx.vault.findFirst({
          where: { id, userId: req.user!.id },
          select: { id: true },
        });
        if (!existing) {
          throw new HttpError(404, 'Vault not found');
        }
        throw new HttpError(400, 'Insufficient balance in vault');
      }

      const vault = await tx.vault.findUniqueOrThrow({ where: { id } });

      await tx.account.update({
        where: { id: account.id },
        data: { balance: { increment: parsedAmount } },
      });

      await tx.transaction.create({
        data: {
          accountId: account.id,
          type: 'DEPOSIT',
          amount: parsedAmount,
          category: 'SAVINGS',
          status: 'COMPLETED',
          description: `Withdrawal from Vault: ${vault.name}`,
        },
      });

      return vault;
    });

    res.status(200).json({
      message: 'Funds withdrawn from vault successfully',
      vault: serializeVault(updatedVault),
    });
  } catch (error) {
    handleRouteError(res, error, 'Failed to withdraw from vault');
  }
});

// Delete/Close vault (refunds remaining balance atomically)
app.delete('/api/vaults/:id', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  const { id } = req.params;
  try {
    const refundedAmount = await prisma.$transaction(async (tx) => {
      const vault = await tx.vault.findFirst({
        where: { id, userId: req.user!.id },
      });
      if (!vault) {
        throw new HttpError(404, 'Vault not found');
      }

      const deleted = await tx.vault.deleteMany({
        where: { id: vault.id, userId: req.user!.id },
      });
      if (deleted.count === 0) {
        throw new HttpError(404, 'Vault not found');
      }

      const balance = toNumber(vault.currentAmount);
      if (balance > 0) {
        const primaryAccount =
          (await tx.account.findFirst({
            where: { userId: req.user!.id, accountType: 'CHECKING' },
          })) ||
          (await tx.account.findFirst({
            where: { userId: req.user!.id },
          }));

        if (primaryAccount) {
          await tx.account.update({
            where: { id: primaryAccount.id },
            data: { balance: { increment: balance } },
          });
          await tx.transaction.create({
            data: {
              accountId: primaryAccount.id,
              type: 'DEPOSIT',
              amount: balance,
              category: 'SAVINGS',
              status: 'COMPLETED',
              description: `Refund upon closing Vault: ${vault.name}`,
            },
          });
          return balance;
        }
      }
      return 0;
    });

    if (refundedAmount > 0) {
      res.status(200).json({
        message: `Vault closed and $${refundedAmount.toFixed(2)} refunded to your checking account.`,
      });
      return;
    }

    res.status(200).json({ message: 'Vault closed successfully' });
  } catch (error) {
    handleRouteError(res, error, 'Failed to close vault');
  }
});

// --- VIRTUAL & PHYSICAL CARDS ROUTES ---

// Get user cards
app.get('/api/cards', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const cards = await prisma.$transaction(async (tx) => {
      let existingCards = await tx.card.findMany({
        where: { userId: req.user!.id },
        orderBy: { createdAt: 'asc' },
      });

      if (existingCards.length === 0) {
        // Serialize initial card provisioning per user to prevent duplicate default cards
        await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${req.user!.id} FOR UPDATE`;
        existingCards = await tx.card.findMany({
          where: { userId: req.user!.id },
          orderBy: { createdAt: 'asc' },
        });

        if (existingCards.length === 0) {
          const user = await tx.user.findUnique({ where: { id: req.user!.id } });
          const { cardNumber, expiryDate } = generateMaskedCardDetails('VISA');
          const defaultCard = await tx.card.create({
            data: {
              userId: req.user!.id,
              cardNumber,
              cardHolder: (user?.name || 'Nova Member').toUpperCase(),
              expiryDate,
              brand: 'VISA',
              label: 'Nova Infinite Platinum',
              isFrozen: false,
              dailyLimit: 2500.0,
              allowOnline: true,
              allowInternational: false,
            },
          });
          existingCards = [defaultCard];
        }
      }

      return existingCards;
    });

    res.status(200).json(cards.map(serializeCard));
  } catch {
    res.status(500).json({ error: 'Failed to fetch cards' });
  }
});

// Issue new card
app.post('/api/cards/create', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  const { label, brand, dailyLimit, cardType } = req.body ?? {};
  const selectedBrand = brand === 'MASTERCARD' ? 'MASTERCARD' : 'VISA';

  if (
    cardType !== undefined &&
    (typeof cardType !== 'string' || !VALID_CARD_TYPES.includes(cardType as (typeof VALID_CARD_TYPES)[number]))
  ) {
    res.status(400).json({ error: 'Invalid card type' });
    return;
  }

  let parsedLimit = 2500.0;
  if (dailyLimit !== undefined && dailyLimit !== null && dailyLimit !== '') {
    const limit = parsePositiveAmount(dailyLimit);
    if (limit === null) {
      res.status(400).json({ error: 'Daily limit must be a positive number' });
      return;
    }
    parsedLimit = limit;
  }

  try {
    const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
    const { cardNumber, expiryDate } = generateMaskedCardDetails(selectedBrand);

    const newCard = await prisma.card.create({
      data: {
        userId: req.user!.id,
        cardNumber,
        cardHolder: (user?.name || 'Nova Member').toUpperCase(),
        expiryDate,
        brand: selectedBrand,
        cardType: typeof cardType === 'string' ? cardType : 'VIRTUAL',
        label: isNonEmptyString(label)
          ? label.trim()
          : selectedBrand === 'VISA'
            ? 'Nova Virtual Visa'
            : 'Nova Virtual Mastercard',
        isFrozen: false,
        dailyLimit: parsedLimit,
        allowOnline: true,
        allowInternational: false,
      },
    });

    res.status(201).json(serializeCard(newCard));
  } catch (error) {
    handleRouteError(res, error, 'Failed to issue card');
  }
});

// Toggle freeze card
app.patch('/api/cards/:id/freeze', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  const { id } = req.params;
  try {
    const card = await prisma.card.findFirst({
      where: { id, userId: req.user!.id },
    });
    if (!card) {
      res.status(404).json({ error: 'Card not found' });
      return;
    }

    const updated = await prisma.card.update({
      where: { id: card.id },
      data: { isFrozen: !card.isFrozen },
    });

    res.status(200).json({
      message: `Card ${updated.isFrozen ? 'frozen' : 'unfrozen'} successfully`,
      card: serializeCard(updated),
    });
  } catch {
    res.status(500).json({ error: 'Failed to toggle card freeze' });
  }
});

// Update card settings (daily limit, online, international)
app.patch('/api/cards/:id/settings', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  const { id } = req.params;
  const { dailyLimit, allowOnline, allowInternational } = req.body ?? {};

  const updateData: Prisma.CardUpdateInput = {};
  if (dailyLimit !== undefined) {
    const parsedLimit = parsePositiveAmount(dailyLimit);
    if (parsedLimit === null) {
      res.status(400).json({ error: 'Daily limit must be a positive number' });
      return;
    }
    updateData.dailyLimit = parsedLimit;
  }
  if (allowOnline !== undefined) {
    if (typeof allowOnline !== 'boolean') {
      res.status(400).json({ error: 'allowOnline must be a boolean' });
      return;
    }
    updateData.allowOnline = allowOnline;
  }
  if (allowInternational !== undefined) {
    if (typeof allowInternational !== 'boolean') {
      res.status(400).json({ error: 'allowInternational must be a boolean' });
      return;
    }
    updateData.allowInternational = allowInternational;
  }

  if (Object.keys(updateData).length === 0) {
    res.status(400).json({ error: 'No valid card settings provided' });
    return;
  }

  try {
    const card = await prisma.card.findFirst({
      where: { id, userId: req.user!.id },
    });
    if (!card) {
      res.status(404).json({ error: 'Card not found' });
      return;
    }

    const updated = await prisma.card.update({
      where: { id: card.id },
      data: updateData,
    });

    res.status(200).json({ message: 'Card settings updated', card: serializeCard(updated) });
  } catch {
    res.status(500).json({ error: 'Failed to update card settings' });
  }
});

// Terminate card
app.delete('/api/cards/:id', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  const { id } = req.params;
  try {
    const deleted = await prisma.card.deleteMany({
      where: { id, userId: req.user!.id },
    });
    if (deleted.count === 0) {
      res.status(404).json({ error: 'Card not found' });
      return;
    }

    res.status(200).json({ message: 'Card terminated successfully' });
  } catch {
    res.status(500).json({ error: 'Failed to terminate card' });
  }
});

// --- RECIPIENT SEARCH ROUTE ---
app.get('/api/users/search', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  const query = typeof req.query.q === 'string' ? req.query.q : '';
  if (query.trim().length < 2) {
    res.status(200).json([]);
    return;
  }
  try {
    const accounts = await prisma.account.findMany({
      where: {
        AND: [
          { userId: { not: req.user!.id } },
          {
            OR: [
              { accountNumber: { contains: query.trim(), mode: 'insensitive' } },
              { user: { name: { contains: query.trim(), mode: 'insensitive' } } },
              { user: { email: { contains: query.trim(), mode: 'insensitive' } } },
            ],
          },
        ],
      },
      include: {
        user: {
          select: { name: true, email: true },
        },
      },
      take: 5,
    });

    const results = accounts.map((a) => ({
      accountNumber: a.accountNumber,
      accountType: a.accountType,
      recipientName: a.user.name,
      email: a.user.email,
    }));

    res.status(200).json(results);
  } catch {
    res.status(500).json({ error: 'Search failed' });
  }
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Backend server running on port ${PORT}`);
  });
}

export default app;
