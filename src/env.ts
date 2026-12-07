import fs from "node:fs";
import path from "node:path";

/**
 * Lightweight zero-dependency .env loader so scripts work seamlessly
 * with either shell env vars or a local gitignored .env file.
 */
export function loadLocalEnv(cwd = process.cwd()): void {
  const envPath = path.join(cwd, ".env");
  if (!fs.existsSync(envPath)) return;

  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx <= 0) continue;
    const key = line.slice(0, eqIdx).trim();
    let value = line.slice(eqIdx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (key && process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

export function requireCoinGeckoApiKey(): string {
  loadLocalEnv();
  const key = process.env.COINGECKO_PRO_API_KEY?.trim();
  if (!key || key === "your_analyst_api_key_here") {
    throw new Error(
      "Missing COINGECKO_PRO_API_KEY. Set it in your environment or in a local gitignored .env file."
    );
  }
  return key;
}
