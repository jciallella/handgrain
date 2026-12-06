// Runs a topo cut job off the main thread (takes ~3–10 s). Shop usage:
//   const w = new Worker("topo/worker.mjs", { type: "module" });
//   w.postMessage({ id: "HG-1042", code: "t2_…", opt: { thickMm: 19.05, roughStockMm: 25.4, tools: TOOLS, maxLines: 0 } });
//   w.onmessage = e => { const r = e.data; if (r.error) …; r.passes.ball.files[0].text … r.passes.ball.body … r.sim … };
import { decodeOrder, cutJob, portraitJob, passFiles, setupSheet } from "./core.mjs";
import { getTile } from "./browser.mjs";

self.onmessage = async e => {
  const { id, code, opt = {} } = e.data, t0 = performance.now();
  try {
    const P = e.data.portrait, order = P ? P.order : decodeOrder(code); if (!order) throw new Error("Not a topo order code: " + code);
    const plan = P ? portraitJob(P.hm, order, opt) : await cutJob(order, getTile, opt), passes = {};
    for (const k of plan.runOrder) { const p = plan.passes[k];
      passes[k] = { tool: p.tool, name: p.name, labels: p.labels, min: p.minutes, body: p.lines, files: passFiles(plan, k, id, opt) }; }
    const sim = plan.sim;
    self.postMessage({ id, ok: true, runOrder: plan.runOrder, passes, minutes: plan.minutes, warnings: plan.warnings, relief: plan.relief, check: plan.check, reach: plan.reach, guide: plan.guide,
      layout: plan.layout, T: plan.T, rough: plan.rough, setup: setupSheet(plan, id, opt), sim: { a: sim.a, nx: sim.nx, ny: sim.ny, g: sim.g }, ms: Math.round(performance.now() - t0) }, [sim.a.buffer]);
  } catch (err) { self.postMessage({ id, error: String(err && err.message || err) }); }
};
