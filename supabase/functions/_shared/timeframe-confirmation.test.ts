import { timeframeConfirmationReason } from "./timeframe-confirmation.ts";
function assert(value:unknown,message="Assertion failed"){if(!value)throw new Error(message);}
const confirmed={ "4H":{signal:"BUY"},"1H":{signal:"BUY"},"15M":{signal:"BUY"},"5M":{signal:"WAIT"} };
Deno.test("accepts 4H, 1H and 15M confirmation with neutral 5M",()=>{assert(timeframeConfirmationReason("BUY",confirmed)===null);});
Deno.test("rejects an all-WAIT candidate",()=>{const allWait={ "4H":{signal:"WAIT"},"1H":{signal:"WAIT"},"15M":{signal:"WAIT"},"5M":{signal:"WAIT"} };assert(timeframeConfirmationReason("SELL",allWait)!==null);});
Deno.test("rejects a neutral 15M timeframe",()=>{assert(timeframeConfirmationReason("BUY",{...confirmed,"15M":{signal:"WAIT"}})!==null);});
Deno.test("rejects an opposing 5M timeframe",()=>{assert(timeframeConfirmationReason("BUY",{...confirmed,"5M":{signal:"SELL"}})!==null);});
Deno.test("rejects missing categorical timeframe evidence",()=>{assert(timeframeConfirmationReason("BUY",{...confirmed,"4H":{}})!==null);});
