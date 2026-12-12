"use client";
import { createTheme } from "@mui/material/styles";

export const theme = createTheme({
  palette: {
    primary: {
      main: "#0E7A57",
      dark: "#0A5E43",
      light: "#E6F4EE",
      contrastText: "#fff",
    },
    secondary: { main: "#5A6C9A" },
    warning: { main: "#D69E2E" },
    error: { main: "#C0392B" },
    background: { default: "#F6F8F7", paper: "#FFFFFF" },
    text: { primary: "#17211D", secondary: "#56635E" },
    divider: "#E4E9E7",
  },
  shape: { borderRadius: 10 },
  typography: {
    fontFamily:
      'Inter, "Segoe UI", Roboto, "Helvetica Neue", Arial, "Noto Sans", sans-serif',
    h1: { fontSize: "1.9rem", fontWeight: 600, letterSpacing: "-0.02em" },
    h2: { fontSize: "1.15rem", fontWeight: 600 },
    h3: { fontSize: "1rem", fontWeight: 600 },
    button: { textTransform: "none", fontWeight: 600 },
    overline: { letterSpacing: "0.12em", fontWeight: 600 },
  },
  components: {
    MuiPaper: {
      defaultProps: { elevation: 0 },
      styleOverrides: { root: { border: "1px solid #E4E9E7" } },
    },
    MuiButton: { defaultProps: { disableElevation: true } },
    MuiTableCell: {
      styleOverrides: {
        head: {
          fontSize: "0.72rem",
          letterSpacing: "0.08em",
          textTransform: "uppercase",
          color: "#56635E",
          fontWeight: 600,
        },
      },
    },
    MuiDialog: { styleOverrides: { paper: { border: "none" } } },
  },
});
