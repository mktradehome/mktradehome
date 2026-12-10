/* Market Structure Shadow monitor — observation only; never creates approvals or trades. */
(()=> {
 const start=()=>{
  const dashboard=document.getElementById("dashboard"),client=(typeof supabaseClient!=="undefined"?supabaseClient:null);
  if(!dashboard||!client||document.getElementById("mkStructureShadowCard"))return;
  const card=document.createElement("section");card.id="mkStructureShadowCard";card.className="card";
  card.innerHTML='<div style="display:flex;justify-content:space-between;align-items:center;gap:10px"><div><h2 style="color:#f5c542;margin:0">Market Structure Lab</h2><p>Independent structure research · observation only</p></div><button id="mkStructureRefresh" class="secondary" type="button" style="width:auto;margin:0;padding:9px 12px">↻ Refresh</button></div><div id="mkStructureStatus" class="status">Loading latest shadow observations…</div><div id="mkStructureRows"></div><p class="small" style="margin-top:10px">A confirmed shadow setup is not a live signal, approval, entry instruction, or probability. Real-account execution remains separately locked.</p>';
  const anchor=dashboard.querySelector("#tradingPage")||dashboard.firstElementChild;(anchor||dashboard).prepend(card);
  const esc=v=>String(v??"—").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const fmt=v=>{if(!v)return "—";const d=new Date(v);return Number.isNaN(d.getTime())?esc(v):d.toLocaleString();};
  async function load(){
   const btn=document.getElementById("mkStructureRefresh"),status=document.getElementById("mkStructureStatus"),rows=document.getElementById("mkStructureRows");if(btn)btn.disabled=true;status.textContent="Checking saved shadow observations…";
   try{
    const {data,error}=await client.from("market_structure_shadow_snapshots").select("generated_at,symbol,state,direction,engine_version,result").order("generated_at",{ascending:false}).limit(40);if(error)throw error;
    const latest=new Map();for(const row of data||[])if(!latest.has(row.symbol))latest.set(row.symbol,row);
    rows.innerHTML=["BTCUSD","EURUSD","XAUUSD","USDJPY"].map(symbol=>{
     const r=latest.get(symbol);if(!r)return '<div class="trade-item"><strong>'+esc(symbol)+'</strong><div class="small">No saved observation yet.</div></div>';
     const tone=r.state==="STRUCTURE_CONFIRMED_SHADOW"?"#f5c542":r.state==="WATCH_ONLY"?"#60a5fa":"#aeb9ca",result=r.result&&typeof r.result==="object"?r.result:{},reason=Array.isArray(result.reasons)?result.reasons.join(" · "):Array.isArray(result.details)?result.details.join(" · "):"";
     return '<div class="trade-item"><div style="display:flex;justify-content:space-between;gap:8px"><strong>'+esc(symbol)+'</strong><strong style="color:'+tone+'">'+esc(r.state)+'</strong></div><div class="row"><span>Direction</span><strong>'+esc(r.direction||"WAIT")+'</strong></div><div class="row"><span>Observed</span><strong>'+esc(fmt(r.generated_at))+'</strong></div>'+(reason?'<div class="small">'+esc(reason)+'</div>':'')+'</div>';
    }).join("");
    const newest=[...latest.values()].map(x=>new Date(x.generated_at).getTime()).filter(Number.isFinite).sort((a,b)=>b-a)[0];status.textContent="Latest saved scan: "+(newest?new Date(newest).toLocaleString():"not available")+" · "+latest.size+"/4 markets represented.";
   }catch(e){console.error("Market Structure Lab:",e);status.textContent="Could not load shadow observations: "+(e.message||"Unknown error")+". Sign in again or retry.";}finally{if(btn)btn.disabled=false;}
  }
  document.getElementById("mkStructureRefresh").addEventListener("click",load);load();setInterval(()=>{if(!document.hidden&&!dashboard.classList.contains("hidden"))load();},300000);
 };
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start,{once:true});else start();
})();
