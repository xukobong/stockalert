import { Box, Typography } from "@mui/material";
import Inventory2Outlined from "@mui/icons-material/Inventory2Outlined";

export default function Brand() {
  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: 1.25 }}>
      <Box
        sx={{
          width: 34,
          height: 34,
          borderRadius: 2,
          bgcolor: "primary.main",
          color: "#fff",
          display: "grid",
          placeItems: "center",
        }}
      >
        <Inventory2Outlined fontSize="small" />
      </Box>
      <Typography
        sx={{ fontSize: 22, fontWeight: 700, letterSpacing: "-0.03em" }}
      >
        StockAlert
        <Box component="span" sx={{ color: "primary.main" }}>
          .
        </Box>
      </Typography>
    </Box>
  );
}
