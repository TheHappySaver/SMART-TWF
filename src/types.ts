export interface StockDataPoint {
  date: string;
  price: number;
  timestamp: number;
}

export interface StockSummary {
  symbol: string;
  currentPrice: number;
  change: number;
  changePercent: number;
  currency: string;
  longName: string;
  regularMarketPreviousClose: number;
  dayHigh?: number;
  dayLow?: number;
  volume?: number;
}

export interface ChartData {
  points: StockDataPoint[];
  summary: StockSummary;
}
