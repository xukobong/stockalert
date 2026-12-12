"use client";
import { useState } from "react";
import {
  Alert as MuiAlert,
  Box,
  Button,
  Paper,
  Stack,
  Typography,
} from "@mui/material";
import type { ProductView } from "@/lib/types";
import { fmt } from "@/lib/format";
import { useWorkspace } from "./AppShell";
import { MovementDialog } from "./Dialogs";
import { PageHeader, StatusChip } from "./ui";

const explain = {
  out_of_stock:
    "No stock on hand. Demand cannot be met until it is replenished.",
  low_stock:
    "Stock is at or below the reorder point, which covers expected demand during the lead time plus safety stock.",
  overstock:
    "Stock is above 150% of the forecast target level. Consider slowing replenishment.",
};

export default function AlertsView() {
  const ws = useWorkspace();
  const canEdit = ws.user.role !== "viewer";
  const [restock, setRestock] = useState<ProductView | null>(null);
  return (
    <>
      <PageHeader
        title="Stock alerts"
        subtitle="Recalculated from current stock and demand forecasts on every refresh. Alerts clear when stock changes resolve them."
      />
      {ws.alerts.length === 0 ? (
        <MuiAlert severity="success">
          No alerts. Every product is between its reorder point and target
          level.
        </MuiAlert>
      ) : (
        <Stack spacing={1.5}>
          {ws.alerts.map((a) => {
            const p = ws.products.find((x) => x.id === a.product_id)!;
            return (
              <Paper
                key={a.product_id}
                sx={{
                  p: 2.5,
                  display: "flex",
                  gap: 2,
                  alignItems: { md: "center" },
                  flexDirection: { xs: "column", md: "row" },
                }}
              >
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Box
                    sx={{
                      display: "flex",
                      gap: 1,
                      alignItems: "center",
                      flexWrap: "wrap",
                    }}
                  >
                    <Typography variant="h3" component="h2">
                      {a.name}
                    </Typography>
                    <StatusChip status={a.kind} />
                  </Box>
                  <Typography
                    variant="body2"
                    color="text.secondary"
                    sx={{ mt: 0.5 }}
                  >
                    {a.sku} · {explain[a.kind]}
                  </Typography>
                </Box>
                <Box
                  sx={{
                    display: "grid",
                    gridTemplateColumns: "repeat(3, minmax(90px, auto))",
                    gap: 2,
                  }}
                >
                  <Box>
                    <Typography variant="caption" color="text.secondary">
                      On hand
                    </Typography>
                    <Typography sx={{ fontWeight: 600 }}>
                      {fmt.int(a.quantity)} {a.unit}
                    </Typography>
                  </Box>
                  <Box>
                    <Typography variant="caption" color="text.secondary">
                      Reorder point
                    </Typography>
                    <Typography sx={{ fontWeight: 600 }}>
                      {fmt.int(a.reorder_point)}
                    </Typography>
                  </Box>
                  <Box>
                    <Typography variant="caption" color="text.secondary">
                      Suggested order
                    </Typography>
                    <Typography sx={{ fontWeight: 600 }}>
                      {fmt.int(a.recommended)}
                    </Typography>
                  </Box>
                </Box>
                {canEdit && a.kind !== "overstock" && (
                  <Button variant="outlined" onClick={() => setRestock(p)}>
                    Record restock
                  </Button>
                )}
              </Paper>
            );
          })}
        </Stack>
      )}
      {restock && (
        <MovementDialog product={restock} onClose={() => setRestock(null)} />
      )}
    </>
  );
}
