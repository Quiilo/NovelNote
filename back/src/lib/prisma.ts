import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../generated/prisma/client.js";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL must be set before starting the API.");
}

const url = new URL(connectionString);
url.searchParams.delete("sslmode");

const adapter = new PrismaPg({ connectionString: url.toString(), ssl: { rejectUnauthorized: false } });

export const prisma = new PrismaClient({ adapter });
