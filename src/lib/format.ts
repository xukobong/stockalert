const n0 = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 });
const n1 = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 1 });
const n2 = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2 });
const day = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const full = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const stamp = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
});
export const fmt = {
  int: (v: number) => n0.format(v),
  one: (v: number) => n1.format(v),
  two: (v: number | null) => (v === null ? "—" : n2.format(v)),
  naira: (v: number) => "₦" + n0.format(v),
  day: (v: string) => day.format(new Date(v)),
  date: (v: string) => full.format(new Date(v)),
  stamp: (v: string) => stamp.format(new Date(v)) + " UTC",
  time: (v: string) => new Date(v).toISOString().slice(11, 16) + " UTC",
};
export const statusLabel: Record<string, string> = {
  out_of_stock: "Out of stock",
  low_stock: "Low stock",
  healthy: "Healthy",
  overstock: "Overstock",
};
export const statusColor: Record<string, { bg: string; fg: string }> = {
  out_of_stock: { bg: "#FDECEA", fg: "#C0392B" },
  low_stock: { bg: "#FFF4DE", fg: "#B7791F" },
  healthy: { bg: "#E6F4EE", fg: "#0E7A57" },
  overstock: { bg: "#EAEEF7", fg: "#5A6C9A" },
};
export const roleLabel = {
  admin: "Admin",
  manager: "Manager",
  viewer: "Viewer",
} as const;
