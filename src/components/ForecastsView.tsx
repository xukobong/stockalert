"use client";
import { useRouter } from "next/navigation";
import {
  Box,
  Grid,
  MenuItem,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
  Alert,
} from "@mui/material";
import {
  CartesianGrid,
  ComposedChart,
  Bar,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { Forecast } from "@/lib/forecast";
import { fmt } from "@/lib/format";
import { useWorkspace } from "./AppShell";
import { PageHeader, Section, StatusChip } from "./ui";

export default function ForecastsView({
  selectedId,
  series,
}: {
  selectedId: string | null;
  series: Forecast | null;
}) {
  const ws = useWorkspace();
  const router = useRouter();
  const p = ws.products.find((x) => x.id === selectedId);
  const horizon = 14;
  const chart = series
    ? [
        ...series.fitted.map((d) => ({
          label: fmt.day(d.date),
          actual: d.actual,
          predicted: d.predicted,
          future: null as number | null,
        })),
        ...Array.from({ length: horizon }, (_, i) => {
          const last =
            series.fitted.at(-1)?.date ?? ws.generatedAt.slice(0, 10);
          const d = new Date(
            Date.parse(last) + (i + 1) * 86400000,
          ).toISOString();
          return {
            label: fmt.day(d),
            actual: null as number | null,
            predicted: null as number | null,
            future: series.dailyDemand,
          };
        }),
      ]
    : [];
  const metric = (label: string, value: string, note?: string) => (
    <Grid size={{ xs: 6, md: 3 }}>
      <Paper sx={{ p: 2, height: "100%" }}>
        <Typography variant="body2" color="text.secondary">
          {label}
        </Typography>
        <Typography sx={{ fontSize: 22, fontWeight: 650, mt: 0.5 }}>
          {value}
        </Typography>
        {note && (
          <Typography variant="caption" color="text.secondary">
            {note}
          </Typography>
        )}
      </Paper>
    </Grid>
  );
  return (
    <>
      <PageHeader
        title="Demand forecasts"
        subtitle={`Simple Exponential Smoothing (α = ${ws.settings.alpha}) on daily stock-out quantities. Review period ${ws.settings.review_days} days, safety factor z = ${ws.settings.service_z}.`}
      />
      {ws.products.length === 0 ? (
        <Alert severity="info">
          Add products and record stock-outs to see forecasts.
        </Alert>
      ) : (
        <Grid container spacing={2}>
          <Grid size={12}>
            <TextField
              select
              label="Product"
              value={selectedId ?? ""}
              onChange={(e) =>
                router.push("/forecasts?product=" + e.target.value)
              }
              sx={{ minWidth: { xs: "100%", sm: 380 } }}
            >
              {ws.products.map((x) => (
                <MenuItem key={x.id} value={x.id}>
                  {x.name} ({x.sku})
                </MenuItem>
              ))}
            </TextField>
          </Grid>
          {p && series && (
            <>
              {metric(
                "Daily demand forecast",
                `${fmt.two(series.dailyDemand)} ${p.unit}`,
                `${series.observations} complete days observed`,
              )}
              {metric(
                "Reorder point",
                `${fmt.int(series.reorderPoint)} ${p.unit}`,
                `Safety stock ${fmt.int(series.safetyStock)} · lead ${p.lead_days} days`,
              )}
              {metric(
                "Suggested order",
                `${fmt.int(series.recommended)} ${p.unit}`,
                `Target stock ${fmt.int(series.target)}`,
              )}
              {metric(
                "Days of cover",
                series.daysOfCover === null ? "—" : fmt.one(series.daysOfCover),
                `On hand ${fmt.int(p.quantity)} ${p.unit}`,
              )}
              <Grid size={12}>
                <Section
                  title="Actual demand & forecast"
                  subtitle="Bars: observed daily stock-out. Line: one-step-ahead SES prediction made before each day. Dashed: forecast for the next 14 days."
                  action={<StatusChip status={series.status} />}
                >
                  {!series.ready && (
                    <Alert severity="info" sx={{ mb: 2 }}>
                      Fewer than 7 complete days of history. The minimum stock
                      level is used as the reorder point until enough data is
                      available.
                    </Alert>
                  )}
                  <Box sx={{ height: 320 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart
                        data={chart}
                        margin={{ top: 10, right: 8, left: -18, bottom: 0 }}
                      >
                        <CartesianGrid
                          strokeDasharray="3 3"
                          vertical={false}
                          stroke="#E4E9E7"
                        />
                        <XAxis
                          dataKey="label"
                          tick={{ fontSize: 11 }}
                          interval={6}
                          tickLine={false}
                          axisLine={false}
                        />
                        <YAxis
                          tick={{ fontSize: 11 }}
                          tickLine={false}
                          axisLine={false}
                        />
                        <Tooltip />
                        <Legend wrapperStyle={{ fontSize: 12 }} />
                        <Bar
                          isAnimationActive={false}
                          dataKey="actual"
                          name="Actual demand"
                          fill="#B9CBDD"
                          radius={[3, 3, 0, 0]}
                        />
                        <Line
                          isAnimationActive={false}
                          dataKey="predicted"
                          name="SES prediction"
                          stroke="#0E7A57"
                          strokeWidth={2}
                          dot={false}
                          connectNulls={false}
                        />
                        <Line
                          isAnimationActive={false}
                          dataKey="future"
                          name="Forecast"
                          stroke="#0E7A57"
                          strokeDasharray="5 4"
                          strokeWidth={2}
                          dot={false}
                        />
                        <ReferenceLine
                          y={series.dailyDemand}
                          stroke="#7B61A8"
                          strokeOpacity={0.3}
                        />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </Box>
                  <Typography
                    variant="body2"
                    color="text.secondary"
                    sx={{ mt: 1 }}
                  >
                    Rolling accuracy: MAE {fmt.two(series.mae)} · RMSE{" "}
                    {fmt.two(series.rmse)} · MAPE{" "}
                    {series.mape === null ? "—" : fmt.two(series.mape) + "%"}
                  </Typography>
                </Section>
              </Grid>
            </>
          )}
          <Grid size={12}>
            <Section
              title="All products"
              subtitle="Forecast-driven replenishment guidance"
              pad={false}
            >
              <TableContainer>
                <Table size="small" sx={{ minWidth: 900 }}>
                  <TableHead>
                    <TableRow>
                      <TableCell>Product</TableCell>
                      <TableCell align="right">Daily forecast</TableCell>
                      <TableCell align="right">Safety stock</TableCell>
                      <TableCell align="right">Reorder point</TableCell>
                      <TableCell align="right">Target</TableCell>
                      <TableCell align="right">Suggested order</TableCell>
                      <TableCell align="right">MAPE</TableCell>
                      <TableCell>Status</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {ws.products.map((x) => (
                      <TableRow
                        key={x.id}
                        hover
                        selected={x.id === selectedId}
                        sx={{ cursor: "pointer" }}
                        onClick={() =>
                          router.push("/forecasts?product=" + x.id)
                        }
                      >
                        <TableCell>
                          <Typography variant="body2" sx={{ fontWeight: 600 }}>
                            {x.name}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            {x.sku}
                          </Typography>
                        </TableCell>
                        <TableCell align="right">
                          {fmt.two(x.forecast.dailyDemand)}
                        </TableCell>
                        <TableCell align="right">
                          {fmt.int(x.forecast.safetyStock)}
                        </TableCell>
                        <TableCell align="right">
                          {fmt.int(x.forecast.reorderPoint)}
                        </TableCell>
                        <TableCell align="right">
                          {fmt.int(x.forecast.target)}
                        </TableCell>
                        <TableCell align="right">
                          {fmt.int(x.forecast.recommended)}
                        </TableCell>
                        <TableCell align="right">
                          {x.forecast.mape === null
                            ? "—"
                            : fmt.two(x.forecast.mape) + "%"}
                        </TableCell>
                        <TableCell>
                          <StatusChip status={x.status} />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </Section>
          </Grid>
        </Grid>
      )}
    </>
  );
}
