import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { timeframeConfirmationReason } from "../_shared/timeframe-confirmation.ts";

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
type Side = "BUY" | "SELL" | "WAIT";
const reply = (body:unknown,status=200) => new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json"}});
const ema = (v:number[],p:number) => {
  if(v.length<p)return NaN;
  const k=2/(p+1); let x=v[0];
  for(let i=1;i<v.length;i++)x=v[i]*k+x*(1-k);
  return x;
};
function rsi(v:number[],p=14){
  if(v.length<=p)return NaN;
  let g=0,l=0;
  for(let i=1;i<=p;i++){const d=v[i]-v[i-1];if(d>0)g+=d;else l-=d;}
  let ag=g/p,al=l/p;
  for(let i=p+1;i<v.length;i++){const d=v[i]-v[i-1];ag=(ag*(p-1)+Math.max(d,0))/p;al=(al*(p-1)+Math.max(-d,0))/p;}
  if(al===0)return 100;
  return 100-100/(1+ag/al);
}
function atr(b:Bar[],p=14){
  if(b.length<p+1)return NaN;
  let sum=0;
  for(let i=b.length-p;i<b.length;i++){const c=b[i],pr=b[i-1];sum+=Math.max(c.high-c.low,Math.abs(c.high-pr.close),Math.abs(c.low-pr.close));}
  return sum/p;
}
function macd(v:number[]){
  const sample=v.slice(-120), line=ema(sample,12)-ema(sample,26);
  const lines:number[]=[];
  for(let i=26;i<=sample.length;i++){const s=sample.slice(0,i);lines.push(ema(s,12)-ema(s,26));}
  const sig=ema(lines.slice(-60),9);
  return {line,signal:sig,hist:line-sig};
}
function analyse(b:Bar[]):{signal:Side;close:number;atr:number}{
  if(b.length<60)return {signal:"WAIT",close:NaN,atr:NaN};
  const sample=b.slice(-240); const closes=sample.map(x=>x.close), close=closes.at(-1)!;
  const e20=ema(closes.slice(-100),20),e50=ema(closes.slice(-120),50);
  const prev=ema(closes.slice(-101,-1),20),rv=rsi(closes),m=macd(closes),a=atr(sample);
  const buy=close>e20&&e20>e50&&e20>prev&&rv>=52&&rv<=68&&m.hist>0;
  const sell=close<e20&&e20<e50&&e20<prev&&rv>=32&&rv<=48&&m.hist<0;
  return {signal:buy?"BUY":sell?"SELL":"WAIT",close,atr:a};
}
function parseBars(raw:any,period:number):Bar[]{
  const rows=(raw?.bars||raw?.data||raw?.candles||raw||[]);
  if(!Array.isArray(rows))throw new Error("Provider returned an invalid candle list.");
  return rows.filter((x:any)=>x&&!x.isOpen).map((x:any)=>{
    const t=Date.parse(x.openTime??x.time??x.timestamp??x.open_time);
    return {open:Number(x.open),high:Number(x.high),low:Number(x.low),close:Number(x.close),time:t};
  }).filter((x:Bar)=>[x.open,x.high,x.low,x.close,x.time].every(Number.isFinite)&&x.open>0&&x.high>=x.low&&x.high>=Math.max(x.open,x.close)&&x.low<=Math.min(x.open,x.close))
   .sort((a:Bar,b:Bar)=>a.time-b.time).filter((x:Bar,i:number,a:Bar[])=>i===0||x.time>a[i-1].time);
}
async function loadHistory(symbol:string,interval:string,period:number,days:number):Promise<Bar[]>{
  const start=Date.now()-days*86400000; let end=Date.now()+60000;
  let all:Bar[]=[]; let pages=0;
  while(end>start&&pages<16){
    const from=new Date(start).toISOString(),to=new Date(end).toISOString();
    const url=`https://biquote.io/api/${symbol}/ohlc?interval=${interval}&limit=1000&from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;
    const res=await fetch(url,{headers:{Accept:"application/json"},signal:AbortSignal.timeout(18000)});
    if(!res.ok)throw new Error(`${symbol} ${interval} history HTTP ${res.status}`);
    const data=await res.json(); const batch=parseBars(data,period);
    if(!batch.length)break;
    all.push(...batch); pages++;
    const oldest=batch[0].time;
    if(oldest<=start||batch.length<2)break;
    const next=oldest-1;
    if(next>=end)break;
    end=next;
  }
  const unique=new Map<number,Bar>();
  for(const b of all)if(b.time>=start&&b.time<Date.now())unique.set(b.time,b);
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
    tp1HitPct:n?+(trades.filter(x=>x.tp1).length/n*100).toFixed(1):0,
    tp2HitPct:n?+(trades.filter(x=>x.tp2).length/n*100).toFixed(1):0,
  };
}
function runOne(symbol:string,data:Record<string,Bar[]>){
  const m15=data["15M"],m5=data["5M"],h1=data["1H"],h4=data["4H"];
  const allTrades:any[]=[]; let i=0,signals=0,notEnough=0;
  const latest=(bars:Bar[],at:number,period:number)=>{let lo=0,hi=bars.length;while(lo<hi){const mid=(lo+hi)>>1;if(bars[mid].time+period<=at)lo=mid+1;else hi=mid;}return bars.slice(0,lo);};
  while(i<m15.length-1){
    const entryBar=m15[i],at=entryBar.time+900000;
    const f4=analyse(latest(h4,at,14400000)),f1=analyse(latest(h1,at,3600000));
    const f15=analyse(m15.slice(0,i+1)),f5=analyse(latest(m5,at,300000));
    if([f4,f1,f15,f5].some(f=>!Number.isFinite(f.atr))){notEnough++;i++;continue;}
    // Use the same hard timeframe contract as live candidate generation and approval.
    const side=f1.signal;
    if(side==="WAIT"||timeframeConfirmationReason(side,{ "4H":f4,"1H":f1,"15M":f15,"5M":f5 })!==null){i++;continue;}
    const entry=entryBar.close,atr15=f15.atr,atr5=f5.atr;
    if(!Number.isFinite(entry)||entry<=0||Math.abs(entry-f15.close)>atr15*.75){i++;continue;}
    const risk=Math.max(atr15*1.5,atr5*2);
    if(!Number.isFinite(risk)||risk<=0||risk>=entry){i++;continue;}
    signals++;
    const sl=side==="BUY"?entry-risk:entry+risk;
    const tp1=side==="BUY"?entry+2*risk:entry-2*risk;
    const tp2=side==="BUY"?entry+3*risk:entry-3*risk;
    let hit1=false,hit2=false,exitR=0,exitIndex=Math.min(i+96,m15.length-1),exitReason="TIME";
    for(let j=i+1;j<=exitIndex;j++){
      const b=m15[j];
      const stopHit=side==="BUY"?b.low<=sl:b.high>=sl;
      const t1Hit=side==="BUY"?b.high>=tp1:b.low<=tp1;
      const t2Hit=side==="BUY"?b.high>=tp2:b.low<=tp2;
      if(stopHit){exitR=hit1?0.5:-1;exitReason="SL";exitIndex=j;break;}
      if(!hit1&&t1Hit){hit1=true;exitReason="TP1";}
      else if(hit1&&t2Hit){hit2=true;exitR=2.5;exitReason="TP2";exitIndex=j;break;}
      if(j===exitIndex){
        const close=b.close;
        const signed=side==="BUY"?(close-entry)/risk:(entry-close)/risk;
        exitR=hit1?1+0.5*signed:signed;
      }
    }
    allTrades.push({side,entryTime:new Date(at).toISOString(),entry:+entry.toPrecision(9),r:+exitR.toFixed(3),tp1:hit1,tp2:hit2,exit:exitReason,holdingBars:exitIndex-i});
    i=Math.max(i+1,exitIndex);
  }
  return {symbol,bars:{ "5M":m5.length,"15M":m15.length,"1H":h1.length,"4H":h4.length},signalsConsidered:signals,insufficientWarmupBars:notEnough,...stats(allTrades),recentTrades:allTrades.slice(-8)};
}
Deno.serve(async(req:Request)=>{
  if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
  if(req.method!=="POST")return reply({error:"POST required"},405);
  if(!req.headers.get("authorization")?.startsWith("Bearer "))return reply({error:"Sign in required."},401);
  try{
    const body=await req.json().catch(()=>({}));
    const days=Math.min(30,Math.max(7,Number(body.days)||14));
    const results=await Promise.all(symbols.map(async symbol=>{
      const loaded=await Promise.all(frames.map(async f=>[f.key,await loadHistory(symbol,f.interval,f.ms,days)] as const));
      const data=Object.fromEntries(loaded) as Record<string,Bar[]>;
      const counts=Object.values(data).map(x=>x.length);
      if(counts.some(x=>x<60))return {symbol,error:"Not enough historical data across all four timeframes.",bars:Object.fromEntries(Object.entries(data).map(([k,v])=>[k,v.length]))};
      const result=runOne(symbol,data);
      const oldest=Math.max(...Object.values(data).map(v=>v[0]?.time||0));
      const newest=Math.min(...Object.values(data).map(v=>v.at(-1)?.time||0));
      return {...result,actualCoverageStart:new Date(oldest).toISOString(),actualCoverageEnd:new Date(newest).toISOString()};
    }));
    return reply({
      success:true,engine:"mktradehome-technical-engine",engineVersion:"1.0.0",
      testMode:"historical OHLC replay only — no orders, approvals, alerts or database writes",
      requestedDays:days,generatedAt:new Date().toISOString(),
      assumptions:["Signals are evaluated only after a 15M candle closes.","Entry is the 15M close; simulation begins on the next 15M candle.","50% exits at TP1 (2R), remaining 50% at TP2 (3R).","If stop and a target are both touched in one candle, stop is assumed first.","If TP1 and TP2 occur in the same candle, only TP1 is credited (conservative).","Maximum holding time is 24 hours (96 15M candles).","Spread, commission, swap, slippage and broker execution differences are not included.","Quality score is not treated as win probability."],
      results
    });
  }catch(e){return reply({error:e instanceof Error?e.message:"Backtest failed safely."},500);}
});
