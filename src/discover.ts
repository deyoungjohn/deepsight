import fs from "node:fs";
import path from "node:path";
import { CoinGeckoClient } from "./coingecko.js";
import { requireCoinGeckoApiKey } from "./env.js";
import { evaluatePhase1Gate, isGhostTrader, scoreLens1, scoreLens2, scoreLens3 } from "./scoring.js";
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
  maxStage2: number;
  saveSnapshots: boolean;
}

function parseArgs(argv: string[]): CliArgs {
  let limit = 36;
  let walletsPerToken = 12;
  let tradePages = 2;
  let maxStage2 = 10;
  let saveSnapshots = false;

  for (const arg of argv) {
    if (arg.startsWith("--limit=")) {
      limit = Math.max(1, Math.min(80, Number(arg.slice("--limit=".length)) || 36));
    } else if (arg.startsWith("--wallets=")) {
      walletsPerToken = Math.max(3, Math.min(20, Number(arg.slice("--wallets=".length)) || 12));
    } else if (arg.startsWith("--trade-pages=")) {
      tradePages = Math.max(1, Math.min(4, Number(arg.slice("--trade-pages=".length)) || 2));
    } else if (arg.startsWith("--max-stage2=")) {
      maxStage2 = Math.max(3, Math.min(25, Number(arg.slice("--max-stage2=".length)) || 10));
    } else if (arg === "--save-snapshots") {
      saveSnapshots = true;
    }
  }

  return { limit, walletsPerToken, tradePages, maxStage2, saveSnapshots };
}

function formatMarkdownReport(report: SpecimensReport): string {
  const lines: string[] = [
    "# Deepsight — Phase 1 Validation & Golden Specimen Report",
    "",
    `**Attribution:** ${report.attribution}  `,
    `**Generated At:** ${report.generatedAt}  `,
    `**Candidates Screened (Stage 1):** ${report.scannedCount}  `,
    `**Candidates Deep-Probed (Stage 2):** ${report.stage2ProbedCount}  `,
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
    "| Token | Bucket | DEX | Reserve ($) | L1 Ghosts(>$25k) | L1 Clust/Shadow | L2 Anom (%) | L3 LP (Aligned) | Stage2 | Score |"
  );
  lines.push("| :--- | :--- | :--- | ---: | ---: | ---: | ---: | ---: | :---: | ---: |");

  const sorted = [...report.allCandidates].sort((a, b) => b.compositeScore - a.compositeScore);
  for (const e of sorted) {
    lines.push(
      `| ${e.candidate.tokenSymbol} | ${e.candidate.sourceBucket ?? "-"} | ${e.candidate.dexId} | ${Math.round(e.candidate.reserveUsd).toLocaleString("en-US")} | ${e.lens1.ghostWalletsOver25k} | ${e.lens1.transferClusterCount}/${e.lens1.shadowCabalPairCount} | ${e.lens2.anomalousTradeCount} (${e.lens2.anomalousVolumePct}%) | ${e.lens3.eventCount} (${e.lens3.alignedSpikeCount}) | ${e.stage2Probed ? "Y" : "-"} | ${e.compositeScore} |`
    );
  }

  lines.push("", "---", "*Data by CoinGecko API*");
  return lines.join("\n") + "\n";
}

interface Stage1Result {
  candidate: PoolCandidate;
  holders: TopHolder[];
  traders: TopTrader[];
  trades: TokenTrade[];
  events: LiquidityEvent[];
  ghostsOver25k: number;
  anomalousTradeCount: number;
  alignedLpSpikes: number;
  stage1Priority: number;
  errors: string[];
  rawBundle: Record<string, unknown>;
}

async function runStage1Screen(
  client: CoinGeckoClient,
  candidate: PoolCandidate
): Promise<Stage1Result> {
  const errors: string[] = [];
  let holders: TopHolder[] = [];
  let traders: TopTrader[] = [];
  let trades: TokenTrade[] = [];
  let events: LiquidityEvent[] = [];

  const rawBundle: Record<string, unknown> = {
    attribution: "Data by CoinGecko API",
    capturedAt: new Date().toISOString(),
    candidate,
  };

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
    const res = await client.getTokenTrades(candidate.tokenAddress, 1);
    trades = res.trades;
    rawBundle.tradesPages = res.rawPages;
  } catch (err) {
    errors.push(`trades: ${(err as Error).message}`);
  }

  try {
    const res = await client.getPoolLiquidityEvents(candidate.poolAddress, 2);
    events = res.events;
    rawBundle.liquidityEvents = res.raw;
  } catch (err) {
    errors.push(`liquidity_events: ${(err as Error).message}`);
  }

  const holderByAddr = new Map(holders.map((h) => [h.address, h]));
  const ghostsOver25k = [...traders]
    .sort((a, b) => b.realizedPnlUsd - a.realizedPnlUsd)
    .slice(0, 25)
    .filter((t) => t.realizedPnlUsd > 25_000 && isGhostTrader(t, holderByAddr.get(t.address))).length;

  const anomalousTradeCount = trades.filter((t) => t.isAnomalous).length;
  const prelimL3 = scoreLens3({
    events,
    trades,
    reserveUsd: candidate.reserveUsd,
    topClusterUsd: 0,
    cexDepth: null,
  });

  const stage1Priority =
    (ghostsOver25k >= 3 ? 40 : ghostsOver25k * 10) +
    (anomalousTradeCount >= 15 ? 40 : anomalousTradeCount) +
    (events.length >= 20 && prelimL3.alignedSpikeCount >= 1 ? 40 : Math.min(20, events.length));

  return {
    candidate,
    holders,
    traders,
    trades,
    events,
    ghostsOver25k,
    anomalousTradeCount,
    alignedLpSpikes: prelimL3.alignedSpikeCount,
    stage1Priority,
    errors,
    rawBundle,
  };
}

async function finalizeEvaluation(
  client: CoinGeckoClient,
  s1: Stage1Result,
  runStage2: boolean,
  args: CliArgs
): Promise<CandidateEvaluation> {
  const errors = [...s1.errors];
  let coingeckoCoinId: string | null = null;
  let cexDepth: CexDepthSummary | null = null;
  let trades = s1.trades;

  const walletTransfers = new Map<string, WalletTransfer[]>();
  const walletBalances = new Map<string, WalletBalanceItem[]>();
  let walletsProbed = 0;
  let walletTransferCallsSucceeded = 0;
  let walletBalanceCallsSucceeded = 0;

  let lpWindowTrades: TokenTrade[] = [];

  if (runStage2) {
    // Expand trade history if requested
    if (args.tradePages > 1) {
      try {
        const res = await client.getTokenTrades(s1.candidate.tokenAddress, args.tradePages);
        trades = res.trades;
        s1.rawBundle.tradesPages = res.rawPages;
      } catch (err) {
        errors.push(`trades_p2: ${(err as Error).message}`);
      }
    }

    // Check CoinGecko CEX listing & orderbook depth
    try {
      const info = await client.getTokenInfo(s1.candidate.tokenAddress);
      coingeckoCoinId = info.coingeckoCoinId;
      s1.rawBundle.tokenInfo = info.raw;
    } catch (err) {
      errors.push(`info: ${(err as Error).message}`);
    }

    if (coingeckoCoinId) {
      try {
        const res = await client.getCoinTickersDepth(coingeckoCoinId);
        cexDepth = res.depth;
        s1.rawBundle.cexTickers = res.raw;
      } catch (err) {
        errors.push(`tickers_depth: ${(err as Error).message}`);
      }
    }

    // Deep-probe union of top holders + top ghost/realized-PnL traders
    const unionWallets: string[] = [];
    const seen = new Set<string>();
    for (const t of s1.traders.slice(0, 8)) {
      if (!seen.has(t.address)) {
        seen.add(t.address);
        unionWallets.push(t.address);
      }
    }
    for (const h of s1.holders.slice(0, 8)) {
      if (!seen.has(h.address)) {
        seen.add(h.address);
        unionWallets.push(h.address);
      }
    }
    const probeList = unionWallets.slice(0, args.walletsPerToken);
    walletsProbed = probeList.length;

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

    s1.rawBundle.walletTransfers = Object.fromEntries(walletTransfers);
    s1.rawBundle.walletBalances = Object.fromEntries(walletBalances);

    // Fetch targeted pool trades around the largest LP remove event for Lens 3 correlation
    if (s1.events.length >= 20) {
      const topRemove = [...s1.events]
        .filter((ev) => ev.kind === "remove" && ev.volumeInUsd >= 1_000)
        .sort((a, b) => b.volumeInUsd - a.volumeInUsd)[0];
      if (topRemove) {
        const centerMs = Date.parse(topRemove.blockTimestamp);
        if (Number.isFinite(centerMs)) {
          const fromIso = new Date(centerMs - 30 * 60 * 1000).toISOString();
          const toIso = new Date(centerMs + 30 * 60 * 1000).toISOString();
          try {
            const win = await client.getPoolTradesInRange(
              s1.candidate.poolAddress,
              fromIso,
              toIso
            );
            lpWindowTrades = win.trades;
            s1.rawBundle.lpWindowTrades = win.raw;
          } catch (err) {
            errors.push(`lp_trades_range: ${(err as Error).message}`);
          }
        }
      }
    }
  }

  const lens1 = scoreLens1({
    targetMint: s1.candidate.tokenAddress,
    holders: s1.holders,
    traders: s1.traders,
    walletTransfers,
    walletBalances,
    walletsProbed,
    walletTransferCallsSucceeded,
    walletBalanceCallsSucceeded,
  });

  const topWalletSet = new Set<string>([
    ...s1.holders.map((h) => h.address),
    ...s1.traders.map((t) => t.address),
  ]);

  const lens2 = scoreLens2({
    trades,
    topWalletAddresses: topWalletSet,
  });

  const topClusterUsd = s1.holders.slice(0, 5).reduce((sum, h) => sum + h.valueUsd, 0);
  const lens3 = scoreLens3({
    events: s1.events,
    trades: [...trades, ...lpWindowTrades],
    reserveUsd: s1.candidate.reserveUsd,
    topClusterUsd,
    cexDepth,
  });

  const compositeScore = Number(
    (
      (lens1.passesGate
        ? 35
        : Math.min(25, lens1.ghostWalletsOver25k * 6 + lens1.shadowCabalPairCount * 4)) +
      (lens2.passesGate ? 35 : Math.min(25, lens2.anomalousTradeCount + lens2.anomalousVolumePct)) +
      (lens3.passesGate ? 30 : Math.min(20, lens3.eventCount * 0.5 + lens3.alignedSpikeCount * 5))
    ).toFixed(1)
  );

  return {
    candidate: s1.candidate,
    coingeckoCoinId,
    stage2Probed: runStage2,
    lens1,
    lens2,
    lens3,
    compositeScore,
    errors,
  };
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const apiKey = requireCoinGeckoApiKey();
  const client = new CoinGeckoClient({ apiKey, minDelayMs: 180 });

  console.log(
    `=== Deepsight Phase 1 Smart Discovery (limit=${args.limit}, maxStage2=${args.maxStage2}, wallets=${args.walletsPerToken}) ===`
  );
  console.log("Data by CoinGecko API\n");

  const candidates = await client.getCandidatePools(args.limit);
  console.log(
    `Harvested ${candidates.length} filtered Solana PumpSwap / Meteora DAMM v2 pools across 3 buckets.\n`
  );

  // Stage 1: Fast 4-call screen across all candidates
  console.log("--- Stage 1: Fast 4-Call Screen ---");
  const stage1Results: Stage1Result[] = [];
  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i]!;
    const s1 = await runStage1Screen(client, c);
    stage1Results.push(s1);
    console.log(
      `[S1 ${i + 1}/${candidates.length}] ${c.tokenSymbol} (${c.dexId}, ${c.sourceBucket}, res=$${Math.round(c.reserveUsd).toLocaleString("en-US")}) -> ghosts>25k=${s1.ghostsOver25k}, anom=${s1.anomalousTradeCount}, lp=${s1.events.length}(aligned=${s1.alignedLpSpikes}) [prio=${s1.stage1Priority}]`
    );
  }

  // Pick top Stage 2 candidates: guarantee top picks from each lens + highest priority overall
  const stage2Set = new Set<string>();
  const pickTop = (list: Stage1Result[], count: number) => {
    for (const item of list.slice(0, count)) {
      if (stage2Set.size < args.maxStage2) stage2Set.add(item.candidate.tokenAddress);
    }
  };
  pickTop([...stage1Results].sort((a, b) => b.ghostsOver25k - a.ghostsOver25k), 4);
  pickTop([...stage1Results].sort((a, b) => b.anomalousTradeCount - a.anomalousTradeCount), 3);
  pickTop(
    [...stage1Results].sort(
      (a, b) => b.alignedLpSpikes * 20 + b.events.length - (a.alignedLpSpikes * 20 + a.events.length)
    ),
    3
  );
  pickTop([...stage1Results].sort((a, b) => b.stage1Priority - a.stage1Priority), args.maxStage2);

  console.log(`\n--- Stage 2: Deep Wallet & CEX Probe (${stage2Set.size} finalists) ---`);
  const evaluations: CandidateEvaluation[] = [];
  const rawBundlesByMint = new Map<string, Record<string, unknown>>();

  for (const s1 of stage1Results) {
    const runS2 = stage2Set.has(s1.candidate.tokenAddress);
    if (runS2) {
      console.log(`[S2] Deep-probing ${s1.candidate.tokenSymbol} (${s1.candidate.dexId})...`);
    }
    const ev = await finalizeEvaluation(client, s1, runS2, args);
    evaluations.push(ev);
    rawBundlesByMint.set(s1.candidate.tokenAddress, s1.rawBundle);

    if (runS2) {
      console.log(
        `   -> L1:${ev.lens1.passesGate ? "PASS" : "fail"} (ghosts>25k=${ev.lens1.ghostWalletsOver25k}, clust=${ev.lens1.transferClusterCount}, shadow=${ev.lens1.shadowCabalPairCount})` +
          ` | L2:${ev.lens2.passesGate ? "PASS" : "fail"} (anom=${ev.lens2.anomalousTradeCount}/${ev.lens2.anomalousVolumePct}%)` +
          ` | L3:${ev.lens3.passesGate ? "PASS" : "fail"} (lp=${ev.lens3.eventCount}, aligned=${ev.lens3.alignedSpikeCount}, cexRatio=${ev.lens3.dumpToDepthRatio ?? "n/a"})`
      );
    }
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
