"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.HttpError = void 0;
exports.isNonEmptyString = isNonEmptyString;
exports.isValidEmail = isValidEmail;
exports.parsePositiveAmount = parsePositiveAmount;
exports.parseNonNegativeAmount = parseNonNegativeAmount;
exports.toNumber = toNumber;
exports.generateAccountNumber = generateAccountNumber;
exports.generateMaskedCardDetails = generateMaskedCardDetails;
exports.serializeAccount = serializeAccount;
exports.serializeTransaction = serializeTransaction;
exports.serializeLoan = serializeLoan;
exports.serializeVault = serializeVault;
exports.serializeCard = serializeCard;
const crypto_1 = __importDefault(require("crypto"));
/**
 * HTTP-aware error thrown inside Prisma transactions so routes can return
 * deterministic 4xx status codes on atomic validation failures.
 */
class HttpError extends Error {
    statusCode;
    constructor(statusCode, message) {
        super(message);
        this.statusCode = statusCode;
        this.name = 'HttpError';
    }
}
exports.HttpError = HttpError;
function isNonEmptyString(value) {
    return typeof value === 'string' && value.trim().length > 0;
}
function isValidEmail(value) {
    return typeof value === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}
function parsePositiveAmount(raw) {
    if (raw === null || raw === undefined || raw === '')
        return null;
    const num = typeof raw === 'number' ? raw : Number(raw);
    if (!Number.isFinite(num) || num <= 0)
        return null;
    const rounded = Math.round(num * 100) / 100;
    return rounded > 0 ? rounded : null;
}
function parseNonNegativeAmount(raw) {
    if (raw === null || raw === undefined || raw === '')
        return 0;
    const num = typeof raw === 'number' ? raw : Number(raw);
    if (!Number.isFinite(num) || num < 0)
        return null;
    return Math.round(num * 100) / 100;
}
function toNumber(value) {
    if (value === null || value === undefined)
        return 0;
    return Number(value);
}
function generateAccountNumber(prefix) {
    const digits = crypto_1.default.randomInt(100000, 1000000);
    return `${prefix}-${digits}`;
}
function generateMaskedCardDetails(brand) {
    const prefix = brand === 'MASTERCARD' ? '5425' : '4829';
    const last4 = crypto_1.default.randomInt(1000, 10000).toString();
    const now = new Date();
    const expMonth = String(now.getMonth() + 1).padStart(2, '0');
    const expYear = String((now.getFullYear() + 3) % 100).padStart(2, '0');
    return {
        cardNumber: `${prefix}••••••••${last4}`,
        expiryDate: `${expMonth}/${expYear}`,
    };
}
function serializeAccount(account) {
    return { ...account, balance: toNumber(account.balance) };
}
function serializeTransaction(tx) {
    return {
        ...tx,
        amount: toNumber(tx.amount),
        ...(tx.account ? { account: serializeAccount(tx.account) } : {}),
    };
}
function serializeLoan(loan) {
    return {
        ...loan,
        amount: toNumber(loan.amount),
        interestRate: toNumber(loan.interestRate),
    };
}
function serializeVault(vault) {
    return {
        ...vault,
        targetAmount: toNumber(vault.targetAmount),
        currentAmount: toNumber(vault.currentAmount),
    };
}
function serializeCard(card) {
    return {
        ...card,
        dailyLimit: toNumber(card.dailyLimit),
    };
}
