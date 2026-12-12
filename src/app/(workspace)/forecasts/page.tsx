import AppShell from "@/components/AppShell";
import ForecastsView from "@/components/ForecastsView";
import { loadWorkspace } from "@/lib/page";
import { productSeries } from "@/lib/data";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ product?: string }>;
}) {
  const { ws } = await loadWorkspace();
  const requested = (await searchParams).product;
  // Default to the product with the highest forecast demand.
  const fallback = [...ws.products].sort(
    (a, b) => b.forecast.dailyDemand - a.forecast.dailyDemand,
  )[0];
  const selected = ws.products.find((p) => p.id === requested) ?? fallback;
  const series = selected
    ? ((await productSeries(selected.id))?.forecast ?? null)
    : null;
  return (
    <AppShell ws={ws} crumb="Demand forecasts">
      <ForecastsView selectedId={selected?.id ?? null} series={series} />
    </AppShell>
  );
}
