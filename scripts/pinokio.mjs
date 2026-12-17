import { spawn } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";
import net from "node:net";

const root = fileURLToPath(new URL("../", import.meta.url));
const mode = process.argv[2];
const port = 3210;
const url = "http://127.0.0.1:" + port;
const npm = process.platform === "win32" ? "npm.cmd" : "npm";
const required = [
  "DATABASE_URL", "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY",
  "PII_VAULT_MASTER_KEY"
];
const placeholder = /^(?:your[_-]|replace[_-]|change[_-]?me|example|<|\[)/i;

function fail(message) { throw new Error(message); }

function prepareEnv() {
  const path = new URL("../.env", import.meta.url);
  if (!existsSync(path)) {
    writeFileSync(path, "# Private Cendaro configuration. Never commit this file.\n" +
      required.map(key => key + "=").join("\n") + "\n", { mode: 0o600, flag: "wx" });
    console.log("Created root .env template; configure the required values locally.");
  }
  return path;
}

function runtimeEnv() {
  const path = prepareEnv();
  const env = { ...parseEnv(readFileSync(path, "utf8")), ...process.env };
  // Empty optional values in .env.example must not be passed to strict schemas.
  for (const key of Object.keys(env)) if (env[key] === "") delete env[key];
  const missing = required.filter(key => !env[key]?.trim() || placeholder.test(env[key].trim()));
  if (missing.length) fail("Configure root .env (or Pinokio ENVIRONMENT): " + missing.join(", "));
  try {
    const db = new URL(env.DATABASE_URL);
    if (!["postgresql:", "postgres:"].includes(db.protocol) || !db.hostname ||
        /your|example|project.ref/i.test(db.hostname)) throw new Error();
  } catch { fail("DATABASE_URL must identify the configured PostgreSQL database."); }
  try {
    const supabase = new URL(env.NEXT_PUBLIC_SUPABASE_URL);
    if (!["https:", "http:"].includes(supabase.protocol) ||
        (supabase.protocol === "http:" && !["localhost","127.0.0.1"].includes(supabase.hostname)) ||
        /your|example|project.ref/i.test(supabase.hostname) || supabase.username || supabase.password) throw new Error();
  } catch { fail("NEXT_PUBLIC_SUPABASE_URL must be a real HTTPS project URL (HTTP only on loopback)."); }
  if (env.PII_VAULT_MASTER_KEY.length < 32) fail("PII_VAULT_MASTER_KEY must be at least 32 characters. Reuse the existing key for an existing database.");
  delete env.CI; // Do not bypass the application's environment validation.
  delete env.SENTRY_AUTH_TOKEN; // A private server build must not upload source maps.
  return { ...env, NODE_ENV: "production", VERCEL_ENV: "preview", HUSKY: "0", PORT: String(port) };
}

function run(command, args, env = process.env) {
  const child = spawn(command, args, {
    cwd: root, env, stdio: "inherit",
    shell: process.platform === "win32" && command.endsWith(".cmd")
  });
  const result = new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("exit", (code, signal) => code === 0 ? resolve() : reject(new Error("Command stopped: " + (signal || code))));
  });
  const stop = () => child.kill("SIGTERM");
  process.once("SIGTERM", stop);
  process.once("SIGINT", stop);
  return { child, result: result.finally(() => {
    process.removeListener("SIGTERM", stop);
    process.removeListener("SIGINT", stop);
  }) };
}

function pnpm(args, env) {
  // npm exec installs the exact pnpm version in its own cache, not globally.
  // Its PATH also makes the pinned pnpm available to nested workspace scripts.
  return run(npm, ["exec", "--yes", "--package=pnpm@10.30.3", "--", "pnpm", ...args], env);
}

async function install() {
  prepareEnv();
  await pnpm(["install", "--frozen-lockfile", "--prod=false"], { ...process.env, HUSKY: "0" }).result;
}

async function assertPortAvailable() {
  const server = net.createServer();
  await new Promise((resolve, reject) => {
    server.once("error", () => reject(new Error("Port " + port + " is unavailable. Stop the other instance before starting Cendaro.")));
    server.listen(port, "127.0.0.1", () => server.close(resolve));
  });
}

async function serve(env) {
  await assertPortAvailable();
  const { child, result } = pnpm(["--filter", "@cendaro/erp", "exec", "next", "start", "--hostname", "127.0.0.1", "--port", String(port)], env);
  const ready = async () => {
    for (let i=0; i<60; ++i) {
      try {
        const response = await fetch(url + "/login", { redirect: "manual", signal: AbortSignal.timeout(2000) });
        if (response.status >= 200 && response.status < 400) {
          console.log("CENDARO_READY " + url);
          return;
        }
      } catch {}
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
    child.kill("SIGTERM");
    fail("Cendaro did not return a successful login response.");
  };
  await Promise.race([ready(), result.then(() => fail("Server stopped before readiness."))]);
  await result;
}

async function main() {
  const [major, minor] = process.versions.node.split(".").map(Number);
  if (major < 22 || (major === 22 && minor < 13)) fail("Node 22.13+ is required; Node 24 LTS recommended.");
  if (mode === "install") return install();
  if (mode === "check") { runtimeEnv(); console.log("Configuration preflight passed (connectivity not tested)."); return; }
  if (mode === "update") {
    await run("git", ["pull", "--ff-only"]).result;
    return install();
  }
  if (mode !== "start") fail("Use install, check, update or start.");
  const env = runtimeEnv();
  await assertPortAvailable();
  await install();
  // Build the four internal libraries before Next. Avoid the Vercel-only
  // post-build SEO notifier; keep the application's CSP and validation intact.
  await pnpm(["exec","turbo","run","build","--filter=@cendaro/auth","--filter=@cendaro/db","--filter=@cendaro/api","--filter=@cendaro/validators","--cache=local:rw"], env).result;
  await pnpm(["--filter","@cendaro/erp","exec","next","build"], env).result;
  await serve(env);
}

main().catch(error => { console.error("[Cendaro] " + error.message); process.exitCode = 1; });
