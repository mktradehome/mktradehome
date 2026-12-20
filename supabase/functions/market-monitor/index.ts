import { createClient } from "npm:@supabase/supabase-js@2";
import { candidateValidationReason } from "./candidate-geometry.ts";
import { timeframeConfirmationReason } from "../_shared/timeframe-confirmation.ts";
import { classifyValidatedSignal } from "./signal-classification.ts";
import {
  analyseTimeframe,
  buildCandidate,
  normalizeCandles,
  scoreTimeframe,
  type Candidate,
  type Candle,
  type Indicators,
  type Side,
  type Timeframe,
} from "../_shared/technical-engine.ts";
export type { Candidate, Candle, Indicators, Side, Timeframe } from "../_shared/technical-engine.ts";
const PERIOD_MS: Record<Timeframe,number> = {
  "5M":5*60_000,"15M":15*60_000,"1H":60*60_000,"4H":4*60*60_000
};
const finite=(n:number)=>Number.isFinite(n)&&n>0;

function diagnoseCandidate(frames: Record<Timeframe, Indicators>, quote: {bid:number;ask:number;stale:boolean;marketState:string;quoteAgeSeconds:number}): string {
  const price=(quote.bid+quote.ask)/2;
  if(!finite(quote.bid)||!finite(quote.ask)||quote.ask<quote.bid||quote.stale!==false||quote.marketState.toLowerCase()!=="open"||!Number.isFinite(quote.quoteAgeSeconds)||quote.quoteAgeSeconds<0||quote.quoteAgeSeconds>30) return "QUOTE_BLOCK: quote is stale, invalid, closed or older than 30 seconds.";
  const h1=frames["1H"], h4=frames["4H"], m15=frames["15M"], m5=frames["5M"];
  const h1Score=scoreTimeframe(h1), h4Score=scoreTimeframe(h4), m15Score=scoreTimeframe(m15), m5Score=scoreTimeframe(m5);
  const side:"BUY"|"SELL"| "WAIT" = h1.ema20>h1.ema50?"BUY":h1.ema20<h1.ema50?"SELL":"WAIT";
  if(side==="WAIT") return "NO_1H_DIRECTION: 1H EMA20 and EMA50 are flat/equal; no directional bias.";
  const timeframeReason=timeframeConfirmationReason(side,frames);
  if(timeframeReason) return "TIMEFRAME_CONFIRMATION: "+timeframeReason;
  if((side==="BUY"&&h1Score<12)||(side==="SELL"&&h1Score>-12)) return "WEAK_1H_BIAS: 1H EMA structure and directional momentum do not agree strongly enough for "+side+" (score "+h1Score+").";
  const opposite=(score:number)=>side==="BUY"?score:-score;
  if(opposite(h4Score)<-30) return "4H_CONFLICT: 4H strongly opposes the 1H "+side+" bias (score "+h4Score+").";
  const aligned=side==="BUY"?m15.ema20>=m15.ema50:m15.ema20<=m15.ema50;
  if(!aligned||opposite(m15Score)<-25) return "15M_SETUP_PENDING: 1H "+side+" bias exists, but 15M structure/momentum has not confirmed (15M score "+m15Score+").";
  if(opposite(m5Score)<-40) return "5M_ENTRY_CONFLICT: 5M strongly opposes the "+side+" bias (score "+m5Score+").";
  if(!finite(m15.atr14)||!finite(m5.atr14)) return "ATR_INVALID: required volatility data is missing.";
  if(Math.abs(price-m15.close)>m15.atr14*.75) return "ENTRY_TOO_EXTENDED: current quote is more than 0.75 of 15M ATR from the reference close.";
  const risk=Math.max(m15.atr14*1.5,m5.atr14*2,(quote.ask-quote.bid)*2.5);
  if(!finite(risk)||risk>=price) return "RISK_INVALID: ATR/spread-based stop distance is invalid.";
  const stopLoss=side==="BUY"?price-risk:price+risk;
  const takeProfit1=side==="BUY"?price+2*risk:price-2*risk;
  const takeProfit2=side==="BUY"?price+3*risk:price-3*risk;
  const validationReason=candidateValidationReason({signal:side,entry:price,stopLoss,takeProfit1,takeProfit2,riskDistance:risk});
  return validationReason ? "FINAL_VALIDATION: "+validationReason : "FINAL_VALIDATION: candidate builder returned null after geometry passed; inspect internal state.";
}


function clamp(n:number,min:number,max:number){return Math.max(min,Math.min(max,n));}
function buildSetupWatch(frames:Record<Timeframe,Indicators>,quote:{bid:number;ask:number;stale:boolean;marketState:string;quoteAgeSeconds:number}){
 const h1=frames["1H"],h4=frames["4H"],m15=frames["15M"],m5=frames["5M"];
 const h1Score=scoreTimeframe(h1),h4Score=scoreTimeframe(h4),m15Score=scoreTimeframe(m15),m5Score=scoreTimeframe(m5);
 const side:"BUY"|"SELL"|null=h1.ema20>h1.ema50&&h1Score>=12?"BUY":h1.ema20<h1.ema50&&h1Score<=-12?"SELL":null;
 if(!side)return {status:"NO_SETUP",direction:null,reason:"No sufficiently strong 1H directional setup yet.",summary:"No developing setup: 1H direction/momentum is not strong enough."};
 const opposite=(score:number)=>side==="BUY"?score:-score;
 if(opposite(h4Score)<-30)return {status:"NO_SETUP",direction:side,reason:"4H strongly conflicts with the 1H direction.",summary:"No developing "+side+" setup: 4H strongly conflicts with 1H."};
 const price=(quote.bid+quote.ask)/2;
 const m15Aligned=side==="BUY"?m15.ema20>=m15.ema50:m15.ema20<=m15.ema50;
 const pullback=opposite(m15Score)<-25;
 const pullbackReversal=pullback&&(side==="SELL"?price<m15.ema50&&m5.close<m5.ema20&&m5.macdHistogram<0:price>m15.ema50&&m5.close>m5.ema20&&m5.macdHistogram>0);
 let reason="";
 if((!m15Aligned||pullback)&&!pullbackReversal)reason=pullback?"15M is still pulling back against the 1H direction; wait for the pullback to stall and 5M momentum to turn back.":"Wait for 15M EMA structure to align with the 1H direction.";
 else if(opposite(m5Score)<-40)reason="15M structure is ready, but 5M momentum still opposes the setup.";
 else if(!finite(m15.atr14)||!finite(m5.atr14))reason="Volatility data is incomplete; no entry can be calculated safely.";
 else if(Math.abs(price-m15.close)>m15.atr14*.75)reason="Setup direction is present, but price is extended; wait for a pullback into the entry zone.";
 else if(quote.stale!==false||quote.marketState.toLowerCase()!=="open"||!Number.isFinite(quote.quoteAgeSeconds)||quote.quoteAgeSeconds>30)reason="Wait for a fresh quote and confirmed open market.";
 else reason="Directional setup is forming; final risk and entry checks are still pending.";
 return {status:"WATCH_"+side,direction:side,reason,summary:"DEVELOPING "+side+" SETUP — "+reason};
}
function buildMarketIntelligence(frames:Record<Timeframe,Indicators>){
 const scores={ "4H":scoreTimeframe(frames["4H"]), "1H":scoreTimeframe(frames["1H"]), "15M":scoreTimeframe(frames["15M"]), "5M":scoreTimeframe(frames["5M"]) };
 const score=Math.round(scores["4H"]*.30+scores["1H"]*.35+scores["15M"]*.25+scores["5M"]*.10);
 const gap=Math.abs(frames["1H"].ema20-frames["1H"].ema50)/Math.max(frames["1H"].atr14,Number.EPSILON);
 let regime:"BULL_TREND"|"BEAR_TREND"|"RANGE"|"TRANSITION"="TRANSITION";
 if(gap<.15&&Math.abs(score)<20)regime="RANGE";
 else if(score>=24&&frames["1H"].ema20>frames["1H"].ema50)regime="BULL_TREND";
 else if(score<=-24&&frames["1H"].ema20<frames["1H"].ema50)regime="BEAR_TREND";
 const bias=score>=15?"BULLISH":score<=-15?"BEARISH":"MIXED";
 const summary=`Market bias ${bias.toLowerCase()} (${score}/100); regime ${regime.toLowerCase().replace("_"," ")}. 4H ${scores["4H"]}, 1H ${scores["1H"]}, 15M ${scores["15M"]}, 5M ${scores["5M"]}. This is market context, not an entry signal.`;
 return {bias,regime,score,summary,timeframes:Object.fromEntries(Object.entries(frames).map(([k,v])=>[k,{signal:v.signal,score:scores[k as Timeframe],close:v.close,ema20:v.ema20,ema50:v.ema50,rsi14:v.rsi14,macdHistogram:v.macdHistogram,atr14:v.atr14,candleAgeSeconds:v.candleAgeSeconds,reason:v.reason}]))};
}

export function validateCandidate(c: Candidate): boolean {
  return candidateValidationReason(c) === null;
}

const headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"content-type,x-monitor-secret","Access-Control-Allow-Methods":"POST,OPTIONS"};
const symbols=["BTCUSD","EURUSD","XAUUSD","USDJPY"];
const DEMO_ACCOUNT="486163696";
const DEMO_SERVER="Exness-MT5Trial10";
const DASHBOARD_USER_ID="eb254614-cc9d-4846-adb6-fd45e5594a96";
const frames:{key:Timeframe;interval:string}[]=[
 {key:"5M",interval:"5m"},{key:"15M",interval:"15m"},{key:"1H",interval:"1h"},{key:"4H",interval:"4h"}
];
const reply=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{...headers,"Content-Type":"application/json"}});
async function getJson(url:string,timeout=12000){
 const r=await fetch(url,{headers:{Accept:"application/json"},signal:AbortSignal.timeout(timeout)});
 if(!r.ok)throw new Error("Provider HTTP "+r.status);
 return await r.json();
}
async function getFrame(symbol:string,frame:{key:Timeframe;interval:string}){
 const p=await getJson(`https://biquote.io/api/${encodeURIComponent(symbol)}/ohlc?interval=${frame.interval}&limit=240`);
 if(!Array.isArray(p)){
  if(p.symbol && String(p.symbol).toUpperCase()!==symbol.toUpperCase()) throw new Error(`DATA_SYMBOL_MISMATCH:${frame.key} returned ${p.symbol}, expected ${symbol}`);
  if(p.interval && String(p.interval).toLowerCase()!==frame.interval.toLowerCase()) throw new Error(`DATA_TIMEFRAME_MISMATCH:${frame.key} request ${frame.interval}, provider returned ${p.interval}`);
 }
 const raw=Array.isArray(p)?p:(p.bars||p.data||p.candles||[]);
 if(!Array.isArray(raw)||raw.length===0) throw new Error(`DATA_EMPTY:${symbol} ${frame.key} returned no candle array`);
 const candles=normalizeCandles(raw,frame.key);
 const steps=candles.slice(1).map((c,i)=>c.time-candles[i].time).filter(n=>Number.isFinite(n)&&n>0).sort((a,b)=>a-b);
 const medianStep=steps.length?steps[Math.floor(steps.length/2)]:0;
 const expected=PERIOD_MS[frame.key];
 if(!medianStep||medianStep<expected*.8||medianStep>expected*1.2) throw new Error(`DATA_CADENCE_MISMATCH:${symbol} ${frame.key} expected about ${expected/1000}s bars, median spacing ${medianStep/1000}s`);
 console.log("MKTRADEHOME_CANDLE_AUDIT",JSON.stringify({symbol,requested:frame.interval,returned:Array.isArray(p)?"array":p.interval||"unspecified",bars:candles.length,medianStepSeconds:medianStep/1000,lastOpenTime:new Date(candles[candles.length-1].time).toISOString(),lastClose:candles[candles.length-1].close}));
 return candles;
}
async function archiveCompletedCandles(db:any,symbol:string,sets:Candle[][]){
 const rows:any[]=[];
 for(let i=0;i<frames.length;i++){
  const frame=frames[i],candles=sets[i];
  const {data:last,error}=await db.from("market_candle_archive")
   .select("candle_time").eq("symbol",symbol).eq("timeframe",frame.key)
   .order("candle_time",{ascending:false}).limit(1).maybeSingle();
  if(error)throw new Error("Archive latest-candle lookup failed for "+symbol+" "+frame.key+": "+error.message);
  const lastTime=last?.candle_time?Date.parse(last.candle_time):0;
  if(last?.candle_time&&!Number.isFinite(lastTime))throw new Error("Invalid archive timestamp for "+symbol+" "+frame.key);
  for(const c of candles)if(c.time>lastTime)rows.push({
   symbol,timeframe:frame.key,candle_time:new Date(c.time).toISOString(),
   open:c.open,high:c.high,low:c.low,close:c.close,source:"biquote.io"
  });
 }
 if(rows.length){
  const {error}=await db.from("market_candle_archive").upsert(rows,{
   onConflict:"symbol,timeframe,candle_time",ignoreDuplicates:true
  });
  if(error)throw new Error("Candle archive upsert failed for "+symbol+": "+error.message);
 }
 return rows.length;
}
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers});
 if(req.method!=="POST")return reply({error:"POST required"},405);
 try{
  const secret=Deno.env.get("MARKET_MONITOR_SECRET");
  if(!secret||req.headers.get("x-monitor-secret")!==secret)return reply({error:"Unauthorized"},401);
  const url=Deno.env.get("SUPABASE_URL"),key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!url||!key)return reply({error:"Missing Supabase configuration"},500);
  const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  const qdata=await getJson("https://biquote.io/api/latest?symbols=BTCUSD&symbols=EURUSD&symbols=XAUUSD&symbols=USDJPY");
  const quotes=qdata.data||qdata.quotes||qdata,results:any[]=[];
  for(const symbol of symbols){
   try{
    const q=quotes[symbol],bid=Number(q?.bid),ask=Number(q?.ask),age=Number(q?.quoteAgeSeconds);
    const quote={bid,ask,stale:q?.stale,marketState:symbol==="BTCUSD"?"open":String(q?.marketState||"").toLowerCase(),quoteAgeSeconds:age};
    console.log("MKTRADEHOME_QUOTE_STATUS",JSON.stringify({symbol,providerSymbol:q?.symbol||null,bidPresent:Number.isFinite(bid)&&bid>0,askPresent:Number.isFinite(ask)&&ask>=bid,marketState:quote.marketState,stale:quote.stale,quoteAgeSeconds:age,providerTimestamp:q?.timestamp||q?.lastQuoteAt||null,source:q?.source||null}));
    // Persist each genuine provider quote so the dashboard history is based on
    // observed data, not synthetic or backfilled prices.
    if(q && Number.isFinite(bid) && Number.isFinite(ask) && bid>0 && ask>=bid &&
       Number.isFinite(age) && age>=0 && age<=300 && quote.stale===false &&
       quote.marketState==="open"){
      const observedAt=new Date(Date.now()-age*1000).toISOString();
      const capturedAt=new Date().toISOString();
      const {error:quoteArchiveError}=await db.from("market_quote_archive").upsert({
        symbol,observed_at:observedAt,bid,ask,spread:ask-bid,
        quote_age_seconds:age,market_state:quote.marketState,stale:false,
        timestamp_source:"derived_from_provider_quote_age",source:"biquote.io",
        captured_at:capturedAt
      },{onConflict:"symbol,observed_at"});
      if(quoteArchiveError) console.error("MKTRADEHOME_QUOTE_ARCHIVE_ERROR",symbol,quoteArchiveError.message);
    }
    // Preserve newly completed candles on every scheduled scan, even if the quote is stale.
    const sets=await Promise.all(frames.map(f=>getFrame(symbol,f)));
    try{
     const archived=await archiveCompletedCandles(db,symbol,sets);
     if(archived)console.log("MKTRADEHOME_CANDLES_ARCHIVED",JSON.stringify({symbol,rows:archived}));
    }catch(archiveError){
     console.error("MKTRADEHOME_CANDLE_ARCHIVE_ERROR",symbol,archiveError instanceof Error?archiveError.message:"archive failed");
    }
    if(!q||quote.stale!==false||quote.marketState!=="open"||!Number.isFinite(age)||age<0||age>30||!Number.isFinite(bid)||!Number.isFinite(ask)||bid<=0||ask<bid){
     const reason=!q?"QUOTE_MISSING: provider returned no quote for "+symbol+".":quote.marketState!=="open"?"MARKET_CLOSED: "+symbol+" is not confirmed open; last quote age "+(Number.isFinite(age)?age:"unknown")+" seconds.":quote.stale!==false||!Number.isFinite(age)||age<0||age>30?"QUOTE_STALE: "+symbol+" quote is stale or older than 30 seconds (age "+(Number.isFinite(age)?age:"unknown")+" seconds).":"QUOTE_INVALID: "+symbol+" bid/ask is missing or invalid.";
     results.push({symbol,signal:"WAIT",reason,quoteAgeSeconds:age,marketState:quote.marketState});continue;
    }
    const tf={} as Record<Timeframe,ReturnType<typeof analyseTimeframe>>;
    for(let i=0;i<frames.length;i++)tf[frames[i].key]=analyseTimeframe(sets[i],frames[i].key);
    const intelligence=buildMarketIntelligence(tf);
    const setupWatch=buildSetupWatch(tf,quote);
    intelligence.summary += " "+setupWatch.summary;
    const {error:intelligenceError}=await db.from("market_analysis_snapshots").upsert({
     user_id:DASHBOARD_USER_ID,symbol,bias:intelligence.bias,regime:intelligence.regime,
     score:intelligence.score,summary:intelligence.summary,timeframes:intelligence.timeframes,
     quote_age_seconds:age,source:"mktradehome-independent-market-intelligence",updated_at:new Date().toISOString()
    },{onConflict:"user_id,symbol"});
    if(intelligenceError)console.error("MKTRADEHOME_INTELLIGENCE_SAVE_ERROR",symbol,intelligenceError.message);
    const candidate=buildCandidate(tf,quote);
    if(!candidate||!validateCandidate(candidate)){
     const rejectionReason=diagnoseCandidate(tf,quote);
     const {error:diagnosticSaveError}=await db.from("market_analysis_snapshots").update({
      summary:intelligence.summary+" ENGINE DECISION: "+rejectionReason,
      updated_at:new Date().toISOString()
     }).eq("user_id",DASHBOARD_USER_ID).eq("symbol",symbol);
     if(diagnosticSaveError)console.error("MKTRADEHOME_DIAGNOSTIC_SAVE_ERROR",symbol,diagnosticSaveError.message);
     results.push({symbol,signal:"WAIT",reason:rejectionReason,setupWatch,timeframes:tf,intelligence,
      intelligenceSaved:!intelligenceError,diagnosticSaved:!diagnosticSaveError});continue;
    }
    const qualityFrame = (frame: Indicators) => ({
     emaAligned: candidate.signal === "BUY" ? frame.ema20 >= frame.ema50 : frame.ema20 <= frame.ema50,
     directionalScore: scoreTimeframe(frame)
    });
    const classification = classifyValidatedSignal({
     side: candidate.signal,
     hardGatesPassed: true,
     frames: {
      "4H": qualityFrame(tf["4H"]),
      "1H": qualityFrame(tf["1H"]),
      "15M": qualityFrame(tf["15M"]),
      "5M": qualityFrame(tf["5M"])
     }
    });
    if (classification.label === "WAIT") throw new Error("Validated candidate could not be safely classified.");
    const {data:prev,error:prevError}=await db.from("market_signal_state").select("last_signal,updated_at").eq("symbol",symbol).maybeSingle();
    if(prevError)throw prevError;
    const ageMs=prev?.updated_at?Date.now()-Date.parse(prev.updated_at):Infinity;
    if(prev?.last_signal===candidate.signal&&ageMs>=0&&ageMs<600000){
     results.push({symbol,signal:candidate.signal,setupWatch,duplicateSuppressed:true});continue;
    }
    const {data:queueRows,error:activeError}=await db.from("mt5_trade_queue").select("id,status,expires_at").eq("account_number",DEMO_ACCOUNT).eq("account_server",DEMO_SERVER).eq("symbol",symbol).in("status",["approved","executing"]);
    if(activeError)throw activeError;
    const active=(queueRows||[]).some((row:any)=>row.status==="executing"||(row.status==="approved"&&row.expires_at&&Date.parse(row.expires_at)>Date.now()));
    if(active){results.push({symbol,signal:candidate.signal,setupWatch,duplicateSuppressed:true,reason:"An approval or execution is already active."});continue;}
    const created=new Date().toISOString();
    const proof={
     source:"mktradehome-technical-engine",engineVersion:"1.0.0",engineVerified:true,
     verificationStatus:"PASSED",gptVerified:false,fallbackVerified:false,
     checkedAt:created,expiresAt:new Date(Date.now()+600000).toISOString(),
     qualityScore:candidate.qualityScore,qualityScoreIsWinProbability:false,
     signalClass:classification.label,displayLabel:classification.displayLabel,classificationReason:classification.reason,
     explanation:candidate.explanation,risk_note:"Rule-based analysis is not a guarantee. Check the live chart before manual Demo approval.",
     timeframes:tf,quote:{bid,ask,price:candidate.entry,quoteAgeSeconds:age,marketState:quote.marketState}
    };
    const message=[
     "📊 MKTRADEHOME TECHNICAL SIGNAL","",
     "UNAPPROVED CANDIDATE — MANUAL REVIEW REQUIRED",
     classification.displayLabel,
     symbol+" · "+candidate.signal,
     "Entry: "+candidate.entry,"Stop Loss: "+candidate.stopLoss,
     "TP1 (1:2): "+candidate.takeProfit1,"TP2 (1:3): "+candidate.takeProfit2,
     "Rule quality score: "+candidate.qualityScore+"/100 (not win probability)",
     "Engine: independent technical rules — no GPT API",
     "Expires in 10 minutes. Review the live chart before deciding.",
     "This alert does not approve or place a trade. Manual Approval Centre review is required."
    ].join("\n");
    const errors:string[]=[];
    const {data:row,error:saveError}=await db.from("trade_signals").insert({
     user_id:DASHBOARD_USER_ID,symbol,signal:candidate.signal,entry_price:candidate.entry,
     stop_loss:candidate.stopLoss,take_profit_1:candidate.takeProfit1,take_profit_2:candidate.takeProfit2,
     confidence:candidate.qualityScore,analysis:JSON.stringify(proof)
    }).select("id").single();
    if(saveError||!row)throw new Error("Signal save failed: "+(saveError?.message||"no row returned"));
    const {error:alertError}=await db.from("trade_alerts").insert({
     user_id:DASHBOARD_USER_ID,symbol,alert_type:candidate.signal,message
    });
    if(alertError)errors.push("In-app alert: "+alertError.message);
    // Deliver verified signal notifications immediately; this is an alert only.
    // It does not create an approval, queue item, or execute a trade.
    let telegramDelivered=false;
    try {
     const botToken=Deno.env.get("TELEGRAM_BOT_TOKEN");
     if(!botToken) throw new Error("TELEGRAM_BOT_TOKEN is not configured.");
     const {data:telegramUser,error:telegramUserError}=await db.from("telegram_users").select("chat_id").eq("user_id",DASHBOARD_USER_ID).maybeSingle();
     if(telegramUserError) throw telegramUserError;
     if(!telegramUser?.chat_id) throw new Error("Telegram is not connected for this dashboard user.");
     const telegramResponse=await fetch("https://api.telegram.org/bot"+botToken+"/sendMessage",{
      method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({chat_id:telegramUser.chat_id,text:message}),
      signal:AbortSignal.timeout(10000)
     });
     const telegramResult=await telegramResponse.json();
     if(!telegramResponse.ok||!telegramResult.ok) throw new Error(telegramResult.description||"Telegram delivery failed.");
     telegramDelivered=true;
    }catch(notificationError){
     errors.push("Telegram notification: "+(notificationError instanceof Error?notificationError.message:"delivery failed"));
    }
    const {error:stateError}=await db.from("market_signal_state").upsert({symbol,last_signal:candidate.signal,updated_at:created});
    if(stateError)errors.push("State: "+stateError.message);
    results.push({symbol,signal:candidate.signal,signalClass:classification.label,displayLabel:classification.displayLabel,status:"Independent candidate saved for manual Demo review. Alert delivery attempted immediately; no approval or trade was created.",candidateId:row.id,inAppAlert:!alertError,telegramDelivered,expiresInMinutes:10,qualityScore:candidate.qualityScore,intelligence,intelligenceSaved:!intelligenceError,errors});
   }catch(e){results.push({symbol,signal:"WAIT",reason:e instanceof Error?e.message:"Analysis failed safely."});}
  }
  console.log("MKTRADEHOME_SCAN", JSON.stringify(results.map((r:any) => {
    const detail:any = {symbol:r.symbol, signal:r.signal, reason:r.reason||r.status||"", quoteAgeSeconds:r.quoteAgeSeconds};
    if (r.candidateId !== undefined) {
      detail.candidateId = r.candidateId;
      detail.qualityScore = r.qualityScore;
      detail.signalClass = r.signalClass;
      detail.displayLabel = r.displayLabel;
      detail.inAppAlertSaved = r.inAppAlert;
      detail.telegramDelivered = r.telegramDelivered;
      detail.notificationErrors = (r.errors||[]).filter((message:string) => /notification|alert/i.test(message));
    }
    if (r.timeframes) detail.timeframes = Object.fromEntries(Object.entries(r.timeframes).map(([k,v]:any) => [k, {
      signal:v.signal, close:v.close, ema20:v.ema20, ema50:v.ema50, rsi14:v.rsi14,
      macdHistogram:v.macdHistogram, atr14:v.atr14, bars:v.bars,
      candleAgeSeconds:v.candleAgeSeconds, reason:v.reason
    }]));
    return detail;
  })));
  return reply({success:true,engine:"mktradehome-technical-engine",gptUsed:false,results});
 }catch(e){return reply({error:e instanceof Error?e.message:"Monitor error"},500);}
});
