import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const frontendRoot = path.resolve(import.meta.dirname, '..');

test('next.config.ts rewrites /api/:path* using BACKEND_URL', () => {
  const nextConfig = fs.readFileSync(path.join(frontendRoot, 'next.config.ts'), 'utf8');
  assert.match(nextConfig, /process\.env\.BACKEND_URL/);
  assert.match(nextConfig, /source:\s*['"]\/api\/:path\*['"]/);
  assert.match(nextConfig, /destination:\s*`\$\{backendUrl\}\/api\/:path\*`/);
});
