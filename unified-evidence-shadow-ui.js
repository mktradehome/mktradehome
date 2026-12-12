/* Unified Evidence Lab — shadow-only research display. Never creates approvals or orders. */
(() => {
  const start = () => {
    const dashboard = document.getElementById("dashboard");
    const client = typeof supabaseClient !== "undefined" ? supabaseClient : null;
    if (!dashboard || !client || document.getElementById("mkUnifiedEvidenceCard")) return;
    const anchor = dashboard.querySelector("#tradingPage") || dashboard;
    const card = document.createElement("section");
    card.id = "mkUnifiedEvidenceCard";
    card.className = "card";
    card.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
        <div><h2 style="color:#f5c542;margin:0">Unified Evidence Lab</h2>
        <p>Technical engine + MT5 demo + Foresight + Structure · shadow only</p></div>
        <button id="mkUnifiedEvidenceRun" class="secondary" type="button" style="width:auto;margin:0;padding:9px 12px">Run evidence check</button>
      </div>
      <div id="mkUnifiedEvidenceStatus" class="status">Loading saved evidence…</div>
      <div id="mkUnifiedEvidenceRows"></div>
      <p class="small" style="margin-top:10px">Research labels are not approvals or trade instructions. The Approval Centre remains separate. No orders or account settings are changed.</p>`;
    anchor.prepend(card);

    const esc = v => String(v ?? "—").replace(/[&<>"']/g, c => ({
      "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
    }[c]));
    const fmt = v => {
      if (!v) return "—";
      const d = new Date(v);
      return Number.isNaN(d.getTime()) ? esc(v) : d.toLocaleString();
    };
    const labels = {
      GOOD_AND_CLEAR: ["GOOD AND CLEAR SIGNAL", "#22c55e"],
      NORMAL: ["NORMAL SIGNAL", "#60a5fa"],
      WAIT: ["WAIT", "#f59e0b"]
    };
    const render = rows => {
      const latest = new Map();
      for (const row of rows || []) if (!latest.has(row.symbol)) latest.set(row.symbol, row);
      const root = document.getElementById("mkUnifiedEvidenceRows");
      root.innerHTML = ["BTCUSD","EURUSD","XAUUSD","USDJPY"].map(symbol => {
        const r = latest.get(symbol);
        if (!r) return `<div class="trade-item"><strong>${symbol}</strong><div class="small">No evidence check saved yet.</div></div>`;
        const [label, tone] = labels[r.classification] || labels.WAIT;
        const reasons = (r.reason_codes || []).map(x => x.replaceAll("_"," ").toLowerCase()).join(" · ");
        const ev = r.evidence?.sources || {};
        const age = v => v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? "age n/a" : Math.max(0,Math.round(Number(v))) + "s old";
        const tf = ev.mt5Demo?.timeframes || {};
        const mt5 = ["M5","M15","H1","H4"].map(k => k + " " + (tf[k]?.fresh ? "fresh" : "stale/missing") + " (" + age(tf[k]?.ageSeconds) + ")").join(" · ");
        const structure = ev.marketStructure?.fresh ? ev.marketStructure.direction + " (" + age(ev.marketStructure.ageSeconds) + ")" : "missing/stale";
        const foresight = ev.marketForesight?.fresh ? ev.marketForesight.directionalBias + " (" + age(ev.marketForesight.ageSeconds) + ")" + (ev.marketForesight.probabilitiesCalibrated ? "" : " · uncalibrated") : "missing/stale";
        const quote = ev.quote?.fresh ? "fresh/open (" + age(ev.quote.ageSeconds) + ")" : "not fresh/open (" + age(ev.quote?.ageSeconds) + ")";
        return `<div class="trade-item">
          <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><strong>${symbol}</strong><strong style="color:${tone}">${label}</strong></div>
          <div class="row"><span>Technical candidate</span><strong>${esc(r.candidate_signal || "None")}</strong></div>
          <div class="small">MT5 demo · ${esc(mt5)}</div>
          <div class="row"><span>Market Structure</span><strong>${esc(structure)}</strong></div>
          <div class="row"><span>Market Foresight</span><strong>${esc(foresight)}</strong></div>
          <div class="row"><span>Live quote</span><strong>${esc(quote)}</strong></div>
          <div class="small">Checked: ${fmt(r.generated_at)}</div>
          ${reasons ? `<div class="small" style="margin-top:5px">Reasons: ${esc(reasons)}</div>` : ""}
        </div>`;
      }).join("");
      const newest = [...latest.values()].map(x => Date.parse(x.generated_at)).filter(Number.isFinite).sort((a,b)=>b-a)[0];
      document.getElementById("mkUnifiedEvidenceStatus").textContent =
        `Saved shadow evidence: ${latest.size}/4 markets · ${newest ? new Date(newest).toLocaleString() : "not available"}`;
    };
    const load = async () => {
      const status = document.getElementById("mkUnifiedEvidenceStatus");
      const { data, error } = await client.from("unified_evidence_shadow_snapshots")
        .select("generated_at,symbol,classification,candidate_id,candidate_signal,reason_codes,evidence")
        .order("generated_at", { ascending: false }).limit(40);
      if (error) { status.textContent = "Could not load saved evidence: " + (error.message || "Retry."); return; }
      render(data);
    };
    const run = async () => {
      const btn = document.getElementById("mkUnifiedEvidenceRun");
      const status = document.getElementById("mkUnifiedEvidenceStatus");
      btn.disabled = true; btn.textContent = "Checking…";
      status.textContent = "Comparing the latest evidence across all four markets…";
      try {
        const { data, error } = await client.functions.invoke("unified-evidence-shadow", { body: {} });
        if (error) throw error;
        if (!data?.success || data?.shadowOnly !== true) throw new Error("The shadow check did not confirm success.");
        await load();
      } catch (e) {
        status.textContent = "Evidence check failed: " + (e.message || "Please sign in and retry.");
      } finally { btn.disabled = false; btn.textContent = "Run evidence check"; }
    };
    document.getElementById("mkUnifiedEvidenceRun").addEventListener("click", run);
    load();
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
  else start();
})();