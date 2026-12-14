export type MarketSource = "DEMO_FIXTURE" | "NSE_EOD" | "UPSTOX" | "OTHER";
export type OrderSide = "BUY" | "SELL";
export type OrderStatus = "FILLED" | "REJECTED";
export interface StockQuote {
  symbol: string;
  name: string;
  exchange: "NSE";
  currency: "INR";
  price: number;
  changePercent: number;
  source: MarketSource;
  asOf: string | null;
}
export interface PaperOrder {
  id: string;
  symbol: string;
  side: OrderSide;
  quantity: number;
  status: OrderStatus;
  reason: string;
  createdAt: string;
}
