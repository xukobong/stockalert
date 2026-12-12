"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Alert,
  Box,
  Button,
  Grid,
  MenuItem,
  Paper,
  TextField,
  Typography,
} from "@mui/material";
import Download from "@mui/icons-material/Download";
import { fmt } from "@/lib/format";
import { useWorkspace } from "./AppShell";
import { api } from "./api";
import { PageHeader, Section } from "./ui";

function ReportCard({
  title,
  text,
  href,
  children,
}: {
  title: string;
  text: string;
  href: string;
  children?: React.ReactNode;
}) {
  return (
    <Paper
      sx={{
        p: 2.5,
        height: "100%",
        display: "flex",
        flexDirection: "column",
        gap: 1.5,
      }}
    >
      <Typography variant="h2" component="h2">
        {title}
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>
        {text}
      </Typography>
      {children}
      <Box>
        <Button
          variant="outlined"
          startIcon={<Download />}
          href={href}
          download
        >
          Download CSV
        </Button>
      </Box>
    </Paper>
  );
}

export default function ReportsView() {
  const ws = useWorkspace();
  const router = useRouter();
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [ease, setEase] = useState(5);
  const [usefulness, setUsefulness] = useState(5);
  const [comments, setComments] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(
    null,
  );
  const e = ws.evaluation;
  const badRange = !!from && !!to && from > to;
  return (
    <>
      <PageHeader
        title="Reports & evaluation"
        subtitle="Export inventory records and review how well the forecasts and the system perform."
      />
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, md: 4 }}>
          <ReportCard
            title="Inventory snapshot"
            text="Current stock, value, reorder points, target levels, suggested orders and status for every active product."
            href="/api/reports?kind=inventory"
          />
        </Grid>
        <Grid size={{ xs: 12, md: 4 }}>
          <ReportCard
            title="Movement history"
            text="All stock-in and stock-out records with balances, reasons, references and users. Dates are UTC."
            href={`/api/reports?kind=movements&from=${from}&to=${to}`}
          >
            <Box sx={{ display: "flex", gap: 1 }}>
              <TextField
                size="small"
                type="date"
                label="From"
                value={from}
                onChange={(ev) => setFrom(ev.target.value)}
                slotProps={{ inputLabel: { shrink: true } }}
                fullWidth
              />
              <TextField
                size="small"
                type="date"
                label="To"
                value={to}
                onChange={(ev) => setTo(ev.target.value)}
                slotProps={{ inputLabel: { shrink: true } }}
                fullWidth
                error={badRange}
              />
            </Box>
          </ReportCard>
        </Grid>
        <Grid size={{ xs: 12, md: 4 }}>
          <ReportCard
            title="Forecast evaluation"
            text="Per-product SES forecasts with rolling one-step-ahead MAE, RMSE and MAPE, safety stock and reorder points."
            href="/api/reports?kind=forecast"
          />
        </Grid>
        <Grid size={{ xs: 12, md: 7 }}>
          <Section
            title="System evaluation"
            subtitle="Measured from the live data on this page load"
          >
            <Grid container spacing={2}>
              {[
                [
                  "Products evaluated",
                  `${e.products}`,
                  "with ≥ 7 complete days",
                ],
                ["Mean MAE", fmt.two(e.mae), "units per day"],
                ["Mean RMSE", fmt.two(e.rmse), "units per day"],
                [
                  "Mean MAPE",
                  e.mape === null ? "—" : fmt.two(e.mape) + "%",
                  "days with demand only",
                ],
                [
                  "Workspace processing",
                  `${ws.processingMs} ms`,
                  "queries + all forecasts",
                ],
                [
                  "Usability responses",
                  `${e.feedback.responses}`,
                  e.feedback.responses
                    ? `Ease ${fmt.two(e.feedback.ease)} · Usefulness ${fmt.two(e.feedback.usefulness)} / 5`
                    : "No responses yet",
                ],
              ].map(([label, value, note]) => (
                <Grid key={label} size={{ xs: 6, sm: 4 }}>
                  <Typography variant="body2" color="text.secondary">
                    {label}
                  </Typography>
                  <Typography sx={{ fontSize: 22, fontWeight: 650 }}>
                    {value}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {note}
                  </Typography>
                </Grid>
              ))}
            </Grid>
            <Typography
              variant="caption"
              color="text.secondary"
              sx={{ display: "block", mt: 2 }}
            >
              Errors are rolling one-step-ahead errors (each prediction made
              before the day was observed), not an independent hold-out test.
              Inventory cost savings require a baseline comparison and are not
              claimed here.
            </Typography>
          </Section>
        </Grid>
        <Grid size={{ xs: 12, md: 5 }}>
          <Section
            title="Share your feedback"
            subtitle="A short ease-of-use and usefulness survey (1 = poor, 5 = excellent)"
          >
            <Box
              component="form"
              sx={{ display: "grid", gap: 2 }}
              onSubmit={async (ev) => {
                ev.preventDefault();
                try {
                  await api("feedback", "POST", { ease, usefulness, comments });
                  setMessage({
                    ok: true,
                    text: "Thank you. Your response was recorded.",
                  });
                  setComments("");
                  router.refresh();
                } catch (err) {
                  setMessage({ ok: false, text: (err as Error).message });
                }
              }}
            >
              {message && (
                <Alert severity={message.ok ? "success" : "error"}>
                  {message.text}
                </Alert>
              )}
              <TextField
                select
                label="The system is easy to use"
                value={ease}
                onChange={(ev) => setEase(Number(ev.target.value))}
              >
                {[5, 4, 3, 2, 1].map((n) => (
                  <MenuItem key={n} value={n}>
                    {n}
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                select
                label="The system is useful for inventory decisions"
                value={usefulness}
                onChange={(ev) => setUsefulness(Number(ev.target.value))}
              >
                {[5, 4, 3, 2, 1].map((n) => (
                  <MenuItem key={n} value={n}>
                    {n}
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                label="Comments (optional)"
                multiline
                minRows={2}
                value={comments}
                onChange={(ev) => setComments(ev.target.value)}
              />
              <Box>
                <Button type="submit" variant="contained">
                  Submit feedback
                </Button>
              </Box>
            </Box>
          </Section>
        </Grid>
      </Grid>
    </>
  );
}
