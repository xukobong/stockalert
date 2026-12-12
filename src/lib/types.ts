import type { Forecast, StockStatus } from "./forecast";
import type { Role } from "./auth";

export type Product = {
  id: string;
  name: string;
  sku: string;
  category: string;
  unit: string;
  unit_cost: number;
  quantity: number;
  reorder_level: number;
  lead_days: number;
  archived: boolean;
  created_at: string;
};
export type ProductView = Product & {
  forecast: Omit<Forecast, "fitted">;
  status: StockStatus;
};
export type Movement = {
  id: string;
  product_id: string;
  product_name: string;
  sku: string;
  unit: string;
  type: "IN" | "OUT";
  quantity: number;
  balance_after: number;
  reason: string;
  reference: string;
  user_name: string;
  occurred_at: string;
  request_id: string;
};
export type Settings = {
  organization: string;
  alpha: number;
  review_days: number;
  service_z: number;
};
export type Alert = {
  product_id: string;
  name: string;
  sku: string;
  unit: string;
  kind: "out_of_stock" | "low_stock" | "overstock";
  quantity: number;
  reorder_point: number;
  target: number;
  recommended: number;
  days_of_cover: number | null;
};
export type TeamMember = {
  id: string;
  name: string;
  email: string;
  role: Role;
  active: boolean;
  created_at: string;
};
export type Workspace = {
  generatedAt: string;
  processingMs: number;
  user: { id: string; name: string; email: string; role: Role };
  settings: Settings;
  products: ProductView[];
  movements: Movement[];
  alerts: Alert[];
  daily: { date: string; in: number; out: number }[];
  summary: {
    totalProducts: number;
    categories: number;
    inventoryValue: number;
    outOfStock: number;
    lowStock: number;
    overstock: number;
    healthy: number;
    forecastDemand: number;
    forecastReady: number;
  };
  evaluation: {
    products: number;
    mae: number | null;
    rmse: number | null;
    mape: number | null;
    feedback: {
      responses: number;
      ease: number | null;
      usefulness: number | null;
    };
  };
};
