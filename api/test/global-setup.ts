import { execSync } from 'node:child_process';
import { testDatabaseUrl } from './database-url';

// Brings the test database up to date once, before any test file runs
export default function globalSetup(): void {
  execSync('npx prisma migrate deploy', {
    env: { ...process.env, DATABASE_URL: testDatabaseUrl() },
    stdio: 'inherit',
  });
}
