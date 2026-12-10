export type Candle = { open:number; high:number; low:number; close:number; time:number };
export type Pivot = { index:number; time:number; price:number };
export type Structure = {
  timeframe:string; status:"READY"|"STALE"|"INSUFFICIENT_DATA";
  bias:"BULLISH"|"BEARISH"|"RANGE"|"UNKNOWN";
  lastClose:number|null; atr:number|null; lastSwingHigh:Pivot|null; lastSwingLow:Pivot|null;
  breakOfStructure:"BULLISH"|"BEARISH"|null; liquiditySweep:"BUY_SIDE"|"SELL_SIDE"|null;
  retest:"BULLISH"|"BEARISH"|null; details:string[];
};
export function trueRange(c:Candle,prevClose:number){return Math.max(c.high-c.low,Math.abs(c.high-prevClose),Math.abs(c.low-prevClose));}
export function averageAtr(candles:Candle[],period=14){
 if(candles.length<period+1)return null;
 const values:number[]=[];
 for(let i=candles.length-period;i<candles.length;i++)values.push(trueRange(candles[i],candles[i-1].close));
 const a=values.reduce((x,y)=>x+y,0)/values.length;
 return Number.isFinite(a)&&a>0?a:null;
}
export function confirmedPivots(candles:Candle[],left=2,right=2){
 const highs:Pivot[]=[],lows:Pivot[]=[];
 for(let i=left;i<candles.length-right;i++){
  const c=candles[i],before=candles.slice(i-left,i),after=candles.slice(i+1,i+right+1);
  if(before.every(x=>c.high>x.high)&&after.every(x=>c.high>=x.high))highs.push({index:i,time:c.time,price:c.high});
  if(before.every(x=>c.low<x.low)&&after.every(x=>c.low<=x.low))lows.push({index:i,time:c.time,price:c.low});
 }
 return {highs,lows};
}
export function analyseStructure(input:Candle[],timeframe:string,now:number,periodMs:number):Structure{
 const empty=(status:"STALE"|"INSUFFICIENT_DATA",details:string[]):Structure=>({timeframe,status,bias:"UNKNOWN",lastClose:null,atr:null,lastSwingHigh:null,lastSwingLow:null,breakOfStructure:null,liquiditySweep:null,retest:null,details});
 const candles=input.filter(c=>[c.open,c.high,c.low,c.close,c.time].every(Number.isFinite)&&c.open>0&&c.low>0&&c.high>=Math.max(c.open,c.close)&&c.low<=Math.min(c.open,c.close)&&c.time+periodMs<=now+1000).sort((a,b)=>a.time-b.time);
 const unique=candles.filter((c,i)=>i===0||c.time>candles[i-1].time);
 if(unique.length<60)return empty("INSUFFICIENT_DATA",["Need at least 60 valid completed candles."]);
 const last=unique[unique.length-1],age=now-(last.time+periodMs);
 if(age>periodMs*1.5||age< -1000)return empty("STALE",[`Latest completed ${timeframe} candle is stale or timestamp-invalid.`]);
 const atr=averageAtr(unique);
 const {highs,lows}=confirmedPivots(unique);
 if(highs.length<2||lows.length<2||!atr)return empty("INSUFFICIENT_DATA",["Not enough confirmed swing points or ATR data."]);
 const h1=highs[highs.length-1],h0=highs[highs.length-2],l1=lows[lows.length-1],l0=lows[lows.length-2];
 const hh=h1.price>h0.price,hl=l1.price>l0.price,lh=h1.price<h0.price,ll=l1.price<l0.price;
 const bias=hh&&hl?"BULLISH":lh&&ll?"BEARISH":"RANGE";
 const current=unique[unique.length-1],prior=unique[unique.length-2];
 const breakOfStructure=current.close>h1.price?"BULLISH":current.close<l1.price?"BEARISH":null;
 const liquiditySweep=current.high>h1.price&&current.close<h1.price?"BUY_SIDE":
  current.low<l1.price&&current.close>l1.price?"SELL_SIDE":null;
 let retest:null|"BULLISH"|"BEARISH"=null;
 const recent=unique.slice(-9,-1);
 const bullBreak=recent.findIndex(c=>c.close>h1.price);
 const bearBreak=recent.findIndex(c=>c.close<l1.price);
 const tolerance=atr*.20;
 if(bullBreak>=0&&current.low<=h1.price+tolerance&&current.close>h1.price)retest="BULLISH";
 if(bearBreak>=0&&current.high>=l1.price-tolerance&&current.close<l1.price)retest="BEARISH";
 const details=[`Confirmed swing sequence: ${hh?"higher high":lh?"lower high":"mixed highs"} / ${hl?"higher low":ll?"lower low":"mixed lows"}.`];
 if(breakOfStructure)details.push(`Latest completed candle closed through the last confirmed swing: ${breakOfStructure} break of structure.`);
 if(liquiditySweep)details.push(`Wick crossed the prior swing and closed back inside: ${liquiditySweep} liquidity sweep.`);
 if(retest)details.push(`Break-and-retest condition detected: ${retest}.`);
 if(!breakOfStructure&&!liquiditySweep&&!retest)details.push("No fresh structure trigger on the latest completed candle.");
 return {timeframe,status:"READY",bias,lastClose:current.close,atr,lastSwingHigh:h1,lastSwingLow:l1,breakOfStructure,liquiditySweep,retest,details};
}
export function combineStructure(frames:Record<string,Structure>){
 const required=["4H","1H","15M","5M"],missing=required.filter(k=>!frames[k]||frames[k].status!=="READY");
 if(missing.length)return {state:"WAIT_DATA",direction:"WAIT",reason:"Required completed candle data is missing or stale: "+missing.join(", "),confluence:0};
 const score=(s:Structure)=>s.bias==="BULLISH"?1:s.bias==="BEARISH"?-1:0;
 const weighted=score(frames["4H"])*3+score(frames["1H"])*3+score(frames["15M"])*2+score(frames["5M"]);
 const direction=weighted>=5?"BUY":weighted<=-5?"SELL":"WAIT";
 const htf=score(frames["4H"])+score(frames["1H"]);
 const trigger=direction==="BUY"?(frames["15M"].breakOfStructure==="BULLISH"||frames["15M"].retest==="BULLISH"||frames["5M"].retest==="BULLISH"):
  direction==="SELL"?(frames["15M"].breakOfStructure==="BEARISH"||frames["15M"].retest==="BEARISH"||frames["5M"].retest==="BEARISH"):false;
 const aligned=direction==="BUY"?htf>0:direction==="SELL"?htf<0:false;
 const state=direction==="WAIT"?"NO_ALIGNMENT":!aligned?"HTF_CONFLICT":!trigger?"WATCH_ONLY":"STRUCTURE_CONFIRMED_SHADOW";
 return {state,direction,reason:state==="STRUCTURE_CONFIRMED_SHADOW"?"Higher-timeframe structure aligns and a lower-timeframe break/retest trigger is present. Shadow observation only; no entry, stop or profit target is authorized.":state==="WATCH_ONLY"?"Directional structure exists, but no confirmed 15M/5M break-and-retest trigger.":state==="HTF_CONFLICT"?"Lower-timeframe direction conflicts with 4H/1H structure.":"Structure is mixed or lacks directional confluence.",confluence:Math.abs(weighted),trigger,aligned};
}
