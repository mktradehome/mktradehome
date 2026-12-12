import { resolveSingleTargetExit } from "./backtest-exit.ts";
function assert(value:unknown,message="Assertion failed"){if(!value)throw new Error(message);}
Deno.test("closes a BUY at full TP1 for +2R",()=>{
 const r=resolveSingleTargetExit("BUY",100,99,102,1,[{high:101,low:99.5},{high:102.2,low:101}],0);
 assert(r.closed&&r.reason==="TP1"&&r.r===2);
});
Deno.test("closes a SELL at full TP1 for +2R",()=>{
 const r=resolveSingleTargetExit("SELL",100,101,98,1,[{high:100.5,low:99},{high:99,low:97.8}],0);
 assert(r.closed&&r.reason==="TP1"&&r.r===2);
});
Deno.test("assumes stop first if stop and TP1 are touched in the same OHLC bar",()=>{
 const r=resolveSingleTargetExit("BUY",100,99,102,1,[{high:103,low:98.5}],0);
 assert(r.closed&&r.reason==="SL"&&r.r===-1);
});
Deno.test("leaves a trade open at history end instead of inventing a time exit",()=>{
 const r=resolveSingleTargetExit("BUY",100,99,102,1,[{high:101,low:99.5}],0);
 assert(!r.closed&&r.reason==="OPEN_AT_END"&&r.r===null);
});
