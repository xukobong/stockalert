"use client";
import { Box, Chip, Paper, Typography } from "@mui/material";
import { statusColor, statusLabel } from "@/lib/format";

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}) {
  return (
    <Box
      sx={{
        display: "flex",
        gap: 2,
        alignItems: { sm: "flex-end" },
        justifyContent: "space-between",
        flexDirection: { xs: "column", sm: "row" },
        mb: 3,
      }}
    >
      <Box>
        <Typography variant="h1" component="h1">
          {title}
        </Typography>
        {subtitle && (
          <Typography color="text.secondary" sx={{ mt: 0.75 }}>
            {subtitle}
          </Typography>
        )}
      </Box>
      {actions && (
        <Box sx={{ display: "flex", gap: 1.25, flexWrap: "wrap" }}>
          {actions}
        </Box>
      )}
    </Box>
  );
}

export function StatusChip({ status }: { status: string }) {
  const c = statusColor[status] ?? statusColor.healthy;
  return (
    <Chip
      size="small"
      label={statusLabel[status] ?? status}
      sx={{ bgcolor: c.bg, color: c.fg, fontWeight: 600, borderRadius: 1.5 }}
    />
  );
}

export function StatCard({
  label,
  value,
  note,
  icon,
  tone = "#0E7A57",
}: {
  label: string;
  value: string;
  note: string;
  icon: React.ReactNode;
  tone?: string;
}) {
  return (
    <Paper sx={{ p: 2.5, height: "100%" }}>
      <Box
        sx={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
        }}
      >
        <Typography variant="body2" color="text.secondary">
          {label}
        </Typography>
        <Box
          sx={{
            width: 34,
            height: 34,
            borderRadius: 1.5,
            display: "grid",
            placeItems: "center",
            bgcolor: tone + "1A",
            color: tone,
          }}
        >
          {icon}
        </Box>
      </Box>
      <Typography
        sx={{
          fontSize: 28,
          fontWeight: 650,
          mt: 1.5,
          letterSpacing: "-0.02em",
        }}
      >
        {value}
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
        {note}
      </Typography>
    </Paper>
  );
}

export function Section({
  title,
  subtitle,
  action,
  children,
  pad = true,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  pad?: boolean;
}) {
  return (
    <Paper
      sx={{
        height: "100%",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
      }}
    >
      <Box
        sx={{
          p: 2.5,
          pb: pad ? 1 : 2,
          display: "flex",
          justifyContent: "space-between",
          gap: 2,
          alignItems: "flex-start",
          flexWrap: "wrap",
        }}
      >
        <Box>
          <Typography variant="h2" component="h2">
            {title}
          </Typography>
          {subtitle && (
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
              {subtitle}
            </Typography>
          )}
        </Box>
        {action}
      </Box>
      <Box sx={{ px: pad ? 2.5 : 0, pb: pad ? 2.5 : 0, flex: 1, minWidth: 0 }}>
        {children}
      </Box>
    </Paper>
  );
}

export function Empty({ text }: { text: string }) {
  return (
    <Typography color="text.secondary" sx={{ py: 5, textAlign: "center" }}>
      {text}
    </Typography>
  );
}
