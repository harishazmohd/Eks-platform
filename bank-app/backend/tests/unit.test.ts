import test from 'node:test';
import assert from 'node:assert/strict';
import { getJwtSecret } from '../authMiddleware';
import {
  generateAccountNumber,
  generateMaskedCardDetails,
  isNonEmptyString,
  isValidEmail,
  parseNonNegativeAmount,
  parsePositiveAmount,
  serializeAccount,
  serializeCard,
} from '../lib';

test('getJwtSecret fails fast when JWT_SECRET is missing or empty', () => {
  const previous = process.env.JWT_SECRET;
  try {
    delete process.env.JWT_SECRET;
    assert.throws(() => getJwtSecret(), /JWT_SECRET/);

    process.env.JWT_SECRET = '   ';
    assert.throws(() => getJwtSecret(), /JWT_SECRET/);

    process.env.JWT_SECRET = 'unit-test-secret';
    assert.equal(getJwtSecret(), 'unit-test-secret');
  } finally {
    if (previous === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = previous;
    }
  }
});

test('parsePositiveAmount validates and rounds monetary inputs', () => {
  assert.equal(parsePositiveAmount(100), 100);
  assert.equal(parsePositiveAmount('42.556'), 42.56);
  assert.equal(parsePositiveAmount(0), null);
  assert.equal(parsePositiveAmount(-10), null);
  assert.equal(parsePositiveAmount('abc'), null);
  assert.equal(parsePositiveAmount(Infinity), null);
  assert.equal(parsePositiveAmount(undefined), null);
});

test('parseNonNegativeAmount allows zero and rejects negatives', () => {
  assert.equal(parseNonNegativeAmount(undefined), 0);
  assert.equal(parseNonNegativeAmount(''), 0);
  assert.equal(parseNonNegativeAmount(0), 0);
  assert.equal(parseNonNegativeAmount('25.5'), 25.5);
  assert.equal(parseNonNegativeAmount(-1), null);
  assert.equal(parseNonNegativeAmount('bad'), null);
});

test('email and non-empty string validators work as expected', () => {
  assert.equal(isValidEmail('user@example.com'), true);
  assert.equal(isValidEmail('not-an-email'), false);
  assert.equal(isNonEmptyString(' hello '), true);
  assert.equal(isNonEmptyString('   '), false);
});

test('card and account generators produce masked PAN without CVV', () => {
  const acc = generateAccountNumber('CHK');
  assert.match(acc, /^CHK-\d{6}$/);

  const card = generateMaskedCardDetails('VISA');
  assert.match(card.cardNumber, /^4829••••••••\d{4}$/);
  assert.match(card.expiryDate, /^\d{2}\/\d{2}$/);
  assert.equal('cvv' in card, false);

  const serializedAcc = serializeAccount({ id: '1', balance: 123.45 });
  assert.equal(serializedAcc.balance, 123.45);

  const serializedCard = serializeCard({ id: '1', dailyLimit: 2500 });
  assert.equal(serializedCard.dailyLimit, 2500);
});
