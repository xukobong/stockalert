"use client";
import { useState } from "react";
import NextLink from "next/link";
import {
  Box,
  Button,
  Grid,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
  LinearProgress,
} from "@mui/material";
import Inventory2Outlined from "@mui/icons-material/Inventory2Outlined";
import AccountBalanceWalletOutlined from "@mui/icons-material/AccountBalanceWalletOutlined";
import NotificationsNoneOutlined from "@mui/icons-material/NotificationsNoneOutlined";
import TrendingUp from "@mui/icons-material/TrendingUp";
import ArrowForward from "@mui/icons-material/ArrowForward";
import NorthEast from "@mui/icons-material/NorthEast";
import Add from "@mui/icons-material/Add";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { ProductView } from "@/lib/types";
import { fmt, statusColor } from "@/lib/format";
import { useWorkspace } from "./AppShell";
import { MovementDialog, ProductDialog } from "./Dialogs";
import { PageHeader, Section, StatCard, StatusChip, Empty } from "./ui";

export default function Dashboard() {
  const ws = useWorkspace();
  const s = ws.summary;
  const canEdit = ws.user.role !== "viewer";
  const [adding, setAdding] = useState(false);
  const [restock, setRestock] = useState<ProductView | null>(null);
  const healthPct = s.totalProducts
    ? Math.round((s.healthy / s.totalProducts) * 100)
    : 0;
  const attention = ws.alerts.filter((a) => a.kind !== "overstock").slice(0, 6);
  const segments = [
    { key: "healthy", label: "Healthy", n: s.healthy },
    { key: "low_stock", label: "Low stock", n: s.lowStock },
    { key: "out_of_stock", label: "Out of stock", n: s.outOfStock },
    { key: "overstock", label: "Overstock", n: s.overstock },
  ];
  return (
    <>
      <PageHeader
        title="Inventory overview"
        subtitle="A little visibility goes a long way. Here's where your stock stands."
        actions={
          <>
            <Button
              variant="outlined"
              color="inherit"
              component={NextLink}
              href="/reports"
              endIcon={<NorthEast fontSize="small" />}
            >
              View reports
            </Button>
            {canEdit && (
              <Button
                variant="contained"
                startIcon={<Add />}
                onClick={() => setAdding(true)}
              >
                Add product
              </Button>
            )}
          </>
        }
      />
      <Box sx={{ display: "flex", justifyContent: "space-between", mb: 2 }}>
        <Typography variant="overline" color="text.secondary">
          ● Workspace snapshot
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {fmt.date(ws.generatedAt)}
        </Typography>
      </Box>
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
          <StatCard
            label="Total products"
            value={fmt.int(s.totalProducts)}
            note={`${s.categories} categories in your inventory`}
            icon={<Inventory2Outlined fontSize="small" />}
            tone="#3A6EA5"
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
          <StatCard
            label="Inventory value"
            value={fmt.naira(s.inventoryValue)}
            note="Based on current unit costs"
            icon={<AccountBalanceWalletOutlined fontSize="small" />}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
          <StatCard
            label="Stock alerts"
            value={fmt.int(s.outOfStock + s.lowStock)}
            note={`${s.outOfStock} out of stock · ${s.lowStock} running low`}
            icon={<NotificationsNoneOutlined fontSize="small" />}
            tone="#D69E2E"
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
          <StatCard
            label="Forecast demand"
            value={fmt.int(s.forecastDemand)}
            note={`Units over the next ${ws.settings.review_days} days · ${s.forecastReady} products`}
            icon={<TrendingUp fontSize="small" />}
            tone="#7B61A8"
          />
        </Grid>

        <Grid size={{ xs: 12, lg: 8 }}>
          <Section
            title="Stock movement"
            subtitle="Daily units received and issued, last 30 days"
          >
            <Box sx={{ height: 260 }}>
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={ws.daily.map((d) => ({ ...d, label: fmt.day(d.date) }))}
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
                    interval={4}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip />
                  <Area
                    isAnimationActive={false}
                    type="monotone"
                    dataKey="in"
                    name="Stock in"
                    stroke="#0E7A57"
                    fill="#0E7A57"
                    fillOpacity={0.12}
                    strokeWidth={2}
                  />
                  <Area
                    isAnimationActive={false}
                    type="monotone"
                    dataKey="out"
                    name="Stock out"
                    stroke="#7D98B3"
                    fill="#7D98B3"
                    fillOpacity={0.12}
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </Box>
          </Section>
        </Grid>
        <Grid size={{ xs: 12, lg: 4 }}>
          <Section title="Inventory health">
            <Typography
              sx={{ fontSize: 44, fontWeight: 650, letterSpacing: "-0.03em" }}
            >
              {healthPct}%
              <Typography
                component="span"
                color="text.secondary"
                sx={{ fontSize: 14, ml: 1 }}
              >
                of products at healthy levels
              </Typography>
            </Typography>
            <Box
              sx={{
                display: "flex",
                height: 8,
                borderRadius: 4,
                overflow: "hidden",
                my: 2,
                bgcolor: "#F1F4F3",
              }}
            >
              {segments.map((seg) => (
                <Box
                  key={seg.key}
                  sx={{
                    width: `${s.totalProducts ? (seg.n / s.totalProducts) * 100 : 0}%`,
                    bgcolor: statusColor[seg.key].fg,
                  }}
                />
              ))}
            </Box>
            <Grid container spacing={1.5}>
              {segments.map((seg) => (
                <Grid
                  key={seg.key}
                  size={6}
                  sx={{ display: "flex", justifyContent: "space-between" }}
                >
                  <Typography variant="body2">
                    <Box
                      component="span"
                      sx={{ color: statusColor[seg.key].fg }}
                    >
                      ●
                    </Box>{" "}
                    {seg.label}
                  </Typography>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    {seg.n}
                  </Typography>
                </Grid>
              ))}
            </Grid>
            <Button
              component={NextLink}
              href="/forecasts"
              endIcon={<ArrowForward />}
              sx={{ mt: 3, px: 0 }}
            >
              Explore demand forecasts
            </Button>
          </Section>
        </Grid>

        <Grid size={12}>
          <Section
            title={`Needs your attention (${attention.length})`}
            pad={false}
            action={
              <Button
                component={NextLink}
                href="/alerts"
                endIcon={<ArrowForward />}
              >
                View all alerts
              </Button>
            }
          >
            {attention.length === 0 ? (
              <Empty text="All products are above their reorder points." />
            ) : (
              <TableContainer>
                <Table sx={{ minWidth: 640 }}>
                  <TableHead>
                    <TableRow>
                      <TableCell>Product</TableCell>
                      <TableCell>Stock on hand</TableCell>
                      <TableCell>Reorder point</TableCell>
                      <TableCell>Status</TableCell>
                      <TableCell>Next step</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {attention.map((a) => {
                      const p = ws.products.find((x) => x.id === a.product_id)!;
                      return (
                        <TableRow key={a.product_id}>
                          <TableCell>
                            <Typography
                              variant="body2"
                              sx={{ fontWeight: 600 }}
                            >
                              {a.name}
                            </Typography>
                            <Typography
                              variant="caption"
                              color="text.secondary"
                            >
                              {a.sku} · {p.category}
                            </Typography>
                          </TableCell>
                          <TableCell sx={{ minWidth: 120 }}>
                            <Typography variant="body2">
                              <strong>{fmt.int(a.quantity)}</strong> {a.unit}
                            </Typography>
                            <LinearProgress
                              variant="determinate"
                              value={Math.min(
                                100,
                                a.reorder_point
                                  ? (a.quantity / a.reorder_point) * 100
                                  : 0,
                              )}
                              color={
                                a.kind === "out_of_stock" ? "error" : "warning"
                              }
                              sx={{
                                mt: 0.75,
                                height: 4,
                                borderRadius: 2,
                                maxWidth: 100,
                              }}
                            />
                          </TableCell>
                          <TableCell>
                            {fmt.int(a.reorder_point)} {a.unit}
                          </TableCell>
                          <TableCell>
                            <StatusChip status={a.kind} />
                          </TableCell>
                          <TableCell>
                            {canEdit ? (
                              <Button
                                variant="outlined"
                                size="small"
                                onClick={() => setRestock(p)}
                              >
                                Record restock
                              </Button>
                            ) : (
                              <Typography variant="body2">
                                Order {fmt.int(a.recommended)}
                              </Typography>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </Section>
        </Grid>

        <Grid size={{ xs: 12, md: 7 }}>
          <Section
            title="Recent activity"
            action={
              <Button
                component={NextLink}
                href="/movements"
                endIcon={<ArrowForward />}
              >
                View history
              </Button>
            }
          >
            {ws.movements.length === 0 ? (
              <Empty text="No stock movements yet." />
            ) : (
              <Stack spacing={2}>
                {ws.movements.slice(0, 5).map((m) => (
                  <Box
                    key={m.id}
                    sx={{
                      display: "flex",
                      justifyContent: "space-between",
                      gap: 2,
                    }}
                  >
                    <Box sx={{ minWidth: 0 }}>
                      <Typography
                        variant="body2"
                        sx={{ fontWeight: 600 }}
                        noWrap
                      >
                        {m.product_name}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {m.reason} · {fmt.day(m.occurred_at)}
                      </Typography>
                    </Box>
                    <Typography
                      sx={{
                        fontWeight: 600,
                        color:
                          m.type === "IN" ? "primary.main" : "text.primary",
                      }}
                    >
                      {m.type === "IN" ? "+" : "−"}
                      {fmt.int(m.quantity)}
                    </Typography>
                  </Box>
                ))}
              </Stack>
            )}
          </Section>
        </Grid>
        <Grid size={{ xs: 12, md: 5 }}>
          <Paper
            sx={{
              p: 3,
              height: "100%",
              bgcolor: "#EAF3EF",
              borderColor: "#D5E8DF",
            }}
          >
            <Typography variant="h2" component="h2">
              Plan ahead, with less guesswork.
            </Typography>
            <Typography color="text.secondary" sx={{ mt: 1.5 }}>
              Forecasts learn from daily stock-out history using exponential
              smoothing to suggest when to replenish and how much to keep on
              hand.
            </Typography>
            <Button
              component={NextLink}
              href="/forecasts"
              endIcon={<ArrowForward />}
              sx={{ mt: 3, px: 0 }}
            >
              Open demand forecast
            </Button>
          </Paper>
        </Grid>
      </Grid>
      {adding && <ProductDialog onClose={() => setAdding(false)} />}
      {restock && (
        <MovementDialog product={restock} onClose={() => setRestock(null)} />
      )}
    </>
  );
}
