import { randomBytes } from 'node:crypto';
import { testDatabaseUrl } from './database-url';

// Runs before each test file imports Prisma, so api/.env cannot supply these
process.env.DATABASE_URL = testDatabaseUrl();
process.env.JWT_SECRET = randomBytes(32).toString('hex');
