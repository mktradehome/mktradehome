import { analyseStructure, combineStructure, type Candle } from "./_shared/market-structure.ts";
const headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type, x-monitor-secret","Access-Control-Allow-Methods":"POST,OPTIONS"};
const symbols=["BTCUSD","EURUSD","XAUUSD","USDJPY"];
const frames=[{key:"5M",ms:300000},{key:"15M",ms:900000},{key:"1H",ms:3600000},{key:"4H",ms:14400000}];
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...headers,"Content-Type":"application/json"}});
function serviceKey(){const old=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");if(old)return old;const raw=Deno.env.get("SUPABASE_SECRET_KEYS");if(raw){try{return JSON.parse(raw).default||"";}catch{}}return "";}
async function readCandles(symbol:string,frame:{key:string;ms:number}){
 const interval=frame.key.toLowerCase();
 const url="https://biquote.io/api/"+encodeURIComponent(symbol)+"/ohlc?interval="+interval+"&limit=240";
 const response=await fetch(url,{headers:{Accept:"application/json"},signal:AbortSignal.timeout(15000)});
 if(!response.ok)throw new Error("Market data provider HTTP "+response.status);
 const payload=await response.json();
 if(!Array.isArray(payload)){
  if(payload.symbol&&String(payload.symbol).toUpperCase()!==symbol)throw new Error("Provider symbol mismatch.");
  if(payload.interval&&String(payload.interval).toLowerCase()!==interval)throw new Error("Provider timeframe mismatch.");
 }
 const raw=Array.isArray(payload)?payload:(payload.bars||payload.data||payload.candles||[]);
 if(!Array.isArray(raw))throw new Error("Provider returned no candle array.");
 const rows=raw.filter((x:any)=>x&&x.isOpen!==true).map((x:any)=>{
  const v=x.time??x.openTime??x.timestamp??x.open_time;
  let t=typeof v==="string"?(Number.isFinite(Number(v))?Number(v):Date.parse(v)):Number(v);
  if(Number.isFinite(t)&&t>0&&t<1e12)t*=1000;
  return {time:t,open:Number(x.open),high:Number(x.high),low:Number(x.low),close:Number(x.close)} as Candle;
 }).filter((c:Candle)=>[c.time,c.open,c.high,c.low,c.close].every(Number.isFinite)&&c.time+frame.ms<=Date.now());
 const unique=rows.sort((a:Candle,b:Candle)=>a.time-b.time).filter((c:Candle,i:number,a:Candle[])=>i===0||c.time>a[i-1].time);
 if(unique.length<60)throw new Error("Fewer than 60 completed candles.");
 for(const c of unique)if(c.open<=0||c.low<=0||c.high<Math.max(c.open,c.close)||c.low>Math.min(c.open,c.close)||c.high<c.low)throw new Error("Invalid OHLC candle.");
 const steps=unique.slice(1).map((c:Candle,i:number)=>c.time-unique[i].time).filter((n:number)=>n>0).sort((a:number,b:number)=>a-b);
 const median=steps[Math.floor(steps.length/2)];
 if(!median||median<frame.ms*.8||median>frame.ms*1.2)throw new Error("Unexpected "+frame.key+" candle cadence.");
 const age=Date.now()-(unique[unique.length-1].time+frame.ms);
 if(age>frame.ms*1.5)throw new Error("Latest completed "+frame.key+" candle is stale.");
 return unique.slice(-180);
}
async function saveSnapshots(rows:any[],key:string){
 const base=Deno.env.get("SUPABASE_URL");if(!base)throw new Error("SUPABASE_URL missing");
 const headers:Record<string,string>={apikey:key,"Content-Type":"application/json",Prefer:"resolution=merge-duplicates,return=minimal"};
 if(!key.startsWith("sb_secret_"))headers.Authorization="Bearer "+key;
 const r=await fetch(base+"/rest/v1/market_structure_shadow_snapshots?on_conflict=generated_at%2Csymbol",{method:"POST",headers,body:JSON.stringify(rows),signal:AbortSignal.timeout(15000)});
 const body=await r.text();if(!r.ok)throw new Error("Snapshot persistence failed "+r.status+": "+body.slice(0,300));
 return rows.length;
}
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers});
 if(req.method!=="POST")return json({error:"POST required"},405);
 const secret=Deno.env.get("MARKET_MONITOR_SECRET");
 if(!secret||req.headers.get("x-monitor-secret")!==secret)return json({error:"Unauthorized"},401);
 const key=serviceKey();if(!key)return json({error:"Supabase service key missing"},500);
 const now=Date.now(),results:any[]=[];
 for(const symbol of symbols){
  const timeframes:any={};
  for(const frame of frames){
   try{const candles=await readCandles(symbol,frame);timeframes[frame.key]=analyseStructure(candles,frame.key,now,frame.ms);}
   catch(e){timeframes[frame.key]={timeframe:frame.key,status:"INSUFFICIENT_DATA",bias:"UNKNOWN",details:[e instanceof Error?e.message:"Archive read failed"]};}
  }
  const combined=combineStructure(timeframes);
  results.push({symbol,...combined,timeframes,shadowOnly:true});
 }
 const generatedAt=new Date(now).toISOString();
 const saved=await saveSnapshots(results.map(r=>({generated_at:generatedAt,symbol:r.symbol,state:r.state,direction:r.direction,engine_version:"market-structure-shadow-v1",result:r})),key);
 return json({success:true,engine:"Mktradehome Market Structure Shadow v1",generatedAt,source:"fresh completed market-data-provider OHLC candles",method:"confirmed 2-left/2-right swing pivots; HH/HL and LH/LL structure; close-confirmed BOS; wick-reclaim liquidity sweep; ATR-tolerant break/retest; weighted 4H/1H/15M/5M confluence",snapshotsSaved:saved,productionWrites:false,createsApprovals:false,createsQueueItems:false,alerts:false,executesTrades:false,results});
});
