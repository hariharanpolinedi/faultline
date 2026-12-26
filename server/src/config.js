import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// The .env file is optional: every setting has a default that works with "npm run dev".
const envFile = fileURLToPath(new URL('../../.env', import.meta.url));
if (existsSync(envFile)) process.loadEnvFile(envFile);

export const config = {
  port: Number(process.env.PORT ?? 4000),
  mongodbUri: process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/faultline',
};
