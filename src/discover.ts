import fs from "node:fs";
import path from "node:path";
import { CoinGeckoClient } from "./coingecko.js";
import { requireCoinGeckoApiKey } from "./env.js";
import { evaluatePhase1Gate, scoreLens1, scoreLens2, scoreLens3 } from "./scoring.js";
import type {
  CandidateEvaluation,
  CexDepthSummary,
  LiquidityEvent,
  PoolCandidate,
  SpecimensReport,
  TokenTrade,
  TopHolder,
  TopTrader,
  WalletBalanceItem,
  WalletTransfer,
} from "./types.js";

interface CliArgs {
  limit: number;
  walletsPerToken: number;
  tradePages: number;
  saveSnapshots: boolean;
}

function parseArgs(argv: string[]): CliArgs {
  let limit = 20;
  let walletsPerToken = 10;
  let tradePages = 2;
  let saveSnapshots = false;

  for (const arg of argv) {
    if (arg.startsWith("--limit=")) {
      limit = Math.max(1, Math.min(60, Number(arg.slice("--limit=".length)) || 20));
    } else if (arg.startsWith("--wallets=")) {
      walletsPerToken = Math.max(3, Math.min(20, Number(arg.slice("--wallets=".length)) || 10));
    } else if (arg.startsWith("--trade-pages=")) {
      tradePages = Math.max(1, Math.min(4, Number(arg.slice("--trade-pages=".length)) || 2));
    } else if (arg === "--save-snapshots") {
      saveSnapshots = true;
    }
  }

  return { limit, walletsPerToken, tradePages, saveSnapshots };
}

function formatMarkdownReport(report: SpecimensReport): string {
  const lines: string[] = [
    "# Deepsight — Phase 1 Validation & Golden Specimen Report",
    "",
    `**Attribution:** ${report.attribution}  `,
    `**Generated At:** ${report.generatedAt}  `,
    `**Candidates Scanned:** ${report.scannedCount}  `,
    `**Wallet Endpoints Healthy:** ${report.walletEndpointHealthy ? "YES" : "NO"}  `,
    `**Gate Verdict:** \`${report.verdict}\``,
    "",
    `> ${report.verdictReason}`,
    "",
    "## Locked Golden Specimens",
    "",
    "| Slot | Token | DEX | Mint | Pool | Key Signal |",
    "| :--- | :--- | :--- | :--- | :--- | :--- |",
  ];

  const rows: Array<[string, CandidateEvaluation | null, (e: CandidateEvaluation) => string]> = [
    [
      "Specimen A (Ghost Cabal)",
      report.specimens.specimenA_ghostCabal,
      (e) =>
        `${e.lens1.ghostWalletsOver25k} ghosts >$25K | ${e.lens1.transferClusterCount} transfer clusters | ${e.lens1.shadowCabalPairCount} shadow pairs`,
    ],
    [
      "Specimen B (Wash Ring)",
      report.specimens.specimenB_washRing,
      (e) =>
        `${e.lens2.anomalousTradeCount} anomalous txs (${e.lens2.anomalousVolumePct}% vol) | ${e.lens2.repeatOffenderWallets.length} repeat wallets`,
    ],
    [
      "Specimen C (LP Choreography)",
      report.specimens.specimenC_lpChoreography,
      (e) =>
        `${e.lens3.eventCount} LP events | ${e.lens3.alignedSpikeCount} aligned spikes | max remove $${e.lens3.maxSingleRemoveUsd}`,
    ],
  ];

  for (const [label, spec, describe] of rows) {
    if (!spec) {
      lines.push(`| ${label} | *NONE* | - | - | - | Did not clear threshold |`);
    } else {
      lines.push(
        `| ${label} | **${spec.candidate.tokenSymbol}** | ${spec.candidate.dexId} | \`${spec.candidate.tokenAddress}\` | \`${spec.candidate.poolAddress}\` | ${describe(spec)} |`
      );
    }
  }

  lines.push("", "## Top Scanned Candidates Summary", "");
  lines.push(
    "| Token | DEX | L1 Ghosts(>$25k) | L1 Clusters/Shadow | L2 Anom Txs (%) | L3 LP Events (Aligned) | Score |"
  );
  lines.push("| :--- | :--- | ---: | ---: | ---: | ---: | ---: |");

  const sorted = [...report.allCandidates].sort((a, b) => b.compositeScore - a.compositeScore);
  for (const e of sorted) {
    lines.push(
      `| ${e.candidate.tokenSymbol} | ${e.candidate.dexId} | ${e.lens1.ghostWalletsOver25k} | ${e.lens1.transferClusterCount}/${e.lens1.shadowCabalPairCount} | ${e.lens2.anomalousTradeCount} (${e.lens2.anomalousVolumePct}%) | ${e.lens3.eventCount} (${e.lens3.alignedSpikeCount}) | ${e.compositeScore} |`
    );
  }

  lines.push("", "---", "*Data by CoinGecko API*");
  return lines.join("\n") + "\n";
}

async function probeCandidate(
  client: CoinGeckoClient,
  candidate: PoolCandidate,
  args: CliArgs
): Promise<{ evaluation: CandidateEvaluation; rawBundle: Record<string, unknown> }> {
  const errors: string[] = [];
  let coingeckoCoinId: string | null = null;
  let holders: TopHolder[] = [];
  let traders: TopTrader[] = [];
  let trades: TokenTrade[] = [];
  let events: LiquidityEvent[] = [];
  let cexDepth: CexDepthSummary | null = null;

  const rawBundle: Record<string, unknown> = {
    attribution: "Data by CoinGecko API",
    capturedAt: new Date().toISOString(),
    candidate,
  };

  try {
    const info = await client.getTokenInfo(candidate.tokenAddress);
    coingeckoCoinId = info.coingeckoCoinId;
    rawBundle.tokenInfo = info.raw;
  } catch (err) {
    errors.push(`info: ${(err as Error).message}`);
  }

  try {
    const res = await client.getTopHolders(candidate.tokenAddress);
    holders = res.holders;
    rawBundle.topHolders = res.raw;
  } catch (err) {
    errors.push(`top_holders: ${(err as Error).message}`);
  }

  try {
    const res = await client.getTopTraders(candidate.tokenAddress);
    traders = res.traders;
    rawBundle.topTraders = res.raw;
  } catch (err) {
    errors.push(`top_traders: ${(err as Error).message}`);
  }

  try {
    const res = await client.getTokenTrades(candidate.tokenAddress, args.tradePages);
    trades = res.trades;
    rawBundle.tradesPages = res.rawPages;
  } catch (err) {
    errors.push(`trades: ${(err as Error).message}`);
  }

  try {
    const res = await client.getPoolLiquidityEvents(candidate.poolAddress);
    events = res.events;
    rawBundle.liquidityEvents = res.raw;
  } catch (err) {
    errors.push(`liquidity_events: ${(err as Error).message}`);
  }

  if (coingeckoCoinId) {
    try {
      const res = await client.getCoinTickersDepth(coingeckoCoinId);
      cexDepth = res.depth;
      rawBundle.cexTickers = res.raw;
    } catch (err) {
      errors.push(`tickers_depth: ${(err as Error).message}`);
    }
  }

  // Probe top union wallets for Lens 1 transfers & shadow-cabal balances
  const unionWallets: string[] = [];
  const seen = new Set<string>();
  for (const h of holders.slice(0, 6)) {
    if (!seen.has(h.address)) {
      seen.add(h.address);
      unionWallets.push(h.address);
    }
  }
  for (const t of traders.slice(0, 8)) {
    if (!seen.has(t.address)) {
      seen.add(t.address);
      unionWallets.push(t.address);
    }
  }
  const probeList = unionWallets.slice(0, args.walletsPerToken);

  const walletTransfers = new Map<string, WalletTransfer[]>();
  const walletBalances = new Map<string, WalletBalanceItem[]>();
  let walletTransferCallsSucceeded = 0;
  let walletBalanceCallsSucceeded = 0;

  for (const wallet of probeList) {
    try {
      const txs = await client.getWalletTransfers(wallet);
      walletTransfers.set(wallet, txs);
      walletTransferCallsSucceeded++;
    } catch (err) {
      errors.push(`transfers(${wallet.slice(0, 6)}): ${(err as Error).message}`);
    }
    try {
      const bals = await client.getWalletBalances(wallet);
      walletBalances.set(wallet, bals);
      walletBalanceCallsSucceeded++;
    } catch (err) {
      errors.push(`balances(${wallet.slice(0, 6)}): ${(err as Error).message}`);
    }
  }

  rawBundle.walletTransfers = Object.fromEntries(walletTransfers);
  rawBundle.walletBalances = Object.fromEntries(walletBalances);

  const lens1 = scoreLens1({
    targetMint: candidate.tokenAddress,
    holders,
    traders,
    walletTransfers,
    walletBalances,
    walletsProbed: probeList.length,
    walletTransferCallsSucceeded,
    walletBalanceCallsSucceeded,
  });

  const topWalletSet = new Set<string>([
    ...holders.map((h) => h.address),
    ...traders.map((t) => t.address),
  ]);

  const lens2 = scoreLens2({
    trades,
    topWalletAddresses: topWalletSet,
  });

  const topClusterUsd = holders.slice(0, 5).reduce((sum, h) => sum + h.valueUsd, 0);
  const lens3 = scoreLens3({
    events,
    trades,
    reserveUsd: candidate.reserveUsd,
    topClusterUsd,
    cexDepth,
  });

  const compositeScore = Number(
    (
      (lens1.passesGate ? 35 : Math.min(25, lens1.ghostWalletsOver25k * 6 + lens1.shadowCabalPairCount * 4)) +
      (lens2.passesGate ? 35 : Math.min(25, lens2.anomalousTradeCount + lens2.anomalousVolumePct)) +
      (lens3.passesGate ? 30 : Math.min(20, lens3.eventCount * 0.5 + lens3.alignedSpikeCount * 5))
    ).toFixed(1)
  );

  return {
    evaluation: {
      candidate,
      coingeckoCoinId,
      lens1,
      lens2,
      lens3,
      compositeScore,
      errors,
    },
    rawBundle,
  };
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const apiKey = requireCoinGeckoApiKey();
  const client = new CoinGeckoClient({ apiKey, minDelayMs: 220 });

  console.log(
    `=== Deepsight Phase 1 Discovery (limit=${args.limit}, wallets=${args.walletsPerToken}, tradePages=${args.tradePages}) ===`
  );
  console.log("Data by CoinGecko API\n");

  const candidates = await client.getCandidatePools(args.limit);
  console.log(`Harvested ${candidates.length} Solana PumpSwap / Meteora DAMM v2 candidate pools.\n`);

  const evaluations: CandidateEvaluation[] = [];
  const rawBundlesByMint = new Map<string, Record<string, unknown>>();

  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i]!;
    console.log(
      `[${i + 1}/${candidates.length}] Probing ${c.tokenSymbol} (${c.dexId}) mint=${c.tokenAddress.slice(0, 8)}...`
    );
    const { evaluation, rawBundle } = await probeCandidate(client, c, args);
    evaluations.push(evaluation);
    rawBundlesByMint.set(c.tokenAddress, rawBundle);

    console.log(
      `   -> L1:${evaluation.lens1.passesGate ? "PASS" : "fail"} (ghosts>25k=${evaluation.lens1.ghostWalletsOver25k}, clusters=${evaluation.lens1.transferClusterCount}, shadow=${evaluation.lens1.shadowCabalPairCount})` +
        ` | L2:${evaluation.lens2.passesGate ? "PASS" : "fail"} (anom=${evaluation.lens2.anomalousTradeCount}/${evaluation.lens2.anomalousVolumePct}%)` +
        ` | L3:${evaluation.lens3.passesGate ? "PASS" : "fail"} (lp=${evaluation.lens3.eventCount}, aligned=${evaluation.lens3.alignedSpikeCount})`
    );
  }

  const report = evaluatePhase1Gate(evaluations);

  const dataDir = path.join(process.cwd(), "data");
  fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(path.join(dataDir, "specimens.json"), JSON.stringify(report, null, 2));
  fs.writeFileSync(path.join(dataDir, "phase1-report.md"), formatMarkdownReport(report));

  if (args.saveSnapshots) {
    const snapDir = path.join(dataDir, "snapshots");
    fs.mkdirSync(snapDir, { recursive: true });
    const winners: Array<[string, CandidateEvaluation | null]> = [
      ["specimen-a-ghost-cabal", report.specimens.specimenA_ghostCabal],
      ["specimen-b-wash-ring", report.specimens.specimenB_washRing],
      ["specimen-c-lp-choreography", report.specimens.specimenC_lpChoreography],
    ];
    for (const [slug, winner] of winners) {
      if (!winner) continue;
      const bundle = rawBundlesByMint.get(winner.candidate.tokenAddress);
      if (bundle) {
        fs.writeFileSync(path.join(snapDir, `${slug}.json`), JSON.stringify(bundle, null, 2));
      }
    }
  }

  console.log(`\n=== PHASE 1 VERDICT: ${report.verdict} ===`);
  console.log(report.verdictReason);
  console.log(`Total API requests: ${client.requestCount}`);
  console.log("Wrote data/specimens.json and data/phase1-report.md");
}

main().catch((err) => {
  console.error("Phase 1 discovery failed:", (err as Error).message);
  process.exit(1);
});
