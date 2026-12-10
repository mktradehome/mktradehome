import { analyseStructure, combineStructure, confirmedPivots, type Candle, type Structure } from "../_shared/market-structure.ts";
function assert(ok:boolean,message:string){if(!ok)throw new Error(message);}
Deno.test("confirmed swing pivots use right-side confirmation",()=>{
 const values=[10,11,13,11,10,12,14,12,11,13,15,13,12,14,16,14,13,15,17,15,14,16,18,16,15,17,19,17,16,18,20,18,17,19,21,19,18,20,22,20,19,21,23,21,20,22,24,22,21,23,25,23,22,24,26,24,23,25,27,25];
 const candles:Candle[]=values.map((v,i)=>({open:v,high:v+.5,low:v-.5,close:v,time:i*300000}));
 const pivots=confirmedPivots(candles);
 assert(pivots.highs.length>0,"expected confirmed swing highs");
 assert(pivots.lows.length>0,"expected confirmed swing lows");
});
Deno.test("stale candles fail closed",()=>{
 const candles:Candle[]=Array.from({length:70},(_,i)=>({open:100+i*.01,high:101+i*.01,low:99+i*.01,close:100+i*.01,time:i*900000}));
 const result=analyseStructure(candles,"15M",candles[candles.length-1].time+900000+10*900000,900000);
 assert(result.status==="STALE","stale candles must not be used");
});
Deno.test("missing higher timeframe blocks shadow confirmation",()=>{
 const result=combineStructure({"4H":{timeframe:"4H",status:"STALE",bias:"UNKNOWN",lastClose:null,atr:null,lastSwingHigh:null,lastSwingLow:null,breakOfStructure:null,liquiditySweep:null,retest:null,details:[]}});
 assert(result.state==="WAIT_DATA"&&result.direction==="WAIT","missing 4H data must force WAIT");
});
