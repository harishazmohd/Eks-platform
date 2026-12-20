import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const frontendRoot = path.resolve(import.meta.dirname, '..');

test('frontend health endpoints exist', () => {
  const appHealth = fs.readFileSync(path.join(frontendRoot, 'app', 'health', 'route.ts'), 'utf8');
  const apiHealth = fs.readFileSync(path.join(frontendRoot, 'app', 'api', 'health', 'route.ts'), 'utf8');

  assert.match(appHealth, /export function GET/);
  assert.match(apiHealth, /export function GET/);
});

test('cards page handles optional masked CVV safely', () => {
  const cardsPage = fs.readFileSync(path.join(frontendRoot, 'app', 'cards', 'page.tsx'), 'utf8');
  assert.match(cardsPage, /cvv\?:\s*string/);
});
