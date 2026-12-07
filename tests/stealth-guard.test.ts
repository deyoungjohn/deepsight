import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";

/**
 * Temporary pre-submission stealth guard (remove on 2026-12-14 before publishing
 * the final judge-facing README.md). Fails CI if sensitive hackathon or strategy
 * keywords slip into public README.md while building in public.
 */
const FORBIDDEN_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: "coingecko", regex: /\bcoin\s*gecko\b/i },
  { label: "geckoterminal", regex: /\bgecko\s*terminal\b/i },
  { label: "longtail", regex: /\blong\s*-?\s*tail\b/i },
  { label: "superteam", regex: /\bsuperteam\b/i },
  { label: "hackathon", regex: /\bhackathon\b/i },
  { label: "bubblemaps", regex: /\bbubble\s*maps?\b/i },
  { label: "ghost-bubble / ghost cabal", regex: /\bghost[\s-]*(bubble|cabal)\b/i },
  { label: "shadow cabal", regex: /\bshadow[\s-]*cabal\b/i },
  { label: "wash ring", regex: /\bwash[\s-]*ring\b/i },
  { label: "lp choreography", regex: /\blp[\s-]*choreography\b/i },
  { label: "pumpswap", regex: /\bpumpswap\b/i },
  { label: "meteora", regex: /\bmeteora\b/i },
  { label: "golden specimen", regex: /\bgolden[\s-]*specimen/i },
  { label: "blueprint", regex: /\bblueprint\b/i },
];

describe("Stealth README Guard", () => {
  it("README.md contains zero forbidden pre-submission keywords", () => {
    const readmePath = path.resolve(process.cwd(), "README.md");
    const content = fs.readFileSync(readmePath, "utf8");
    const hits: string[] = [];

    for (const rule of FORBIDDEN_PATTERNS) {
      if (rule.regex.test(content)) {
        hits.push(rule.label);
      }
    }

    assert.deepEqual(
      hits,
      [],
      `Forbidden stealth keywords found in README.md: ${hits.join(", ")}`
    );
  });
});
