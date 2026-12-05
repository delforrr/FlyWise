import { jest } from '@jest/globals';

Object.assign(globalThis, { jest });

// Las e2e escriben y confirman datos: nunca corren contra la base de desarrollo.
const descartable = process.env.FLYWISE_TEST_DATABASE_URL;
if (!descartable)
  throw new Error(
    'FLYWISE_TEST_DATABASE_URL debe apuntar a una base descartable instalada con `npm run db:instalar -- <url>`.',
  );
process.env.DATABASE_URL = descartable;
