import test, { describe } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

describe("Submission README & Attribution Guard", () => {
  test("README.md includes required hackathon sections, 6 screenshots, and zero leaked keys", () => {
    const readmePath = path.resolve(process.cwd(), "README.md");
    const content = fs.readFileSync(readmePath, "utf8");
    const lower = content.toLowerCase();

    assert.ok(lower.includes("how coingecko api is used"), "Missing CoinGecko API usage section");
    assert.ok(lower.includes("how solana is used"), "Missing Solana usage section");
    assert.ok(lower.includes(".env.example"), "Missing .env.example setup instructions");
    assert.ok(lower.includes("coingecko.com/en/api"), "Missing CoinGecko attribution link");

    // Ensure no prohibited endorsement claims
    assert.ok(!lower.includes("endorsed by coingecko"), "README must not imply CoinGecko endorsement");
    assert.ok(!lower.includes("official data partner"), "README must not imply official partnership");

    // Ensure no leaked real CoinGecko keys
    assert.ok(!/CG-[A-Za-z0-9]{15,}/.test(content), "README must not contain real API keys");

    // Ensure all 6 screenshots referenced in README exist on disk
    const imgMatches = [...content.matchAll(/!\[[^\]]*\]\((docs\/screenshots\/[^)]+)\)/g)];
    assert.equal(imgMatches.length, 6, "README should embed all 6 screenshots");
    for (const m of imgMatches) {
      const imgPath = path.resolve(process.cwd(), m[1]);
      assert.ok(fs.existsSync(imgPath), `Missing screenshot file: ${m[1]}`);
    }
  });
});
