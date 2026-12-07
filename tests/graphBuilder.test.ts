import assert from "node:assert/strict";
import path from "node:path";
import { describe, it } from "node:test";
import { TtlCache } from "../src/cache.js";
import { DeepsightAnalyzer } from "../src/liveAnalyzer.js";

describe("Phase 2 Graph Builder & TtlCache", () => {
  it("TtlCache deduplicates concurrent in-flight requests and caches results", async () => {
    const cache = new TtlCache<number>(5_000);
    let calls = 0;
    const loader = async () => {
      calls++;
      await new Promise((r) => setTimeout(r, 20));
      return 42;
    };

    const [a, b, c] = await Promise.all([
      cache.getOrSet("k1", loader),
      cache.getOrSet("k1", loader),
      cache.getOrSet("k1", loader),
    ]);

    assert.equal(a, 42);
    assert.equal(b, 42);
    assert.equal(c, 42);
    assert.equal(calls, 1);

    const d = await cache.getOrSet("k1", loader);
    assert.equal(d, 42);
    assert.equal(calls, 1);
  });

  it("Builds rich normalized DeepsightGraph from all 3 frozen Phase 1 snapshots", () => {
    const analyzer = new DeepsightAnalyzer({
      snapshotDir: path.resolve(process.cwd(), "data/snapshots"),
      apiKey: null,
    });

    const specimens = analyzer.listSpecimens();
    assert.equal(specimens.length, 3);

    // Specimen A: PUMP (Ghost Cabal + Shadow Cabal + CEX Overhang + LP events)
    const pump = analyzer.getSpecimenGraph("specimen-a-ghost-cabal");
    assert.ok(pump, "PUMP snapshot graph should load");
    assert.equal(pump.attribution, "Data by CoinGecko API");
    assert.equal(pump.token.symbol, "PUMP");
    assert.ok(pump.metrics.ghostCount >= 20, `Expected >=20 ghosts, got ${pump.metrics.ghostCount}`);
    assert.ok(pump.metrics.shadowCabalEdgeCount >= 3, "Expected >=3 shadow cabal edges on PUMP");
    assert.ok(pump.metrics.clusterCount >= 1, "Expected >=1 cluster on PUMP");
    assert.ok(pump.metrics.lpEventCount >= 80, "Expected >=80 LP events on PUMP");
    assert.ok(pump.overhang && (pump.overhang.dumpToDepthRatio ?? 0) > 50, "Expected high CEX overhang on PUMP");
    assert.ok(pump.timeline.length > 0, "Expected non-empty timeline buckets on PUMP");

    // Specimen B: ՍЅᎠТ (Anomalous Wash Ring)
    const wash = analyzer.getSpecimenGraph("specimen-b-wash-ring");
    assert.ok(wash, "Wash Ring snapshot graph should load");
    assert.ok(wash.metrics.anomalousVolumePct > 50, "Expected >50% anomalous volume");
    assert.ok(wash.metrics.washActorCount >= 5, "Expected >=5 wash actors");
    assert.ok(wash.metrics.transferEdgeCount >= 1, "Expected transfer edges on Specimen B");

    // Specimen C: 1WIN (LP Choreography + CEX Overhang)
    const win = analyzer.getSpecimenGraph("specimen-c-lp-choreography");
    assert.ok(win, "1WIN snapshot graph should load");
    assert.equal(win.token.symbol, "1WIN");
    assert.ok(win.metrics.lpEventCount >= 90, "Expected >=90 LP events on 1WIN");
    assert.ok(win.metrics.ghostCount >= 15, "Expected >=15 ghosts on 1WIN");
    assert.ok(win.overhang && (win.overhang.dumpToDepthRatio ?? 0) > 1000, "Expected >1000x CEX overhang on 1WIN");
  });
});
