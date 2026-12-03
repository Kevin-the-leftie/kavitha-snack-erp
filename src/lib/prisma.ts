import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

function buildDatabaseUrl(): string | undefined {
  const raw = process.env.DATABASE_URL;
  if (!raw) return undefined;
  const separator = raw.includes("?") ? "&" : "?";
  const params: string[] = [];
  if (raw.includes("-pooler") && !raw.includes("pgbouncer=")) params.push("pgbouncer=true");
  if (!raw.includes("connection_limit=")) params.push("connection_limit=5");
  if (!raw.includes("connect_timeout=")) params.push("connect_timeout=30");
  if (!raw.includes("pool_timeout=")) params.push("pool_timeout=30");
  return params.length > 0 ? `${raw}${separator}${params.join("&")}` : raw;
}

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    datasources: {
      db: {
        url: buildDatabaseUrl(),
      },
    },
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
    transactionOptions: {
      maxWait: 15000,
      timeout: 30000,
    },
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
