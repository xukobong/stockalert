"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  Grid,
  InputLabel,
  MenuItem,
  Select,
  TextField,
  Typography,
} from "@mui/material";
import type { ProductView } from "@/lib/types";
import { fmt } from "@/lib/format";
import { useWorkspace } from "./AppShell";
import { api } from "./api";

function useSubmit(onDone: () => void) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run(work: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    try {
      await work();
      router.refresh();
      onDone();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, run };
}

export function ProductDialog({
  product,
  onClose,
}: {
  product?: ProductView;
  onClose: () => void;
}) {
  const [form, setForm] = useState({
    name: product?.name ?? "",
    sku: product?.sku ?? "",
    category: product?.category ?? "",
    unit: product?.unit ?? "units",
    unit_cost: String(product?.unit_cost ?? ""),
    reorder_level: String(product?.reorder_level ?? 10),
    lead_days: String(product?.lead_days ?? 7),
    opening_quantity: "0",
  });
  const { busy, error, run } = useSubmit(onClose);
  const set =
    (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
      setForm({ ...form, [k]: e.target.value });
  const title = product ? "Edit product" : "Add product";
  return (
    <Dialog
      open
      onClose={onClose}
      fullWidth
      maxWidth="sm"
      aria-labelledby="product-dialog-title"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const payload = {
            ...form,
            unit_cost: Number(form.unit_cost || 0),
            reorder_level: Number(form.reorder_level),
            lead_days: Number(form.lead_days),
            opening_quantity: Number(form.opening_quantity || 0),
          };
          run(() =>
            product
              ? api("products/" + product.id, "PATCH", payload)
              : api("products", "POST", payload),
          );
        }}
      >
        <DialogTitle id="product-dialog-title">{title}</DialogTitle>
        <DialogContent>
          {error && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {error}
            </Alert>
          )}
          <Grid container spacing={2} sx={{ mt: 0.5 }}>
            <Grid size={12}>
              <TextField
                label="Product name"
                fullWidth
                required
                value={form.name}
                onChange={set("name")}
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField
                label="SKU"
                fullWidth
                required
                value={form.sku}
                onChange={set("sku")}
                helperText="Unique stock-keeping code"
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField
                label="Category"
                fullWidth
                required
                value={form.category}
                onChange={set("category")}
              />
            </Grid>
            <Grid size={{ xs: 6, sm: 4 }}>
              <TextField
                label="Stock unit"
                fullWidth
                required
                value={form.unit}
                onChange={set("unit")}
              />
            </Grid>
            <Grid size={{ xs: 6, sm: 4 }}>
              <TextField
                label="Unit cost (₦)"
                type="number"
                fullWidth
                value={form.unit_cost}
                onChange={set("unit_cost")}
                slotProps={{ htmlInput: { min: 0, step: "0.01" } }}
              />
            </Grid>
            {!product && (
              <Grid size={{ xs: 12, sm: 4 }}>
                <TextField
                  label="Opening balance"
                  type="number"
                  fullWidth
                  value={form.opening_quantity}
                  onChange={set("opening_quantity")}
                  slotProps={{ htmlInput: { min: 0 } }}
                />
              </Grid>
            )}
            <Grid size={{ xs: 6, sm: 4 }}>
              <TextField
                label="Minimum stock"
                type="number"
                fullWidth
                value={form.reorder_level}
                onChange={set("reorder_level")}
                slotProps={{ htmlInput: { min: 0 } }}
              />
            </Grid>
            <Grid size={{ xs: 6, sm: 4 }}>
              <TextField
                label="Lead time (days)"
                type="number"
                fullWidth
                value={form.lead_days}
                onChange={set("lead_days")}
                slotProps={{ htmlInput: { min: 1, max: 90 } }}
              />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="contained" disabled={busy}>
            {product ? "Save changes" : "Add product"}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}

export function MovementDialog({
  product,
  onClose,
}: {
  product?: ProductView;
  onClose: () => void;
}) {
  const ws = useWorkspace();
  const [productId, setProductId] = useState(
    product?.id ?? ws.products[0]?.id ?? "",
  );
  const [type, setType] = useState<"IN" | "OUT">("IN");
  const [quantity, setQuantity] = useState("");
  const [reason, setReason] = useState("");
  const [reference, setReference] = useState("");
  const [requestId] = useState(() => crypto.randomUUID());
  const { busy, error, run } = useSubmit(onClose);
  const selected = ws.products.find((p) => p.id === productId);
  return (
    <Dialog
      open
      onClose={onClose}
      fullWidth
      maxWidth="xs"
      aria-labelledby="movement-dialog-title"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          run(() =>
            api("movements", "POST", {
              product_id: productId,
              type,
              quantity: Number(quantity),
              reason,
              reference,
              request_id: requestId,
            }),
          );
        }}
      >
        <DialogTitle id="movement-dialog-title">Record movement</DialogTitle>
        <DialogContent sx={{ display: "grid", gap: 2, pt: "8px !important" }}>
          {error && <Alert severity="error">{error}</Alert>}
          {product ? (
            <Typography variant="body2" color="text.secondary">
              <strong>{product.name}</strong> · {product.sku}
            </Typography>
          ) : (
            <FormControl fullWidth>
              <InputLabel id="movement-product">Product</InputLabel>
              <Select
                labelId="movement-product"
                label="Product"
                value={productId}
                onChange={(e) => setProductId(e.target.value)}
              >
                {ws.products.map((p) => (
                  <MenuItem key={p.id} value={p.id}>
                    {p.name} ({p.sku})
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          )}
          <FormControl fullWidth>
            <InputLabel id="movement-type">Movement type</InputLabel>
            <Select
              labelId="movement-type"
              label="Movement type"
              value={type}
              onChange={(e) => setType(e.target.value as "IN" | "OUT")}
            >
              <MenuItem value="IN">Stock in</MenuItem>
              <MenuItem value="OUT">Stock out</MenuItem>
            </Select>
          </FormControl>
          <TextField
            label="Quantity"
            type="number"
            required
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            slotProps={{ htmlInput: { min: 1 } }}
            helperText={
              selected
                ? `On hand: ${fmt.int(selected.quantity)} ${selected.unit}`
                : undefined
            }
          />
          <TextField
            label="Reason"
            required
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={
              type === "IN" ? "e.g. Supplier delivery" : "e.g. Sale to customer"
            }
          />
          <TextField
            label="Reference (optional)"
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            placeholder="Invoice, waybill or receipt no."
          />
          <Typography variant="caption" color="text.secondary">
            Movements are permanent. Correct mistakes with a compensating
            movement.
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            type="submit"
            variant="contained"
            disabled={busy || !productId}
          >
            Record movement
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}

export function ArchiveDialog({
  product,
  onClose,
}: {
  product: ProductView;
  onClose: () => void;
}) {
  const { busy, error, run } = useSubmit(onClose);
  return (
    <Dialog
      open
      onClose={onClose}
      maxWidth="xs"
      aria-labelledby="archive-dialog-title"
    >
      <DialogTitle id="archive-dialog-title">
        Archive {product.name}?
      </DialogTitle>
      <DialogContent>
        {error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}
        <Typography variant="body2" color="text.secondary">
          Archived products disappear from inventory, forecasts and alerts.
          Their movement history is kept. Only products with zero stock can be
          archived.
        </Typography>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose}>Cancel</Button>
        <Button
          color="error"
          variant="contained"
          disabled={busy}
          onClick={() => run(() => api("products/" + product.id, "DELETE"))}
        >
          Archive product
        </Button>
      </DialogActions>
    </Dialog>
  );
}
