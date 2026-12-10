import { analyseStructure, combineStructure, type Candle } from "./_shared/market-structure.ts";
const headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type, x-monitor-secret","Access-Control-Allow-Methods":"POST,OPTIONS"};
const symbols=["BTCUSD","EURUSD","XAUUSD","USDJPY"];
const frames=[{key:"5M",ms:300000},{key:"15M",ms:900000},{key:"1H",ms:3600000},{key:"4H",ms:14400000}];
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...headers,"Content-Type":"application/json"}});
function serviceKey(){const old=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");if(old)return old;const raw=Deno.env.get("SUPABASE_SECRET_KEYS");if(raw){try{return JSON.parse(raw).default||"";}catch{}}return "";}
async function readCandles(symbol:string,tf:string,key:string){
 const base=Deno.env.get("SUPABASE_URL");if(!base)throw new Error("SUPABASE_URL missing");
 const url=base+"/rest/v1/market_candle_archive?symbol=eq."+encodeURIComponent(symbol)+"&timeframe=eq."+encodeURIComponent(tf)+"&select=candle_time,open,high,low,close&order=candle_time.desc&limit=180";
 const r=await fetch(url,{headers:key.startsWith("sb_secret_")?{apikey:key,Accept:"application/json"}:{apikey:key,Authorization:"Bearer "+key,Accept:"application/json"},signal:AbortSignal.timeout(12000)});
 const body=await r.text();if(!r.ok)throw new Error("Archive read failed "+r.status+": "+body.slice(0,200));
 const rows=JSON.parse(body);
 return (Array.isArray(rows)?rows:[]).map((x:any)=>({time:Date.parse(x.candle_time),open:Number(x.open),high:Number(x.high),low:Number(x.low),close:Number(x.close)} as Candle)).reverse();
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
   try{const candles=await readCandles(symbol,frame.key,key);timeframes[frame.key]=analyseStructure(candles,frame.key,now,frame.ms);}
   catch(e){timeframes[frame.key]={timeframe:frame.key,status:"INSUFFICIENT_DATA",bias:"UNKNOWN",details:[e instanceof Error?e.message:"Archive read failed"]};}
  }
  const combined=combineStructure(timeframes);
  results.push({symbol,...combined,timeframes,shadowOnly:true});
 }
 return json({success:true,engine:"Mktradehome Market Structure Shadow v1",generatedAt:new Date(now).toISOString(),source:"completed archived OHLC candles",method:"confirmed 2-left/2-right swing pivots; HH/HL and LH/LL structure; close-confirmed BOS; wick-reclaim liquidity sweep; ATR-tolerant break/retest; weighted 4H/1H/15M/5M confluence",productionWrites:false,createsApprovals:false,createsQueueItems:false,alerts:false,executesTrades:false,results});
});
