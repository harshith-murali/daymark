#!/usr/bin/env node
// Local setup: creates .env with a fresh AUTH_SECRET from .env.example.
// The Supabase tables already exist, so there is nothing to migrate for a first run.
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

if (!existsSync(".env")) {
  const example = readFileSync(".env.example", "utf8");
  writeFileSync(".env", example.replace('AUTH_SECRET=""', `AUTH_SECRET="${randomBytes(32).toString("base64")}"`), { mode: 0o600 });
  console.log("Created .env with a new AUTH_SECRET.");
}
const env = readFileSync(".env", "utf8");
if (/AUTH_SECRET=""/.test(env)) {
  writeFileSync(".env", env.replace('AUTH_SECRET=""', `AUTH_SECRET="${randomBytes(32).toString("base64")}"`), { mode: 0o600 });
  console.log("Filled in AUTH_SECRET.");
}
if (/<project-ref>|<password>/.test(readFileSync(".env", "utf8"))) {
  console.log("→ Set DATABASE_URL in .env (copy it from your Vercel project's environment variables), then run: npm run dev");
} else {
  console.log("Ready. Start Daymark with: npm run dev  →  http://localhost:3000");
}
