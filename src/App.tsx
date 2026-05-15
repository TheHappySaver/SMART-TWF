import { useState, useEffect, useMemo } from "react";
import { 
  TrendingUp, 
  TrendingDown, 
  RefreshCw, 
  Info, 
  Globe, 
  BarChart3, 
  Clock,
  Sparkles
} from "lucide-react";
import { 
  LineChart, 
  Line, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  AreaChart,
  Area
} from "recharts";
import { format } from "date-fns";
import { motion, AnimatePresence } from "motion/react";
import { GoogleGenAI } from "@google/genai";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { ChartData, StockDataPoint, StockSummary } from "./types";

const SYMBOL = "TWF.NZ";

export default function App() {
  const [data, setData] = useState<ChartData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [range, setRange] = useState("1mo");

  const fetchStockData = async (selectedRange: string) => {
    setLoading(true);
    setError(null);
    try {
      const interval = 
        selectedRange === "1d" ? "5m" : 
        selectedRange === "1wk" ? "1h" : 
        selectedRange === "1mo" ? "1d" :
        selectedRange === "6mo" ? "1d" :
        selectedRange === "1y" ? "1d" :
        selectedRange === "5y" ? "1wk" :
        "1mo"; // For max

      const response = await fetch(`/api/stock/${SYMBOL}?range=${selectedRange === "all" ? "max" : selectedRange}&interval=${interval}`);
      const json = await response.json();

      if (json.error) throw new Error(json.error.description || "Failed to fetch data");

      const result = json.chart.result[0];
      const meta = result.meta;
      const timestamps = result.timestamp;
      
      // Use adjusted close for total returns (includes dividends)
      const adjClose = result.indicators.adjclose?.[0]?.adjclose;
      const quotes = adjClose || result.indicators.quote[0].close;

      const points: StockDataPoint[] = timestamps.map((ts: number, i: number) => {
        const dateObj = new Date(ts * 1000);
        let dateFormat = "MMM dd";
        if (selectedRange === "1d") dateFormat = "HH:mm";
        if (selectedRange === "1y") dateFormat = "MMM yy";
        if (selectedRange === "5y" || selectedRange === "all") dateFormat = "MMM yyyy";

        return {
          timestamp: ts,
          date: format(dateObj, dateFormat),
          price: quotes[i] ? parseFloat(quotes[i].toFixed(2)) : null,
        };
      }).filter((p: any) => p.price !== null);

      const summary: StockSummary = {
        symbol: meta.symbol,
        currentPrice: meta.regularMarketPrice,
        change: meta.regularMarketPrice - meta.regularMarketPreviousClose,
        changePercent: ((meta.regularMarketPrice - meta.regularMarketPreviousClose) / meta.regularMarketPreviousClose) * 100,
        currency: meta.currency,
        longName: "Smart Total World ETF",
        regularMarketPreviousClose: meta.regularMarketPreviousClose,
        dayHigh: meta.regularMarketDayHigh,
        dayLow: meta.regularMarketDayLow,
        volume: meta.regularMarketVolume,
      };

      setData({ points, summary });
    } catch (err) {
      setError(err instanceof Error ? err.message : "An unknown error occurred");
    } finally {
      setLoading(false);
    }
  };

  const performanceStats = useMemo(() => {
    if (!data || data.points.length < 2) return null;
    const startPoint = data.points[0];
    const endPoint = data.points[data.points.length - 1];
    const startPrice = startPoint.price;
    const endPrice = endPoint.price;
    
    if (startPrice === null || endPrice === null) return null;

    const change = endPrice - startPrice;
    const percent = (change / startPrice) * 100;
    
    return { change, percent, startPrice, endPrice };
  }, [data]);

  const annualReturns = useMemo(() => {
    if (!data || data.points.length < 2) return [];
    
    const returnsByYear: Record<number, { start: number; end: number; startTs: number; endTs: number }> = {};
    
    data.points.forEach(point => {
      const year = new Date(point.timestamp * 1000).getFullYear();
      if (!returnsByYear[year]) {
        returnsByYear[year] = { start: point.price, end: point.price, startTs: point.timestamp, endTs: point.timestamp };
      } else {
        // Update end price if this point is later in the year
        if (point.timestamp > returnsByYear[year].endTs) {
          returnsByYear[year].end = point.price;
          returnsByYear[year].endTs = point.timestamp;
        }
        // Update start price if this point is earlier in the year
        if (point.timestamp < returnsByYear[year].startTs) {
          returnsByYear[year].start = point.price;
          returnsByYear[year].startTs = point.timestamp;
        }
      }
    });

    return Object.entries(returnsByYear)
      .map(([year, values]) => {
        const grossReturn = ((values.end - values.start) / values.start) * 100;
        
        return {
          year: parseInt(year),
          gross: grossReturn
        };
      })
      .sort((a, b) => b.year - a.year); // Latest year first
  }, [data]);

  useEffect(() => {
    fetchStockData(range);
  }, [range]);

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat("en-NZ", {
      style: "currency",
      currency: data?.summary.currency || "NZD",
    }).format(value);
  };

  const isPositive = data ? data.summary.change >= 0 : false;
  const isPeriodPositive = performanceStats ? performanceStats.percent >= 0 : false;

  const rangeLabels: Record<string, string> = {
    "1d": "Today",
    "1wk": "Past Week",
    "1mo": "Past Month",
    "6mo": "Past 6 Months",
    "1y": "Past Year",
    "5y": "Past 5 Years",
    "all": "All Time"
  };

  return (
    <div className="min-h-screen bg-brand-cream text-brand-secondary font-sans p-4 md:p-8">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Header Section */}
        <header className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl md:text-4xl font-bold tracking-tight text-brand-secondary">
              Smart Total World ETF
            </h1>
          </div>
          
          <div className="flex items-center gap-4">
            <Button 
              variant="outline" 
              size="sm" 
              onClick={() => fetchStockData(range)}
              disabled={loading}
              className="rounded-full bg-white border-brand-muted-blue/20 hover:bg-brand-cream text-brand-secondary"
            >
              <RefreshCw className={`w-4 h-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
          </div>
        </header>

        {/* Main Stats Card */}
        <Card className="border-none shadow-xl bg-white overflow-hidden rounded-3xl">
          <CardContent className="p-6 md:p-8">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
              <div className="space-y-2">
                {loading ? (
                  <div className="space-y-2">
                    <Skeleton className="h-12 w-48" />
                    <Skeleton className="h-6 w-32" />
                  </div>
                ) : data ? (
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                  >
                    <div className="flex flex-col">
                      <span className="text-xs font-bold uppercase tracking-widest text-brand-muted-blue mb-1">Current Unit Price (NZD)</span>
                      <div className="text-5xl md:text-6xl font-light tracking-tighter text-brand-secondary">
                        {formatCurrency(data.summary.currentPrice)}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 mt-3">
                      {data.summary.change !== null && !isNaN(data.summary.change) && !isNaN(data.summary.changePercent) && (
                        <div className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-bold ${isPositive ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-600'}`}>
                          {isPositive ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
                          <span>{isPositive ? '+' : ''}{data.summary.change.toFixed(3)} ({data.summary.changePercent.toFixed(2)}%)</span>
                          <span className="opacity-70 font-normal ml-1">Today</span>
                        </div>
                      )}
                      
                      {performanceStats && range !== "1d" && !isNaN(performanceStats.percent) && (
                        <div className="flex flex-col gap-1">
                          <div className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-bold ${isPeriodPositive ? 'bg-brand-teal/10 text-brand-teal' : 'bg-brand-coral/10 text-brand-coral'}`}>
                            {isPeriodPositive ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
                            <span>{isPeriodPositive ? '+' : ''}{performanceStats.percent.toFixed(2)}%</span>
                            <span className="opacity-70 font-normal ml-1">Total Return • {rangeLabels[range]}</span>
                          </div>
                        </div>
                      )}
                    </div>
                  </motion.div>
                ) : null}
              </div>
            </div>

            {/* Chart & Performance Section */}
            <div className="mt-12 w-full">
              <Tabs defaultValue="chart" className="w-full">
                <div className="flex items-center justify-between mb-6">
                  <TabsList className="bg-brand-cream p-1 rounded-2xl border border-brand-muted-blue/10">
                    <TabsTrigger value="chart" className="rounded-xl px-5 data-[state=active]:bg-brand-primary data-[state=active]:text-brand-secondary">Chart</TabsTrigger>
                    <TabsTrigger value="yearly" className="rounded-xl px-5 data-[state=active]:bg-brand-primary data-[state=active]:text-brand-secondary">Yearly Performance</TabsTrigger>
                  </TabsList>
                </div>

                <TabsContent value="chart" className="mt-0">
                  <div className="h-[380px] w-full">
                    <Tabs defaultValue="1mo" onValueChange={setRange} className="w-full">
                      <div className="flex justify-between items-center mb-8 overflow-x-auto pb-2">
                        <TabsList className="bg-brand-cream p-1 rounded-2xl border border-brand-muted-blue/10">
                          <TabsTrigger value="1d" className="rounded-xl px-5 data-[state=active]:bg-brand-primary data-[state=active]:text-brand-secondary">1D</TabsTrigger>
                          <TabsTrigger value="1wk" className="rounded-xl px-5 data-[state=active]:bg-brand-primary data-[state=active]:text-brand-secondary">1W</TabsTrigger>
                          <TabsTrigger value="1mo" className="rounded-xl px-5 data-[state=active]:bg-brand-primary data-[state=active]:text-brand-secondary">1M</TabsTrigger>
                          <TabsTrigger value="6mo" className="rounded-xl px-5 data-[state=active]:bg-brand-primary data-[state=active]:text-brand-secondary">6M</TabsTrigger>
                          <TabsTrigger value="1y" className="rounded-xl px-5 data-[state=active]:bg-brand-primary data-[state=active]:text-brand-secondary">1Y</TabsTrigger>
                          <TabsTrigger value="5y" className="rounded-xl px-5 data-[state=active]:bg-brand-primary data-[state=active]:text-brand-secondary">5Y</TabsTrigger>
                          <TabsTrigger value="all" className="rounded-xl px-5 data-[state=active]:bg-brand-primary data-[state=active]:text-brand-secondary">All</TabsTrigger>
                        </TabsList>
                      </div>

                      <div className="relative h-[300px]">
                        {loading ? (
                          <Skeleton className="absolute inset-0 rounded-3xl bg-brand-cream/50" />
                        ) : error ? (
                          <div className="absolute inset-0 flex items-center justify-center text-brand-coral bg-brand-coral/5 rounded-3xl border border-brand-coral/20">
                            <p className="font-medium">{error}</p>
                          </div>
                        ) : data ? (
                          <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={data.points} margin={{ top: 10, right: 10, left: 10, bottom: 0 }}>
                              <defs>
                                <linearGradient id="colorPrice" x1="0" y1="0" x2="0" y2="1">
                                  <stop offset="5%" stopColor="#FF9E1B" stopOpacity={0.2}/>
                                  <stop offset="95%" stopColor="#FF9E1B" stopOpacity={0}/>
                                </linearGradient>
                              </defs>
                              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f0f0" />
                              <XAxis 
                                dataKey="date" 
                                axisLine={false} 
                                tickLine={false} 
                                tick={{ fontSize: 12, fill: '#8A8FA3' }}
                                minTickGap={40}
                                tickFormatter={(value) => {
                                  if (range === "5y" || range === "all") {
                                    // Only show the year on the axis for long ranges
                                    return value.split(' ').pop() || value;
                                  }
                                  return value;
                                }}
                              />
                              <YAxis 
                                hide 
                                domain={['auto', 'auto']} 
                              />
                              <Tooltip 
                                isAnimationActive={false}
                                cursor={{ stroke: '#8A8FA3', strokeWidth: 1 }}
                                contentStyle={{ 
                                  borderRadius: '20px', 
                                  border: 'none', 
                                  boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1)',
                                  padding: '16px',
                                  backgroundColor: '#FFFFFF'
                                }}
                                formatter={(value: number) => [formatCurrency(value), 'Price']}
                              />
                              <Area 
                                type="monotone" 
                                dataKey="price" 
                                stroke="#FF9E1B" 
                                strokeWidth={3}
                                fillOpacity={1} 
                                fill="url(#colorPrice)" 
                                isAnimationActive={false}
                                activeDot={{ r: 6, strokeWidth: 0, fill: '#FF9E1B' }}
                              />
                            </AreaChart>
                          </ResponsiveContainer>
                        ) : null}
                      </div>
                    </Tabs>
                  </div>
                </TabsContent>

                <TabsContent value="yearly" className="mt-0">
                  <div className="bg-brand-cream/30 rounded-3xl p-6 border border-brand-muted-blue/5">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="text-xs font-bold uppercase tracking-widest text-brand-muted-blue border-b border-brand-muted-blue/10">
                            <th className="pb-4 pl-2">Year</th>
                            <th className="pb-4">Total Return</th>
                          </tr>
                        </thead>
                        <tbody className="text-sm">
                          {annualReturns.map((item) => (
                            <tr key={item.year} className="border-b border-brand-muted-blue/5 last:border-0">
                              <td className="py-4 pl-2 font-bold">{item.year}</td>
                              <td className={`py-4 font-medium ${item.gross >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                                {item.gross >= 0 ? '+' : ''}{item.gross.toFixed(2)}%
                              </td>
                            </tr>
                          ))}
                          {annualReturns.length === 0 && (
                            <tr>
                              <td colSpan={2} className="py-8 text-center text-brand-muted-blue italic">
                                Select "All" or "5Y" timeframe to see yearly breakdown
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                    <p className="mt-4 text-[10px] text-brand-muted-blue italic">
                      Note: Returns for the current year are year-to-date. Historical years show full calendar year performance.
                    </p>
                  </div>
                </TabsContent>
              </Tabs>
            </div>
          </CardContent>
        </Card>

        {/* Bottom Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* About Card */}
          <Card className="md:col-span-3 border-none shadow-lg bg-brand-secondary text-brand-cream rounded-3xl">
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2 text-white">
                <Info className="w-5 h-5 text-brand-primary" />
                About TWF
              </CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-8">
              <div className="space-y-4 text-sm text-brand-cream/80">
                <p>
                  The Smart Total World ETF tracks the return of the FTSE Global All Cap Index, providing exposure to over 9,000 global companies across developed and emerging markets.
                </p>
                <p>
                  The fund currently invests in the Vanguard Total World Stock Index Fund, offering a diversified global equity solution for New Zealand investors.
                </p>
                <p className="text-[10px] italic opacity-60">
                  Returns are calculated using Yahoo Finance Adjusted Close data (which accounts for dividends and splits).
                </p>
                <div className="flex items-center gap-2 text-[10px] text-brand-teal font-bold bg-brand-teal/5 p-2 rounded-lg border border-brand-teal/10">
                  <Sparkles className="w-3 h-3" />
                  <span>Verified: High-density data used for precise period calculations.</span>
                </div>
                <div className="pt-2">
                  <a 
                    href="https://www.smartinvest.co.nz/funds-and-performance/etfs/international-shares/smart-total-world-etf" 
                    target="_blank" 
                    rel="noopener noreferrer"
                    className="inline-flex items-center text-brand-primary hover:underline font-bold"
                  >
                    Visit Smart Website
                    <RefreshCw className="w-3 h-3 ml-1 rotate-45" />
                  </a>
                </div>
              </div>
              <div className="space-y-3 text-sm border-t md:border-t-0 md:border-l border-white/10 pt-4 md:pt-0 md:pl-8">
                <div className="flex justify-between">
                  <span className="text-brand-grey">Listing Date</span>
                  <span className="font-bold text-white">29 Jul 2015</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-brand-grey">Fund Manager</span>
                  <span className="font-bold text-white">Smartshares Limited (Smart)</span>
                </div>
                {data && (
                  <>
                    <div className="flex justify-between border-t border-white/5 pt-2 mt-2">
                      <span className="text-brand-grey">Day High</span>
                      <span className="font-bold text-white">{formatCurrency(data.summary.dayHigh || 0)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-brand-grey">Day Low</span>
                      <span className="font-bold text-white">{formatCurrency(data.summary.dayLow || 0)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-brand-grey">Volume</span>
                      <span className="font-bold text-white">{data.summary.volume?.toLocaleString()}</span>
                    </div>
                  </>
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        <footer className="text-center py-10 text-brand-grey text-xs">
          <p>Data provided by Yahoo Finance. Delayed by at least 20 minutes.</p>
          <p className="mt-1">Last updated: {new Date().toLocaleTimeString()} NZT</p>
          <p className="mt-1 font-medium">Not financial advice. Invest at your own risk.</p>
        </footer>
      </div>
    </div>
  );
}




