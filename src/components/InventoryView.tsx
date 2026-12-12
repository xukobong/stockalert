"use client";
import { useMemo, useState } from "react";
import {
  Box,
  Button,
  IconButton,
  InputAdornment,
  MenuItem,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import Add from "@mui/icons-material/Add";
import Search from "@mui/icons-material/Search";
import SwapVert from "@mui/icons-material/SwapVert";
import EditOutlined from "@mui/icons-material/EditOutlined";
import ArchiveOutlined from "@mui/icons-material/ArchiveOutlined";
import type { ProductView } from "@/lib/types";
import { fmt, statusLabel } from "@/lib/format";
import { useWorkspace } from "./AppShell";
import { ArchiveDialog, MovementDialog, ProductDialog } from "./Dialogs";
import { PageHeader, StatusChip } from "./ui";

type Modal =
  | { kind: "add" }
  | { kind: "edit" | "move" | "archive"; product: ProductView }
  | null;

export default function InventoryView() {
  const ws = useWorkspace();
  const canEdit = ws.user.role !== "viewer";
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [status, setStatus] = useState("all");
  const [modal, setModal] = useState<Modal>(null);
  const categories = useMemo(
    () => [...new Set(ws.products.map((p) => p.category))].sort(),
    [ws.products],
  );
  const q = query.trim().toLowerCase();
  const rows = ws.products.filter(
    (p) =>
      (!q ||
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q)) &&
      (category === "all" || p.category === category) &&
      (status === "all" || p.status === status),
  );
  return (
    <>
      <PageHeader
        title="Your inventory"
        subtitle={`${ws.products.length} active products · valued at ${fmt.naira(ws.summary.inventoryValue)}`}
        actions={
          canEdit && (
            <Button
              variant="contained"
              startIcon={<Add />}
              onClick={() => setModal({ kind: "add" })}
            >
              Add product
            </Button>
          )
        }
      />
      <Paper sx={{ overflow: "hidden" }}>
        <Box sx={{ p: 2, display: "flex", gap: 1.5, flexWrap: "wrap" }}>
          <TextField
            size="small"
            placeholder="Search products or SKU…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            sx={{ flex: "1 1 240px" }}
            slotProps={{
              htmlInput: { "aria-label": "Search products" },
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <Search fontSize="small" />
                  </InputAdornment>
                ),
              },
            }}
          />
          <TextField
            select
            size="small"
            label="Category filter"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            sx={{ minWidth: 170, flex: "1 1 150px" }}
          >
            <MenuItem value="all">All categories</MenuItem>
            {categories.map((c) => (
              <MenuItem key={c} value={c}>
                {c}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            select
            size="small"
            label="Status filter"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            sx={{ minWidth: 150, flex: "1 1 140px" }}
          >
            <MenuItem value="all">All statuses</MenuItem>
            {Object.entries(statusLabel).map(([k, v]) => (
              <MenuItem key={k} value={k}>
                {v}
              </MenuItem>
            ))}
          </TextField>
        </Box>
        <TableContainer>
          <Table sx={{ minWidth: 860 }}>
            <TableHead>
              <TableRow>
                <TableCell>Product</TableCell>
                <TableCell>Category</TableCell>
                <TableCell align="right">On hand</TableCell>
                <TableCell align="right">Unit cost</TableCell>
                <TableCell align="right">Reorder point</TableCell>
                <TableCell align="right">Days of cover</TableCell>
                <TableCell>Status</TableCell>
                {canEdit && <TableCell align="right">Actions</TableCell>}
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
                      No matching products
                    </Typography>
                  </TableCell>
                </TableRow>
              )}
              {rows.map((p) => (
                <TableRow key={p.id} hover>
                  <TableCell>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {p.name}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {p.sku}
                    </Typography>
                  </TableCell>
                  <TableCell>{p.category}</TableCell>
                  <TableCell align="right">
                    {fmt.int(p.quantity)} {p.unit}
                  </TableCell>
                  <TableCell align="right">{fmt.naira(p.unit_cost)}</TableCell>
                  <TableCell align="right">
                    {fmt.int(p.forecast.reorderPoint)}
                  </TableCell>
                  <TableCell align="right">
                    {p.forecast.daysOfCover === null
                      ? "—"
                      : fmt.one(p.forecast.daysOfCover)}
                  </TableCell>
                  <TableCell>
                    <StatusChip status={p.status} />
                  </TableCell>
                  {canEdit && (
                    <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                      <Tooltip title="Record movement">
                        <IconButton
                          size="small"
                          aria-label={`Record movement for ${p.name}`}
                          onClick={() => setModal({ kind: "move", product: p })}
                        >
                          <SwapVert fontSize="small" />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="Edit">
                        <IconButton
                          size="small"
                          aria-label={`Edit ${p.name}`}
                          onClick={() => setModal({ kind: "edit", product: p })}
                        >
                          <EditOutlined fontSize="small" />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="Archive">
                        <IconButton
                          size="small"
                          aria-label={`Archive ${p.name}`}
                          onClick={() =>
                            setModal({ kind: "archive", product: p })
                          }
                        >
                          <ArchiveOutlined fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>
      {modal?.kind === "add" && (
        <ProductDialog onClose={() => setModal(null)} />
      )}
      {modal?.kind === "edit" && (
        <ProductDialog product={modal.product} onClose={() => setModal(null)} />
      )}
      {modal?.kind === "move" && (
        <MovementDialog
          product={modal.product}
          onClose={() => setModal(null)}
        />
      )}
      {modal?.kind === "archive" && (
        <ArchiveDialog product={modal.product} onClose={() => setModal(null)} />
      )}
    </>
  );
}
