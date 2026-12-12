"use client";
import NextLink from "next/link";
import { Box, Link, Paper, Typography } from "@mui/material";
import Brand from "@/components/Brand";

export default function About() {
  return (
    <Box
      sx={{ minHeight: "100vh", display: "grid", placeItems: "center", p: 2 }}
    >
      <Paper sx={{ p: { xs: 3, sm: 5 }, maxWidth: 640 }}>
        <Brand />
        <Typography variant="h1" sx={{ mt: 4 }}>
          About StockAlert
        </Typography>
        <Typography sx={{ mt: 2 }} color="text.secondary">
          StockAlert is a web-based inventory management system for small and
          medium-sized organisations. It records products and stock movements,
          forecasts daily demand with Simple Exponential Smoothing, and turns
          those forecasts into reorder points, safety stock and replenishment
          suggestions with in-app stock alerts.
        </Typography>
        <Typography sx={{ mt: 2 }} color="text.secondary">
          Accounts are created by a workspace administrator. There is no public
          registration.
        </Typography>
        <Link
          component={NextLink}
          href="/login"
          sx={{ display: "inline-block", mt: 3 }}
        >
          Back to sign in
        </Link>
      </Paper>
    </Box>
  );
}
