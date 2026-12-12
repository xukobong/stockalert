"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Alert,
  Box,
  Button,
  Grid,
  Paper,
  TextField,
  Typography,
} from "@mui/material";
import { useWorkspace } from "./AppShell";
import { api } from "./api";
import { PageHeader } from "./ui";

export default function SettingsView() {
  const ws = useWorkspace();
  const router = useRouter();
  const admin = ws.user.role === "admin";
  const [form, setForm] = useState({
    organization: ws.settings.organization,
    alpha: String(ws.settings.alpha),
    review_days: String(ws.settings.review_days),
    service_z: String(ws.settings.service_z),
  });
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(
    null,
  );
  const set =
    (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
      setForm({ ...form, [k]: e.target.value });
  return (
    <>
      <PageHeader
        title="Workspace settings"
        subtitle="Organisation details and forecasting parameters used for every product."
      />
      <Paper sx={{ p: 3, maxWidth: 760 }}>
        {!admin && (
          <Alert severity="info" sx={{ mb: 2 }}>
            Only administrators can change settings.
          </Alert>
        )}
        {message && (
          <Alert severity={message.ok ? "success" : "error"} sx={{ mb: 2 }}>
            {message.text}
          </Alert>
        )}
        <Box
          component="form"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await api("settings", "PATCH", {
                organization: form.organization,
                alpha: Number(form.alpha),
                review_days: Number(form.review_days),
                service_z: Number(form.service_z),
              });
              setMessage({
                ok: true,
                text: "Settings saved. Forecasts were recalculated.",
              });
              router.refresh();
            } catch (err) {
              setMessage({ ok: false, text: (err as Error).message });
            }
          }}
        >
          <Grid container spacing={2}>
            <Grid size={12}>
              <TextField
                label="Organisation name"
                fullWidth
                value={form.organization}
                onChange={set("organization")}
                disabled={!admin}
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 4 }}>
              <TextField
                label="Smoothing constant α"
                type="number"
                fullWidth
                value={form.alpha}
                onChange={set("alpha")}
                disabled={!admin}
                slotProps={{ htmlInput: { min: 0.01, max: 1, step: 0.01 } }}
                helperText="0 < α ≤ 1. Higher reacts faster."
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 4 }}>
              <TextField
                label="Review period (days)"
                type="number"
                fullWidth
                value={form.review_days}
                onChange={set("review_days")}
                disabled={!admin}
                slotProps={{ htmlInput: { min: 1, max: 90 } }}
                helperText="Days of demand a replenishment should cover"
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 4 }}>
              <TextField
                label="Safety factor z"
                type="number"
                fullWidth
                value={form.service_z}
                onChange={set("service_z")}
                disabled={!admin}
                slotProps={{ htmlInput: { min: 0, max: 3, step: 0.01 } }}
                helperText="1.65 ≈ 95% cycle service level"
              />
            </Grid>
          </Grid>
          {admin && (
            <Button type="submit" variant="contained" sx={{ mt: 3 }}>
              Save settings
            </Button>
          )}
        </Box>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 3 }}>
          Reorder point = max(minimum stock, ⌈forecast × lead days + safety
          stock⌉). Safety stock = ⌈z × σ<sub>daily demand</sub> × √lead days⌉.
          Target = ⌈forecast × (lead + review days) + safety stock⌉.
        </Typography>
      </Paper>
    </>
  );
}
