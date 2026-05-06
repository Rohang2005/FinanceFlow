import dotenv from "dotenv";

dotenv.config();

function mustGet(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required env var: ${name}`);
  return value;
}

function validateJwtSecret(secret: string): string {
  const weak = ["replace_me_with_a_long_random_secret", "secret", "changeme", "password"];
  if (weak.includes(secret) || secret.length < 32) {
    console.warn(
      "[SECURITY] JWT_SECRET is weak or default. Generate a strong one: node -e \"console.log(require('crypto').randomBytes(64).toString('hex'))\"",
    );
  }
  return secret;
}

export const env = {
  port: Number(process.env.PORT ?? "3001"),
  nodeEnv: process.env.NODE_ENV ?? "development",
  databasePath: process.env.DATABASE_PATH ?? "./data/db.json",
  jwtSecret: validateJwtSecret(mustGet("JWT_SECRET")),
  frontendOrigin: process.env.FRONTEND_ORIGIN ?? "http://localhost:5173",
  mongodbUri: process.env.MONGODB_URI ?? "mongodb://localhost:27017/fds",
  geminiApiKey: process.env.GEMINI_API_KEY ?? "",

  bankProvider: (process.env.BANK_PROVIDER ?? "mock") as "setu_aa" | "plaid" | "mock",
  setuClientId: process.env.SETU_CLIENT_ID ?? "",
  setuClientSecret: process.env.SETU_CLIENT_SECRET ?? "",
  setuBaseUrl: process.env.SETU_BASE_URL ?? "https://aa-sandbox.setu.co",
  webhookSecret: process.env.WEBHOOK_SECRET ?? "",

  maxAccountsPerUser: Number(process.env.MAX_ACCOUNTS_PER_USER ?? "10"),
  syncCooldownMs: Number(process.env.SYNC_COOLDOWN_MS ?? "60000"),
};

