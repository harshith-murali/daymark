import "dotenv/config";
import { defineConfig, env } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  // The CLI (migrate/studio) should use a session-mode or direct connection with a role that can
  // run DDL — set DIRECT_URL for that. The app itself only uses DATABASE_URL.
  datasource: {
    url: process.env.DIRECT_URL || env("DATABASE_URL"),
  },
});
