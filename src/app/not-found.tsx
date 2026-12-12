"use client";
import NextLink from "next/link";
import { Box, Link, Typography } from "@mui/material";
export default function NotFound() {
  return (
    <Box
      sx={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        textAlign: "center",
        p: 2,
      }}
    >
      <Box>
        <Typography variant="h1">Page not found</Typography>
        <Link
          component={NextLink}
          href="/"
          sx={{ display: "inline-block", mt: 2 }}
        >
          Go to the overview
        </Link>
      </Box>
    </Box>
  );
}
