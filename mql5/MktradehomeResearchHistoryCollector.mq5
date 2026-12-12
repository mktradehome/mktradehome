#property strict
#property version   "1.03"
#property description "Read-only Mktradehome research history collector. No trading functions."

input string InpFunctionUrl = "https://pjwqyveitncygamaaybi.supabase.co/functions/v1/research-mt5-candle-ingest";
input string InpBridgeSecret = "";
input string InpSymbols = "BTCUSDm,EURUSDm,XAUUSDm,USDJPYm";
input int    InpHistoryDays = 20;
input int    InpBatchSize = 400;
input int    InpTimerSeconds = 300;
input string InpCollectorVersion = "research-mt5-candle-collector-1.0.3";

#define SYMBOL_COUNT 4
#define FRAME_COUNT  4

ENUM_TIMEFRAMES Frames[FRAME_COUNT] = { PERIOD_M5, PERIOD_M15, PERIOD_H1, PERIOD_H4 };
string FrameNames[FRAME_COUNT] = { "M5", "M15", "H1", "H4" };
string Symbols[SYMBOL_COUNT];
datetime LastUploaded[SYMBOL_COUNT][FRAME_COUNT];

string CheckpointKey(const string brokerSymbol, const int frameIndex)
{
   string server = AccountInfoString(ACCOUNT_SERVER);
   StringReplace(server, "-", "_");
   return "MTHR_" + server + "_" + brokerSymbol + "_" + FrameNames[frameIndex];
}

string CanonicalSymbol(const string brokerSymbol)
{
   if(brokerSymbol == "BTCUSDm") return "BTCUSD";
   if(brokerSymbol == "EURUSDm") return "EURUSD";
   if(brokerSymbol == "XAUUSDm") return "XAUUSD";
   if(brokerSymbol == "USDJPYm") return "USDJPY";
   return "";
}

string EscapeJson(const string value)
{
   string out = value;
   StringReplace(out, "\\", "\\\\");
   StringReplace(out, "\"", "\\\"");
   return out;
}

bool SendBatch(const string brokerSymbol,
               const string canonicalSymbol,
               const string timeframe,
               const string candleJson,
               const int count,
               const int serverUtcOffsetSeconds)
{
   if(count <= 0) return true;
   string server = AccountInfoString(ACCOUNT_SERVER);
   string body = "{\"accountServer\":\"" + EscapeJson(server) +
      "\",\"serverUtcOffsetSeconds\":" + IntegerToString(serverUtcOffsetSeconds) +
      ",\"brokerSymbol\":\"" + brokerSymbol +
      "\",\"timeframe\":\"" + timeframe +
      "\",\"collectorVersion\":\"" + EscapeJson(InpCollectorVersion) +
      "\",\"candles\":[" + candleJson + "]}";

   char data[];
   int copied = StringToCharArray(body, data, 0, WHOLE_ARRAY, CP_UTF8);
   if(copied <= 1) return false;
   ArrayResize(data, copied - 1);

   char response[];
   string responseHeaders;
   string headers = "Content-Type: application/json\r\nx-bridge-secret: " + InpBridgeSecret + "\r\n";
   ResetLastError();
   int status = WebRequest("POST", InpFunctionUrl, headers, 20000, data, response, responseHeaders);
   if(status != 200)
   {
      Print("Research collector upload failed. HTTP=", status,
            " terminal_error=", GetLastError(),
            " response=", CharArrayToString(response, 0, -1, CP_UTF8));
      return false;
   }
   Print("Research collector stored ", count, " ", canonicalSymbol, " ", timeframe, " candles.");
   return true;
}

void CollectFrame(const int symbolIndex, const int frameIndex)
{
   string brokerSymbol = Symbols[symbolIndex];
   string canonicalSymbol = CanonicalSymbol(brokerSymbol);
   if(canonicalSymbol == "") return;

   datetime now = TimeCurrent();
   // Exness documents MT4/MT5 trading-server time as GMT+0 (UTC+0).
   // Do not infer this from TimeCurrent()-TimeGMT(): both clocks have
   // second-level resolution and sampling across a second boundary can
   // create a false +/-1 second offset for every historical candle.
   const int serverUtcOffsetSeconds = 0;
   datetime fromTime;
   if(LastUploaded[symbolIndex][frameIndex] > 0)
      fromTime = LastUploaded[symbolIndex][frameIndex] + 1;
   else
      fromTime = now - (InpHistoryDays * 86400);

   MqlRates rates[];
   ArraySetAsSeries(rates, false);
   ResetLastError();
   int copied = CopyRates(brokerSymbol, Frames[frameIndex], fromTime, now, rates);
   if(copied <= 0)
   {
      Print("No MT5 history returned for ", brokerSymbol, " ", FrameNames[frameIndex],
            ". CopyRates=", copied, " error=", GetLastError());
      return;
   }

   // CopyRates can return only the portion currently ready while MT5 continues
   // downloading/building history. Never upload that partial response as complete.
   long synchronized = 0;
   long firstDateRaw = 0;
   long lastBarRaw = 0;
   long barsAvailable = 0;
   bool syncRead = SeriesInfoInteger(brokerSymbol, Frames[frameIndex], SERIES_SYNCHRONIZED, synchronized);
   bool firstDateRead = SeriesInfoInteger(brokerSymbol, Frames[frameIndex], SERIES_FIRSTDATE, firstDateRaw);
   bool lastBarRead = SeriesInfoInteger(brokerSymbol, Frames[frameIndex], SERIES_LASTBAR_DATE, lastBarRaw);
   barsAvailable = Bars(brokerSymbol, Frames[frameIndex]);

   if(!syncRead || synchronized == 0)
   {
      Print("HISTORY_NOT_SYNCHRONIZED: ", brokerSymbol, " ", FrameNames[frameIndex],
            ". CopyRates returned ", copied, " bars; upload paused until MT5 finishes history loading.");
      return;
   }
   if(!firstDateRead || firstDateRaw <= 0 || (datetime)firstDateRaw > fromTime)
   {
      Print("HISTORY_START_NOT_COVERED: ", brokerSymbol, " ", FrameNames[frameIndex],
            ". Requested from ", TimeToString(fromTime, TIME_DATE|TIME_MINUTES),
            "; first available ", (firstDateRaw > 0 ? TimeToString((datetime)firstDateRaw, TIME_DATE|TIME_MINUTES) : "unknown"),
            "; terminal bars=", barsAvailable, ". No upload performed.");
      return;
   }
   // The range copy must reach the terminal's latest bar before any part is uploaded.
   // Otherwise a short/partial response could advance the checkpoint past missing history.
   if(!lastBarRead || lastBarRaw <= 0 || rates[copied - 1].time != (datetime)lastBarRaw)
   {
      Print("HISTORY_RANGE_INCOMPLETE: ", brokerSymbol, " ", FrameNames[frameIndex],
            ". Last copied bar does not match SERIES_LASTBAR_DATE; no upload performed.");
      return;
   }
   for(int i = 1; i < copied; i++)
   {
      if(rates[i].time <= rates[i - 1].time)
      {
         Print("HISTORY_ORDER_INVALID: ", brokerSymbol, " ", FrameNames[frameIndex],
               ". Non-increasing candle timestamps; no upload performed.");
         return;
      }
   }

   int periodSeconds = PeriodSeconds(Frames[frameIndex]);
   int batchCount = 0;
   string batchJson = "";
   datetime batchLastTime = LastUploaded[symbolIndex][frameIndex];

   for(int i = 0; i < copied; i++)
   {
      datetime candleTime = rates[i].time;
      if(candleTime <= LastUploaded[symbolIndex][frameIndex]) continue;
      if(candleTime + periodSeconds > now) continue; // completed bars only

      if(batchCount > 0) batchJson += ",";
      int digits = (int)SymbolInfoInteger(brokerSymbol, SYMBOL_DIGITS);
      batchJson += StringFormat(
         "{\"time\":%I64d,\"open\":%s,\"high\":%s,\"low\":%s,\"close\":%s,\"tickVolume\":%I64d,\"realVolume\":%I64d}",
         (long)candleTime,
         DoubleToString(rates[i].open, digits),
         DoubleToString(rates[i].high, digits),
         DoubleToString(rates[i].low, digits),
         DoubleToString(rates[i].close, digits),
         (long)rates[i].tick_volume,
         (long)rates[i].real_volume
      );
      batchCount++;
      batchLastTime = candleTime;

      if(batchCount >= InpBatchSize)
      {
         if(!SendBatch(brokerSymbol, canonicalSymbol, FrameNames[frameIndex], batchJson, batchCount, serverUtcOffsetSeconds))
            return;
         LastUploaded[symbolIndex][frameIndex] = batchLastTime;
         GlobalVariableSet(CheckpointKey(brokerSymbol, frameIndex), (double)batchLastTime);
         batchCount = 0;
         batchJson = "";
      }
   }

   if(batchCount > 0)
   {
      if(SendBatch(brokerSymbol, canonicalSymbol, FrameNames[frameIndex], batchJson, batchCount, serverUtcOffsetSeconds))
      {
         LastUploaded[symbolIndex][frameIndex] = batchLastTime;
         GlobalVariableSet(CheckpointKey(brokerSymbol, frameIndex), (double)batchLastTime);
      }
   }
}

void CollectAll()
{
   for(int s = 0; s < SYMBOL_COUNT; s++)
      for(int f = 0; f < FRAME_COUNT; f++)
         CollectFrame(s, f);
}

int OnInit()
{
   if(StringLen(InpBridgeSecret) < 16)
   {
      Print("Set the existing private MT5 bridge secret in the EA inputs. Never share it.");
      return INIT_PARAMETERS_INCORRECT;
   }
   if(StringFind(InpFunctionUrl, "https://pjwqyveitncygamaaybi.supabase.co/functions/v1/research-mt5-candle-ingest") != 0)
   {
      Print("Use the official Mktradehome research ingest endpoint.");
      return INIT_PARAMETERS_INCORRECT;
   }
   if(InpHistoryDays < 1 || InpHistoryDays > 60 || InpBatchSize < 1 || InpBatchSize > 500 || InpTimerSeconds < 60)
   {
      Print("HistoryDays must be 1-60, BatchSize 1-500, and TimerSeconds at least 60.");
      return INIT_PARAMETERS_INCORRECT;
   }
   if(AccountInfoString(ACCOUNT_SERVER) != "Exness-MT5Trial10")
   {
      Print("This research collector is demo-only. Attach it to Exness-MT5Trial10.");
      return INIT_FAILED;
   }
   string parts[];
   int n = StringSplit(InpSymbols, StringGetCharacter(",", 0), parts);
   if(n != SYMBOL_COUNT)
   {
      Print("InpSymbols must contain exactly four comma-separated Exness symbols.");
      return INIT_PARAMETERS_INCORRECT;
   }
   for(int i = 0; i < SYMBOL_COUNT; i++)
   {
      StringTrimLeft(parts[i]);
      StringTrimRight(parts[i]);
      if(CanonicalSymbol(parts[i]) == "")
      {
         Print("Unsupported broker symbol: ", parts[i]);
         return INIT_PARAMETERS_INCORRECT;
      }
      Symbols[i] = parts[i];
      if(!SymbolSelect(Symbols[i], true))
      {
         Print("Could not select MT5 symbol ", Symbols[i]);
         return INIT_FAILED;
      }
      for(int f = 0; f < FRAME_COUNT; f++)
      {
         string checkpoint = CheckpointKey(Symbols[i], f);
         LastUploaded[i][f] = GlobalVariableCheck(checkpoint) ? (datetime)GlobalVariableGet(checkpoint) : 0;
      }
   }

   Print("Starting read-only research history collection. No trade operations exist in this EA.");
   CollectAll();
   EventSetTimer(MathMax(60, InpTimerSeconds));
   return INIT_SUCCEEDED;
}

void OnTimer()
{
   CollectAll();
}

void OnDeinit(const int reason)
{
   EventKillTimer();
}
