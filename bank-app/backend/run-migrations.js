const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { Client } = require('pg');

const ADVISORY_LOCK_ID = 72839102;

function buildDatabaseUrl() {
  if (process.env.DATABASE_URL) {
    return process.env.DATABASE_URL;
  }
  if (process.env.DB_HOST && process.env.DB_USER && process.env.DB_PASSWORD && process.env.DB_NAME) {
    let port = process.env.DB_PORT || '5432';
    if (port.startsWith('tcp://')) {
      port = '5432';
    }
    const encodedUser = encodeURIComponent(process.env.DB_USER);
    const encodedPassword = encodeURIComponent(process.env.DB_PASSWORD);
    return `postgresql://${encodedUser}:${encodedPassword}@${process.env.DB_HOST}:${port}/${process.env.DB_NAME}?sslmode=verify-full&sslrootcert=./global-bundle.pem`;
  }
  return null;
}

function buildPgClientConfig(dbUrl) {
  const certPath = path.join(__dirname, 'global-bundle.pem');
  if (dbUrl.includes('sslmode=verify-full') && fs.existsSync(certPath)) {
    const parsed = new URL(dbUrl);
    parsed.searchParams.delete('sslmode');
    parsed.searchParams.delete('sslrootcert');
    return {
      connectionString: parsed.toString(),
      ssl: {
        ca: fs.readFileSync(certPath, 'utf8'),
        rejectUnauthorized: true,
      },
    };
  }
  return { connectionString: dbUrl };
}

async function connectWithRetry(dbUrl, maxAttempts = 5) {
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const client = new Client(buildPgClientConfig(dbUrl));
    try {
      await client.connect();
      return client;
    } catch (err) {
      await client.end().catch(() => {});
      if (attempt === maxAttempts) {
        throw err;
      }
      console.warn(`Database connection attempt ${attempt}/${maxAttempts} failed; retrying in 2s...`);
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
  }
}

async function main() {
  const dbUrl = buildDatabaseUrl();
  if (!dbUrl) {
    console.log('No DB configuration provided. Skipping migrations.');
    return;
  }

  process.env.DATABASE_URL = dbUrl;

  const client = await connectWithRetry(dbUrl);
  try {
    console.log('Acquiring migration advisory lock...');
    await client.query('SELECT pg_advisory_lock($1)', [ADVISORY_LOCK_ID]);

    const migrationsDir = path.join(__dirname, 'prisma', 'migrations');
    const hasMigrations =
      fs.existsSync(migrationsDir) &&
      fs.readdirSync(migrationsDir).some((entry) => !entry.startsWith('.'));

    const prismaCli = require.resolve('prisma/build/index.js');
    const args = hasMigrations ? ['migrate', 'deploy'] : ['db', 'push', '--skip-generate'];

    console.log(`Running Prisma schema sync (node prisma ${args.join(' ')})...`);
    execFileSync(process.execPath, [prismaCli, ...args], {
      cwd: __dirname,
      stdio: 'inherit',
      env: process.env,
    });
  } finally {
    await client.query('SELECT pg_advisory_unlock($1)', [ADVISORY_LOCK_ID]).catch(() => {});
    await client.end().catch(() => {});
  }
}

main().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
