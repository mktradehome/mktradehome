import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { analyseTimeframe, buildCandidate } from "../_shared/technical-engine.ts";
import { resolveSingleTargetExit } from "../_shared/backtest-exit.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const symbols = ["BTCUSD", "EURUSD", "XAUUSD", "USDJPY"];
const frames = [
  { key: "5M", interval: "5m", ms: 300000 },
  { key: "15M", interval: "15m", ms: 900000 },
  { key: "1H", interval: "1h", ms: 3600000 },
  { key: "4H", interval: "4h", ms: 14400000 },
];
type Bar = { open:number; high:number; low:number; close:number; time:number };
const reply = (body:unknown,status=200) => new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json"}});
function parseBars(raw:any,period:number):Bar[]{
  const rows=(raw?.bars||raw?.data||raw?.candles||raw||[]);
  if(!Array.isArray(rows))throw new Error("Provider returned an invalid candle list.");
  return rows.filter((x:any)=>x&&!x.isOpen).map((x:any)=>{
    const t=Date.parse(x.openTime??x.time??x.timestamp??x.open_time);
    return {open:Number(x.open),high:Number(x.high),low:Number(x.low),close:Number(x.close),time:t};
  }).filter((x:Bar)=>[x.open,x.high,x.low,x.close,x.time].every(Number.isFinite)&&x.open>0&&x.high>=x.low&&x.high>=Math.max(x.open,x.close)&&x.low<=Math.min(x.open,x.close))
   .sort((a:Bar,b:Bar)=>a.time-b.time).filter((x:Bar,i:number,a:Bar[])=>i===0||x.time>a[i-1].time);
}
function getServiceKey(){
 const legacy=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(legacy)return legacy;
 const keys=Deno.env.get("SUPABASE_SECRET_KEYS");
 if(keys){try{return JSON.parse(keys).default||"";}catch{}}
 return "";
}
async function loadArchivedHistory(symbol:string,frame:{key:string;interval:string;ms:number},days:number):Promise<Bar[]>{
 const base=Deno.env.get("SUPABASE_URL"),key=getServiceKey();
 if(!base||!key)throw new Error("Historical archive database configuration is missing.");
 const requestedStart=Date.now()-days*86400000;
 const from=new Date(requestedStart-60*14400000).toISOString();
 const endpoint=new URL(base.replace(/\/$/,"")+"/rest/v1/market_candle_archive");
 endpoint.searchParams.set("select","candle_time,open,high,low,close");
 endpoint.searchParams.set("symbol","eq."+symbol);
 endpoint.searchParams.set("timeframe","eq."+frame.key);
 endpoint.searchParams.set("candle_time","gte."+from);
 endpoint.searchParams.set("order","candle_time.asc");
 const headers:Record<string,string>={apikey:key,"Range-Unit":"items",Prefer:"count=exact"};
 if(!key.startsWith("sb_secret_"))headers.Authorization="Bearer "+key;
 const all:any[]=[];let offset=0;
 for(let page=0;page<40;page++){
  const r=await fetch(endpoint.toString(),{headers:{...headers,Range:offset+"-"+(offset+999)},signal:AbortSignal.timeout(20000)});
  if(!r.ok)throw new Error(symbol+" "+frame.key+" archive HTTP "+r.status+": "+(await r.text()).slice(0,300));
  const batch=await r.json();
  if(!Array.isArray(batch))throw new Error("Archive returned an invalid row list for "+symbol+" "+frame.key+".");
  all.push(...batch);
  if(batch.length<1000)break;
  offset+=batch.length;
 }
 const unique=new Map<number,Bar>();
 for(const row of all){
  const time=Date.parse(row.candle_time);
  const bar={open:Number(row.open),high:Number(row.high),low:Number(row.low),close:Number(row.close),time};
  if(![bar.open,bar.high,bar.low,bar.close,bar.time].every(Number.isFinite))continue;
  if(bar.open<=0||bar.high<bar.low||bar.high<Math.max(bar.open,bar.close)||bar.low>Math.min(bar.open,bar.close))continue;
  unique.set(time,bar);
 }
 return [...unique.values()].sort((a,b)=>a.time-b.time);
}
function stats(trades:any[]){
  const n=trades.length,w=trades.filter(x=>x.r>0),l=trades.filter(x=>x.r<0);
  const grossWin=w.reduce((s,x)=>s+x.r,0),grossLoss=Math.abs(l.reduce((s,x)=>s+x.r,0));
  let equity=0,peak=0,maxDD=0;
  for(const t of trades){equity+=t.r;peak=Math.max(peak,equity);maxDD=Math.max(maxDD,peak-equity);}
  return {
    trades:n,wins:w.length,losses:l.length,breakeven:n-w.length-l.length,
    winRatePct:n?+(w.length/n*100).toFixed(1):0,
    netR:+trades.reduce((s,x)=>s+x.r,0).toFixed(2),
    averageR:n?+(trades.reduce((s,x)=>s+x.r,0)/n).toFixed(3):0,
    profitFactor:grossLoss?+(grossWin/grossLoss).toFixed(2):(grossWin? "No losses yet":0),
    maxDrawdownR:+maxDD.toFixed(2),
    tp1HitPct:n?+(trades.filter(x=>x.exit==="TP1").length/n*100).toFixed(1):0,
  };
}
function runOne(symbol:string,data:Record<string,Bar[]>,evaluationStart:number){
  const m15=data["15M"],m5=data["5M"],h1=data["1H"],h4=data["4H"];
  const allTrades:any[]=[];let i=0,signals=0,notEnough=0,openAtEndCount=0;
  const latest=(bars:Bar[],at:number,period:number)=>{
    let lo=0,hi=bars.length;
    while(lo<hi){const mid=(lo+hi)>>1;if(bars[mid].time+period<=at)lo=mid+1;else hi=mid;}
    return bars.slice(0,lo).slice(-240);
  };
  while(i<m15.length-1){
    const entryBar=m15[i],at=entryBar.time+900000;
    if(at<evaluationStart){i++;continue;}
    const bars4=latest(h4,at,14400000),bars1=latest(h1,at,3600000);
    const bars15=latest(m15,at,900000),bars5=latest(m5,at,300000);
    if([bars4,bars1,bars15,bars5].some(b=>b.length<60)){notEnough++;i++;continue;}
    let candidate:ReturnType<typeof buildCandidate>=null;
    try{
      const frames={
        "4H":analyseTimeframe(bars4,"4H",at),
        "1H":analyseTimeframe(bars1,"1H",at),
        "15M":analyseTimeframe(bars15,"15M",at),
        "5M":analyseTimeframe(bars5,"5M",at)
      };
      // OHLC history provides mid prices only; costs and spread are excluded below.
      candidate=buildCandidate(frames,{bid:entryBar.close,ask:entryBar.close,stale:false,marketState:"open",quoteAgeSeconds:0});
    }catch{
      notEnough++;i++;continue;
    }
    if(!candidate){i++;continue;}
    const side=candidate.signal,entry=candidate.entry,risk=candidate.riskDistance;
    const sl=candidate.stopLoss,tp1=candidate.takeProfit1;
    signals++;
    const outcome=resolveSingleTargetExit(side,entry,sl,tp1,risk,m15,i+1);
    if(!outcome.closed){
      openAtEndCount++;
      i=m15.length;
      continue;
    }
    allTrades.push({side,entryTime:new Date(at).toISOString(),entry:+entry.toPrecision(9),r:outcome.r,exit:outcome.reason,holdingBars:outcome.exitIndex-i,qualityScore:candidate.qualityScore});
    i=Math.max(i+1,outcome.exitIndex);
  }
  return {symbol,bars:{"5M":m5.length,"15M":m15.length,"1H":h1.length,"4H":h4.length},signalsConsidered:signals,insufficientWarmupBars:notEnough,openAtEndCount,...stats(allTrades),recentTrades:allTrades.slice(-8)};
}
Deno.serve(async(req:Request)=>{
  if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
  if(req.method!=="POST")return reply({error:"POST required"},405);
  if(!req.headers.get("authorization")?.startsWith("Bearer "))return reply({error:"Sign in required."},401);
  try{
    const body=await req.json().catch(()=>({}));
    const days=Math.min(30,Math.max(7,Number(body.days)||14));
    const results=await Promise.all(symbols.map(async symbol=>{
      const loaded=await Promise.all(frames.map(async f=>[f.key,await loadArchivedHistory(symbol,f,days)] as const));
      const data=Object.fromEntries(loaded) as Record<string,Bar[]>;
      const counts=Object.values(data).map(x=>x.length);
      if(counts.some(x=>x<60))return {symbol,error:"Not enough archived historical data across all four timeframes.",bars:Object.fromEntries(Object.entries(data).map(([k,v])=>[k,v.length]))};
      const requestedStart=Date.now()-days*86400000;
      const warmupReadyAt=Math.max(...frames.map(f=>(data[f.key]?.[0]?.time||0)+60*f.ms));
      const evaluationStart=Math.max(requestedStart,warmupReadyAt);
      const result=runOne(symbol,data,evaluationStart);
      const newest=Math.min(...frames.map(f=>(data[f.key]?.at(-1)?.time||0)+f.ms));
      const coverageDays=Math.max(0,(newest-evaluationStart)/86400000);
      const coverageComplete=evaluationStart<=requestedStart&&newest>=Date.now()-14400000;
      const coverageWarnings:string[]=[];
      if(evaluationStart>requestedStart)coverageWarnings.push("Archived data did not provide the full requested period plus 60-bar warm-up; results begin later.");
      if(newest<Date.now()-14400000)coverageWarnings.push("The newest common archived candle is over four hours old; check market session and archive freshness.");
      return {...result,requestedCoverageStart:new Date(requestedStart).toISOString(),actualCoverageStart:new Date(evaluationStart).toISOString(),actualCoverageEnd:new Date(newest).toISOString(),coverageDays:+coverageDays.toFixed(2),coverageComplete,coverageWarnings,dataSource:"Mktradehome market_candle_archive (originally collected from BiQuote rolling candles)"};
    }));
    return reply({
      success:true,engine:"mktradehome-technical-engine",engineVersion:"1.0.0",
      testMode:"archived OHLC replay only — no orders, approvals, alerts or database writes",
      requestedDays:days,generatedAt:new Date().toISOString(),
      assumptions:["Signals are evaluated only after a 15M candle closes using the same shared indicator and candidate builder as the live monitor.", "4H, 1H and 15M must explicitly confirm the same direction; 5M may confirm or remain WAIT but may not oppose.","Entry is the 15M close; simulation begins on the next 15M candle.","The full position exits at TP1 (2R), matching the MT5 approval queue; TP2 is reference-only.","If stop and a target are both touched in one candle, stop is assumed first.","If TP1 and TP2 occur in the same candle, only TP1 is credited (conservative).","Trades still open at the end of available history are counted separately and excluded from performance metrics.","Archived OHLC history is mid-price only; spread, commission, swap, slippage and broker execution differences are not included.","Only periods with stored archived candles and sufficient indicator warm-up are evaluated; actual coverage and incomplete periods are reported per market.","Quality score is not treated as win probability."],
      results
    });
  }catch(e){return reply({error:e instanceof Error?e.message:"Backtest failed safely."},500);}
});
