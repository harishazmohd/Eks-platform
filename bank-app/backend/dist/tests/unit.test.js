"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = __importDefault(require("node:test"));
const strict_1 = __importDefault(require("node:assert/strict"));
const authMiddleware_1 = require("../authMiddleware");
const lib_1 = require("../lib");
(0, node_test_1.default)('getJwtSecret fails fast when JWT_SECRET is missing or empty', () => {
    const previous = process.env.JWT_SECRET;
    try {
        delete process.env.JWT_SECRET;
        strict_1.default.throws(() => (0, authMiddleware_1.getJwtSecret)(), /JWT_SECRET/);
        process.env.JWT_SECRET = '   ';
        strict_1.default.throws(() => (0, authMiddleware_1.getJwtSecret)(), /JWT_SECRET/);
        process.env.JWT_SECRET = 'unit-test-secret';
        strict_1.default.equal((0, authMiddleware_1.getJwtSecret)(), 'unit-test-secret');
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
(0, node_test_1.default)('parsePositiveAmount validates and rounds monetary inputs', () => {
    strict_1.default.equal((0, lib_1.parsePositiveAmount)(100), 100);
    strict_1.default.equal((0, lib_1.parsePositiveAmount)('42.556'), 42.56);
    strict_1.default.equal((0, lib_1.parsePositiveAmount)(0), null);
    strict_1.default.equal((0, lib_1.parsePositiveAmount)(-10), null);
    strict_1.default.equal((0, lib_1.parsePositiveAmount)('abc'), null);
    strict_1.default.equal((0, lib_1.parsePositiveAmount)(Infinity), null);
    strict_1.default.equal((0, lib_1.parsePositiveAmount)(undefined), null);
});
(0, node_test_1.default)('parseNonNegativeAmount allows zero and rejects negatives', () => {
    strict_1.default.equal((0, lib_1.parseNonNegativeAmount)(undefined), 0);
    strict_1.default.equal((0, lib_1.parseNonNegativeAmount)(''), 0);
    strict_1.default.equal((0, lib_1.parseNonNegativeAmount)(0), 0);
    strict_1.default.equal((0, lib_1.parseNonNegativeAmount)('25.5'), 25.5);
    strict_1.default.equal((0, lib_1.parseNonNegativeAmount)(-1), null);
    strict_1.default.equal((0, lib_1.parseNonNegativeAmount)('bad'), null);
});
(0, node_test_1.default)('email and non-empty string validators work as expected', () => {
    strict_1.default.equal((0, lib_1.isValidEmail)('user@example.com'), true);
    strict_1.default.equal((0, lib_1.isValidEmail)('not-an-email'), false);
    strict_1.default.equal((0, lib_1.isNonEmptyString)(' hello '), true);
    strict_1.default.equal((0, lib_1.isNonEmptyString)('   '), false);
});
(0, node_test_1.default)('card and account generators produce masked PAN without CVV', () => {
    const acc = (0, lib_1.generateAccountNumber)('CHK');
    strict_1.default.match(acc, /^CHK-\d{6}$/);
    const card = (0, lib_1.generateMaskedCardDetails)('VISA');
    strict_1.default.match(card.cardNumber, /^4829••••••••\d{4}$/);
    strict_1.default.match(card.expiryDate, /^\d{2}\/\d{2}$/);
    strict_1.default.equal('cvv' in card, false);
    const serializedAcc = (0, lib_1.serializeAccount)({ id: '1', balance: 123.45 });
    strict_1.default.equal(serializedAcc.balance, 123.45);
    const serializedCard = (0, lib_1.serializeCard)({ id: '1', dailyLimit: 2500 });
    strict_1.default.equal(serializedCard.dailyLimit, 2500);
});
