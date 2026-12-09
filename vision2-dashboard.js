/* Mktradehome Vision 2.0 dashboard navigation.
   Presentation-only reorganisation: existing cards and event-bound elements are moved,
   not rebuilt. No strategy, approval, risk, account or execution logic is changed. */
(()=>{
 const dashboard=document.getElementById("dashboard");
 const oldTrack=document.getElementById("pagesTrack");
 if(!dashboard||!oldTrack||document.getElementById("mkV2Shell"))return;
 const sourcePages=["tradingPage","recordsPage","journeyPage"].map(id=>document.getElementById(id)).filter(Boolean);
 const sections=[
  ["overview","Overview","System health and latest market snapshot"],
  ["account","My Account","Selected MT5 account and verified account snapshot"],
  ["charts","Watch Charts","Interactive charts and multi-timeframe market view"],
  ["scanner","Market Scanner","Compare markets and inspect evidence; WAIT when no candidate qualifies"],
  ["ea-control","EA Control Centre","Preview of the future expert-advisor workstation; not connected to MT5"],
  ["approval","Approval Centre","Manually approve setups for the selected Demo or Real MT5 account"],
  ["trades","Open Trades","Broker-confirmed positions only"],
  ["history","Trade History","Recorded completed trades and safety records"],
  ["performance","Performance","Backtests and measured outcomes with sample-size warnings"],
  ["alerts","Alerts & Activity","Market news, reminders and system notifications"],
  ["settings","Settings","Optional tools and account preferences"],
  ["journey","My Journey","Project milestones and progress"]
 ];
 const shell=document.createElement("div");shell.id="mkV2Shell";shell.className="mk-v2-shell";
 const sidebar=document.createElement("aside");sidebar.className="mk-v2-sidebar";
 sidebar.innerHTML='<div class="mk-v2-brand">MKTRADEHOME · WORKSTATION</div><nav class="mk-v2-nav" aria-label="Dashboard sections"></nav>';
 const nav=sidebar.querySelector("nav");
 const main=document.createElement("main");main.className="mk-v2-main";
 const views={};
 sections.forEach(([id,title,desc])=>{
  const view=document.createElement("section");view.className="mk-v2-view";view.dataset.section=id;view.hidden=true;
  view.innerHTML='<div class="mk-v2-heading"><div><h2>'+title+'</h2><p>'+desc+'</p></div></div><div class="mk-v2-content"></div>';
  views[id]=view;main.appendChild(view);
  const b=document.createElement("button");b.type="button";b.textContent=title;b.dataset.mkNav=id;b.addEventListener("click",()=>activate(id));nav.appendChild(b);
 });
 const mapCard=(card,origin)=>{
  const id=card.id||"";
  const heading=card.querySelector("h2")?.textContent.trim()||"";
  if(id==="accountSelectorCard"||id==="accountMonitor")return "account";
  if(id==="marketChartCard")return "charts";
  if(id==="approvalCentre")return "approval";
  if(id==="historicalBacktestCard")return "performance";
  if(id==="marketNewsCard")return "alerts";
  if(id==="safetyStatus"||heading==="Trading Safety & Records")return "history";
  if(heading==="Trading Reminder")return "settings";
  if(heading==="My Mktradehome Journey")return "journey";
  if(heading==="Markets"||id==="marketForesightCard"||id==="unifiedMarketContextCard"||id==="opportunityIntelligenceCard"||heading==="Market Analysis"||heading==="Market Intelligence")return "scanner";
  if(heading==="Trading Dashboard")return "overview";
  return origin==="recordsPage"?"history":origin==="journeyPage"?"journey":"settings";
 };
 sourcePages.forEach(page=>{
  Array.from(page.children).forEach(node=>{
   if(node.id==="advancedTools"){
    /* Unwrap the legacy More tools container first; it also has class=card. */
    Array.from(node.querySelectorAll(":scope > .card")).forEach(card=>{
     const key=mapCard(card,page.id);views[key].querySelector(".mk-v2-content").appendChild(card);
    });
    node.remove();
   }else if(node.classList?.contains("card")){
    const key=mapCard(node,page.id);views[key].querySelector(".mk-v2-content").appendChild(node);
   }
  });
 });
 const ea=views["ea-control"].querySelector(".mk-v2-content");
 ea.innerHTML=`
  <section class="card" style="border-color:#d4a72c">
   <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
    <div><div style="font-size:11px;letter-spacing:1px;color:#f5c542;font-weight:800">EA WORKSTATION · PREVIEW</div><h2 style="margin:5px 0">Expert Advisor Control Centre</h2><p>A visual control room for market review, EA status and trade monitoring.</p></div>
    <span style="display:inline-block;padding:7px 10px;border:1px solid #d4a72c;border-radius:20px;color:#f5c542;font-size:11px;font-weight:700">PREVIEW ONLY</span>
   </div>
   <div class="status" style="border:1px solid #8b6b24">NOT CONNECTED · This screen is a saved interface preview. It is not reading MT5, sending commands or creating trades.</div>
  </section>
  <section class="card">
   <h2>EA Connection Status</h2>
   <div class="mkHubMetrics">
    <div class="mkHubMetric"><span>MT5 terminal</span><strong>—</strong></div>
    <div class="mkHubMetric"><span>Expert Advisor</span><strong>—</strong></div>
    <div class="mkHubMetric"><span>Last heartbeat</span><strong>—</strong></div>
   </div>
   <p class="small">Connection indicators will be populated only after a separately tested MT5 status feed is added.</p>
  </section>
  <section class="card">
   <h2>Market Watchlist</h2>
   <p>Markets planned for the workstation. No live prices or trading directions are being simulated.</p>
   <div class="mkHubTable"><table><thead><tr><th>Market</th><th>Live price</th><th>Direction</th><th>EA state</th></tr></thead><tbody>
    <tr><td>BTC / USD</td><td>—</td><td>—</td><td>Not connected</td></tr>
    <tr><td>EUR / USD</td><td>—</td><td>—</td><td>Not connected</td></tr>
    <tr><td>Gold · XAU / USD</td><td>—</td><td>—</td><td>Not connected</td></tr>
    <tr><td>USD / JPY</td><td>—</td><td>—</td><td>Not connected</td></tr>
   </tbody></table></div>
  </section>
  <section class="card">
   <h2>Signal &amp; Trade Plan</h2>
   <div class="mk-v2-placeholder"><strong>No signal loaded</strong><p>Future panel for BUY / SELL / WAIT, entry, stop loss, take profit, timeframe and signal freshness.</p></div>
   <div class="mkHubMetrics">
    <div class="mkHubMetric"><span>Entry</span><strong>—</strong></div>
    <div class="mkHubMetric"><span>Stop loss</span><strong>—</strong></div>
    <div class="mkHubMetric"><span>Take profit</span><strong>—</strong></div>
   </div>
  </section>
  <section class="card">
   <h2>Execution &amp; Risk Controls</h2>
   <div class="row"><span>Approval requirement</span><strong>Manual approval</strong></div>
   <div class="row"><span>Maximum lot cap</span><strong>0.01 lot</strong></div>
   <div class="row"><span>Automatic execution</span><strong>Not enabled here</strong></div>
   <div class="row"><span>Order command channel</span><strong>Not connected</strong></div>
   <p class="small">This preview contains no execution buttons or command handlers. Existing MT5 bridge and approval safeguards remain untouched.</p>
  </section>
  <section class="card">
   <h2>Open Trades &amp; Performance</h2>
   <div class="mkHubMetrics">
    <div class="mkHubMetric"><span>Open positions</span><strong>—</strong></div>
    <div class="mkHubMetric"><span>Floating P/L</span><strong>—</strong></div>
    <div class="mkHubMetric"><span>Closed today</span><strong>—</strong></div>
   </div>
   <div class="mk-v2-placeholder"><strong>Waiting for verified MT5 data</strong><p>Broker-confirmed positions, entry prices, SL/TP, volume and P/L will appear here only after integration and testing.</p></div>
  </section>
 `;
 const trades=views.trades.querySelector(".mk-v2-content");
 const brokerPositions=document.createElement("div");
 brokerPositions.id="mkBrokerPositions";
 brokerPositions.className="mk-v2-placeholder";
 brokerPositions.textContent="Waiting for a complete authenticated MT5 position snapshot. No positions will be guessed.";
 trades.appendChild(brokerPositions);
 const fmt=(value,digits=2)=>Number.isFinite(Number(value))?Number(value).toLocaleString(undefined,{minimumFractionDigits:digits,maximumFractionDigits:digits}):"—";
 const money=(value,currency)=>{try{return new Intl.NumberFormat(undefined,{style:"currency",currency:currency||"USD"}).format(Number(value));}catch(_){return fmt(value)+" "+(currency||"");}};
 const row=(card,label,value)=>{const line=document.createElement("div");line.className="row";const left=document.createElement("span");left.textContent=label;const right=document.createElement("strong");right.textContent=value;line.append(left,right);card.appendChild(line);};
 window.addEventListener("mktradehome:positions",event=>{
  const data=event.detail||{};
  brokerPositions.replaceChildren();
  const heading=document.createElement("strong");
  heading.textContent=(data.account==="real"?"Real":"Demo")+" · Broker-reported open positions";
  brokerPositions.appendChild(heading);
  const stamp=document.createElement("p");
  stamp.className="small";
  stamp.textContent=data.capturedAt?"Snapshot: "+new Date(data.capturedAt).toLocaleString():"Snapshot time unavailable";
  brokerPositions.appendChild(stamp);
  if(!data.complete){
   const msg=document.createElement("p");
   msg.textContent="Individual positions are not yet enabled on this MT5 bridge. The account count is available, but no open-trade details are being assumed.";
   brokerPositions.appendChild(msg);return;
  }
  if(data.stale){
   const msg=document.createElement("p");
   msg.textContent="This broker snapshot is stale. Reconnect the selected MT5 terminal before relying on these positions.";
   brokerPositions.appendChild(msg);
  }
  const positions=Array.isArray(data.positions)?data.positions:[];
  if(!positions.length){
   const msg=document.createElement("p");
   msg.textContent=data.stale?"No current position state can be confirmed from this stale snapshot.":"MT5 reports no open positions in this complete snapshot.";
   brokerPositions.appendChild(msg);return;
  }
  positions.forEach(position=>{
   const card=document.createElement("div");card.className="trade-item";
   const title=document.createElement("strong");
   title.textContent=String(position.symbol||"Unknown").replace(/m$/,"")+" · "+String(position.side||"—")+" · "+fmt(position.volume,2)+" lot";
   card.appendChild(title);
   row(card,"Entry",fmt(position.entry_price,5));
   row(card,"Stop loss",Number(position.stop_loss)>0?fmt(position.stop_loss,5):"Not set");
   row(card,"Take profit",Number(position.take_profit)>0?fmt(position.take_profit,5):"Not set");
   row(card,"Current price",fmt(position.current_price,5));
   row(card,"Floating P/L",money(Number(position.profit)+Number(position.swap),data.currency));
   row(card,"MT5 ticket",String(position.ticket||"—"));
   row(card,"Position ID",String(position.position_id||"—"));
   const opened=document.createElement("p");opened.className="small";
   opened.textContent=position.opened_at_unix?"Opened: "+new Date(Number(position.opened_at_unix)*1000).toLocaleString():"Open time unavailable";
   card.appendChild(opened);brokerPositions.appendChild(card);
  });
 });
 const mobile=document.createElement("nav");mobile.className="mk-v2-mobile-nav";mobile.setAttribute("aria-label","Quick dashboard navigation");
 const quick=[["overview","Home"],["charts","Charts"],["scanner","Scanner"],["trades","Trades"],["account","Account"]];
 quick.forEach(([id,label])=>{const b=document.createElement("button");b.type="button";b.textContent=label;b.dataset.mkNav=id;b.addEventListener("click",()=>activate(id));mobile.appendChild(b);});
 const more=document.createElement("button");more.type="button";more.textContent="More";more.setAttribute("aria-expanded","false");mobile.appendChild(more);
 const morePanel=document.createElement("div");morePanel.className="mk-v2-more";morePanel.hidden=true;
 sections.filter(([id])=>!quick.some(q=>q[0]===id)).forEach(([id,title])=>{const b=document.createElement("button");b.type="button";b.textContent=title;b.addEventListener("click",()=>{activate(id);morePanel.hidden=true;more.setAttribute("aria-expanded","false");});morePanel.appendChild(b);});
 more.addEventListener("click",()=>{morePanel.hidden=!morePanel.hidden;more.setAttribute("aria-expanded",String(!morePanel.hidden));});
 document.addEventListener("click",e=>{if(!morePanel.hidden&&!morePanel.contains(e.target)&&e.target!==more){morePanel.hidden=true;more.setAttribute("aria-expanded","false");}});
 shell.append(sidebar,main);dashboard.insertBefore(shell,oldTrack);dashboard.append(mobile,morePanel);
 function activate(id){
  sections.forEach(([key])=>{views[key].hidden=key!==id;});
  document.querySelectorAll("[data-mk-nav]").forEach(b=>b.classList.toggle("active",b.dataset.mkNav===id));
  const current=sections.find(s=>s[0]===id);if(current)document.title="Mktradehome | "+current[1];
  if(window.matchMedia("(max-width:760px)").matches)window.scrollTo({top:0,behavior:"smooth"});
  if(id==="charts"&&window.dispatchEvent)window.dispatchEvent(new Event("resize"));
 }
 activate("overview");
})();
