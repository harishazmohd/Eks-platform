const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

let dbUrl = process.env.DATABASE_URL;
if (!dbUrl && process.env.DB_HOST && process.env.DB_USER && process.env.DB_PASSWORD && process.env.DB_NAME) {
  let port = process.env.DB_PORT || '5432';
  if (port.startsWith('tcp://')) {
    port = '5432';
  }
  const encodedUser = encodeURIComponent(process.env.DB_USER);
  const encodedPassword = encodeURIComponent(process.env.DB_PASSWORD);
  dbUrl = `postgresql://${encodedUser}:${encodedPassword}@${process.env.DB_HOST}:${port}/${process.env.DB_NAME}?sslmode=verify-full&sslrootcert=./global-bundle.pem`;
}

if (dbUrl) {
  process.env.DATABASE_URL = dbUrl;
  const migrationsDir = path.join(__dirname, 'prisma', 'migrations');
  const hasMigrations =
    fs.existsSync(migrationsDir) &&
    fs.readdirSync(migrationsDir).some((entry) => !entry.startsWith('.'));

  const cmd = hasMigrations ? 'npx prisma migrate deploy' : 'npx prisma db push';
  console.log(`Running database schema sync (${cmd})...`);
  try {
    execSync(cmd, { stdio: 'inherit' });
  } catch {
    console.error('Migration failed');
    process.exit(1);
  }
} else {
  console.log('No DB configuration provided. Skipping migrations.');
}
