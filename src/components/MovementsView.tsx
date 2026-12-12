"use client";
import { useState } from "react";
import {
  Box,
  Button,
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
} from "@mui/material";
import Add from "@mui/icons-material/Add";
import { fmt } from "@/lib/format";
import { useWorkspace } from "./AppShell";
import { MovementDialog } from "./Dialogs";
import { PageHeader } from "./ui";

export default function MovementsView() {
  const ws = useWorkspace();
  const [type, setType] = useState("all");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const q = query.trim().toLowerCase();
  const rows = ws.movements.filter(
    (m) =>
      (type === "all" || m.type === type) &&
      (!q ||
        m.product_name.toLowerCase().includes(q) ||
        m.sku.toLowerCase().includes(q) ||
        m.reason.toLowerCase().includes(q) ||
        m.reference.toLowerCase().includes(q)),
  );
  return (
    <>
      <PageHeader
        title="Stock movements"
        subtitle="Every receipt and issue, with the resulting balance and who recorded it. The latest 300 are shown; export the full history from Reports."
        actions={
          ws.user.role !== "viewer" && (
            <Button
              variant="contained"
              startIcon={<Add />}
              onClick={() => setOpen(true)}
            >
              Record movement
            </Button>
          )
        }
      />
      <Paper sx={{ overflow: "hidden" }}>
        <Box sx={{ p: 2, display: "flex", gap: 1.5, flexWrap: "wrap" }}>
          <TextField
            size="small"
            placeholder="Search product, reason or reference…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            sx={{ flex: "1 1 240px" }}
            slotProps={{ htmlInput: { "aria-label": "Search movements" } }}
          />
          <TextField
            select
            size="small"
            label="Type"
            value={type}
            onChange={(e) => setType(e.target.value)}
            sx={{ minWidth: 150 }}
          >
            <MenuItem value="all">All movements</MenuItem>
            <MenuItem value="IN">Stock in</MenuItem>
            <MenuItem value="OUT">Stock out</MenuItem>
          </TextField>
        </Box>
        <TableContainer>
          <Table size="small" sx={{ minWidth: 900 }}>
            <TableHead>
              <TableRow>
                <TableCell>Date (UTC)</TableCell>
                <TableCell>Product</TableCell>
                <TableCell>Type</TableCell>
                <TableCell align="right">Quantity</TableCell>
                <TableCell align="right">Balance after</TableCell>
                <TableCell>Reason</TableCell>
                <TableCell>Reference</TableCell>
                <TableCell>Recorded by</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={8}>
                    <Typography
                      color="text.secondary"
                      sx={{ py: 4, textAlign: "center" }}
                    >
                      No movements found
                    </Typography>
                  </TableCell>
                </TableRow>
              )}
              {rows.map((m) => (
                <TableRow key={m.id} hover>
                  <TableCell sx={{ whiteSpace: "nowrap" }}>
                    {fmt.stamp(m.occurred_at)}
                  </TableCell>
                  <TableCell>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {m.product_name}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {m.sku}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <Typography
                      variant="body2"
                      sx={{
                        color: m.type === "IN" ? "primary.main" : "#B7791F",
                        fontWeight: 600,
                      }}
                    >
                      {m.type === "IN" ? "Stock in" : "Stock out"}
                    </Typography>
                  </TableCell>
                  <TableCell align="right">
                    {fmt.int(m.quantity)} {m.unit}
                  </TableCell>
                  <TableCell align="right">
                    {fmt.int(m.balance_after)}
                  </TableCell>
                  <TableCell>{m.reason}</TableCell>
                  <TableCell>{m.reference || "—"}</TableCell>
                  <TableCell>{m.user_name}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>
      {open && <MovementDialog onClose={() => setOpen(false)} />}
    </>
  );
}
