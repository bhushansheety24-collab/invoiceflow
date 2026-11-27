export interface EnvConfig {
  databaseUrl: string;
  apiKey: string;
  corsOrigins: string[];
  port: number;
  isProduction: boolean;
}

export function validateEnv(): EnvConfig {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  const apiKey = process.env.API_KEY?.trim();

  if (!databaseUrl) {
    throw new Error('DATABASE_URL is required. See backend/.env.example.');
  }
  if (!apiKey || apiKey.length < 16) {
    throw new Error(
      'API_KEY is required and must be at least 16 characters. Generate one with: ' +
        "node -e \"console.log(require('crypto').randomBytes(32).toString('hex'))\"",
    );
  }

  const corsOrigins = (process.env.CORS_ORIGIN ?? 'http://localhost:3000')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  const port = Number(process.env.PORT ?? 4000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535.');
  }

  return {
    databaseUrl,
    apiKey,
    corsOrigins,
    port,
    isProduction: process.env.NODE_ENV === 'production',
  };
}
