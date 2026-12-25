// Load apps/api/.env for e2e tests (DATABASE_URL) without overriding vars already set.
const fs = require('fs');
const path = require('path');
const file = path.join(__dirname, '..', '.env');
if (fs.existsSync(file)) {
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}
// schema.prisma reads DIRECT_URL (P9); locally it is the same database as DATABASE_URL.
if (process.env.DIRECT_URL === undefined && process.env.DATABASE_URL !== undefined) process.env.DIRECT_URL = process.env.DATABASE_URL;
