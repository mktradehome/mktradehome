export type ExitSide = "BUY" | "SELL";
export type SingleTargetExitReason = "SL" | "TP1" | "OPEN_AT_END";
export interface ExitBar { high:number; low:number; }
export interface SingleTargetExit {
  closed:boolean; reason:SingleTargetExitReason; r:number|null; exitIndex:number;
}
export function resolveSingleTargetExit(
  side:ExitSide,entry:number,stopLoss:number,takeProfit1:number,riskDistance:number,
  bars:ExitBar[],startIndex:number,
):SingleTargetExit {
  if(![entry,stopLoss,takeProfit1,riskDistance].every(Number.isFinite)||entry<=0||riskDistance<=0)
    throw new Error("Invalid entry, stop, target or risk distance.");
  const valid=side==="BUY"?stopLoss<entry&&takeProfit1>entry:stopLoss>entry&&takeProfit1<entry;
  if(!valid)throw new Error("Stop and TP1 must be on the correct side of entry.");
  const tolerance=Math.max(1,Math.abs(entry))*1e-10;
  const actualRisk=side==="BUY"?entry-stopLoss:stopLoss-entry;
  if(Math.abs(actualRisk-riskDistance)>tolerance)throw new Error("Stop distance does not match risk distance.");
  for(let i=Math.max(0,startIndex);i<bars.length;i++){
    const bar=bars[i];
    const stopHit=side==="BUY"?bar.low<=stopLoss:bar.high>=stopLoss;
    const targetHit=side==="BUY"?bar.high>=takeProfit1:bar.low<=takeProfit1;
    // Conservative OHLC rule: if both are touched in one bar, assume the stop first.
    if(stopHit)return {closed:true,reason:"SL",r:-1,exitIndex:i};
    if(targetHit)return {closed:true,reason:"TP1",r:2,exitIndex:i};
  }
  return {closed:false,reason:"OPEN_AT_END",r:null,exitIndex:bars.length-1};
}
