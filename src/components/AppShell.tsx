"use client";
import { createContext, useContext, useEffect, useState } from "react";
import NextLink from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  AppBar,
  Avatar,
  Badge,
  Box,
  Button,
  Divider,
  Drawer,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Toolbar,
  Tooltip,
  Typography,
} from "@mui/material";
import DashboardOutlined from "@mui/icons-material/DashboardOutlined";
import Inventory2Outlined from "@mui/icons-material/Inventory2Outlined";
import SwapVert from "@mui/icons-material/SwapVert";
import AutoGraph from "@mui/icons-material/AutoGraph";
import NotificationsNoneOutlined from "@mui/icons-material/NotificationsNoneOutlined";
import DescriptionOutlined from "@mui/icons-material/DescriptionOutlined";
import GroupOutlined from "@mui/icons-material/GroupOutlined";
import SettingsOutlined from "@mui/icons-material/SettingsOutlined";
import Logout from "@mui/icons-material/Logout";
import Menu from "@mui/icons-material/Menu";
import Refresh from "@mui/icons-material/Refresh";
import Add from "@mui/icons-material/Add";
import type { Workspace } from "@/lib/types";
import { roleLabel } from "@/lib/format";
import Brand from "./Brand";
import { MovementDialog } from "./Dialogs";
import { api } from "./api";

const WIDTH = 248;
const Ctx = createContext<Workspace | null>(null);
export const useWorkspace = () => useContext(Ctx)!;

const nav = [
  {
    section: "Workspace",
    items: [
      { href: "/", label: "Overview", icon: <DashboardOutlined /> },
      { href: "/inventory", label: "Inventory", icon: <Inventory2Outlined /> },
      { href: "/movements", label: "Stock movements", icon: <SwapVert /> },
      { href: "/forecasts", label: "Demand forecasts", icon: <AutoGraph /> },
      {
        href: "/alerts",
        label: "Stock alerts",
        icon: <NotificationsNoneOutlined />,
        badge: true,
      },
      { href: "/reports", label: "Reports", icon: <DescriptionOutlined /> },
    ],
  },
  {
    section: "Management",
    items: [
      { href: "/team", label: "People & access", icon: <GroupOutlined /> },
      { href: "/settings", label: "Settings", icon: <SettingsOutlined /> },
    ],
  },
];

export default function AppShell({
  ws,
  crumb,
  children,
}: {
  ws: Workspace;
  crumb: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [record, setRecord] = useState(false);
  const canEdit = ws.user.role !== "viewer";
  useEffect(() => {
    const t = setInterval(() => router.refresh(), 30000);
    return () => clearInterval(t);
  }, [router]);
  useEffect(() => setOpen(false), [pathname]);

  const initials = ws.settings.organization
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
  const sidebar = (
    <Box
      sx={{ display: "flex", flexDirection: "column", height: "100%", p: 2.5 }}
    >
      <Box sx={{ px: 0.5, py: 1 }}>
        <Brand />
      </Box>
      <Box
        sx={{
          mt: 3,
          p: 1.5,
          border: 1,
          borderColor: "divider",
          borderRadius: 2,
          display: "flex",
          gap: 1.5,
          alignItems: "center",
        }}
      >
        <Avatar
          variant="rounded"
          sx={{
            bgcolor: "#F1F4F3",
            color: "text.secondary",
            width: 34,
            height: 34,
            fontSize: 13,
          }}
        >
          {initials}
        </Avatar>
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
            {ws.settings.organization}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            Inventory workspace
          </Typography>
        </Box>
      </Box>
      {nav.map((group) => (
        <Box
          key={group.section}
          component="nav"
          aria-label={group.section}
          sx={{ mt: 3 }}
        >
          <Typography
            variant="overline"
            color="text.secondary"
            sx={{ px: 1.5, fontSize: 11 }}
          >
            {group.section}
          </Typography>
          <List dense disablePadding>
            {group.items.map((item) => {
              const active =
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href);
              return (
                <ListItemButton
                  key={item.href}
                  component={NextLink}
                  href={item.href}
                  selected={active}
                  aria-current={active ? "page" : undefined}
                  sx={{
                    borderRadius: 2,
                    my: 0.25,
                    py: 1,
                    "&.Mui-selected": {
                      bgcolor: "primary.light",
                      color: "primary.dark",
                      fontWeight: 600,
                    },
                  }}
                >
                  <ListItemIcon
                    sx={{
                      minWidth: 34,
                      color: active ? "primary.main" : "text.secondary",
                    }}
                  >
                    {item.icon}
                  </ListItemIcon>
                  <ListItemText
                    primary={item.label}
                    slotProps={{
                      primary: {
                        sx: { fontSize: 14, fontWeight: active ? 600 : 400 },
                      },
                    }}
                  />
                  {item.badge && ws.alerts.length > 0 && (
                    <Box
                      component="span"
                      aria-hidden
                      sx={{
                        fontSize: 11,
                        px: 0.9,
                        py: 0.2,
                        borderRadius: 1,
                        bgcolor: "#FFF4DE",
                        color: "#B7791F",
                      }}
                    >
                      {ws.alerts.length}
                    </Box>
                  )}
                </ListItemButton>
              );
            })}
          </List>
        </Box>
      ))}
      <Box sx={{ flex: 1 }} />
      <Box sx={{ p: 1.5, bgcolor: "#F1F4F3", borderRadius: 2, mb: 2 }}>
        <Typography
          variant="caption"
          sx={{
            fontWeight: 600,
            display: "flex",
            alignItems: "center",
            gap: 0.75,
          }}
        >
          <Box
            component="span"
            sx={{
              width: 7,
              height: 7,
              borderRadius: "50%",
              bgcolor: "primary.main",
            }}
          />{" "}
          Connected workspace
        </Typography>
        <Typography variant="caption" color="text.secondary">
          Inventory refreshes every 30 seconds.
        </Typography>
      </Box>
      <Divider sx={{ mb: 1.5 }} />
      <Box sx={{ display: "flex", alignItems: "center", gap: 1.25 }}>
        <Avatar
          sx={{ width: 34, height: 34, bgcolor: "#17211D", fontSize: 14 }}
        >
          {ws.user.name[0]?.toUpperCase()}
        </Avatar>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
            {ws.user.name}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {roleLabel[ws.user.role]}
          </Typography>
        </Box>
        <Tooltip title="Sign out">
          <IconButton
            aria-label="Sign out"
            size="small"
            onClick={async () => {
              await api("auth/logout", "POST");
              router.replace("/login");
              router.refresh();
            }}
          >
            <Logout fontSize="small" />
          </IconButton>
        </Tooltip>
      </Box>
    </Box>
  );

  return (
    <Ctx.Provider value={ws}>
      <Box sx={{ display: "flex", minHeight: "100vh" }}>
        <Drawer
          variant="permanent"
          sx={{
            display: { xs: "none", md: "block" },
            width: WIDTH,
            flexShrink: 0,
            "& .MuiDrawer-paper": {
              width: WIDTH,
              borderRight: 1,
              borderColor: "divider",
            },
          }}
        >
          {sidebar}
        </Drawer>
        <Drawer
          variant="temporary"
          open={open}
          onClose={() => setOpen(false)}
          ModalProps={{ keepMounted: false }}
          sx={{
            display: { xs: "block", md: "none" },
            "& .MuiDrawer-paper": { width: WIDTH },
          }}
        >
          {sidebar}
        </Drawer>
        <Box
          sx={{
            flex: 1,
            minWidth: 0,
            display: "flex",
            flexDirection: "column",
          }}
        >
          <AppBar
            position="sticky"
            color="inherit"
            elevation={0}
            sx={{
              borderBottom: 1,
              borderColor: "divider",
              bgcolor: "background.paper",
            }}
          >
            <Toolbar sx={{ gap: 1, minHeight: { xs: 60, md: 72 } }}>
              <IconButton
                aria-label="Open menu"
                onClick={() => setOpen(true)}
                sx={{ display: { md: "none" } }}
              >
                <Menu />
              </IconButton>
              <Typography variant="body2" sx={{ flex: 1, minWidth: 0 }} noWrap>
                <Box
                  component="span"
                  color="text.secondary"
                  sx={{ display: { xs: "none", sm: "inline" } }}
                >
                  Workspace&nbsp;&nbsp;/&nbsp;&nbsp;
                </Box>
                <strong>{crumb}</strong>
              </Typography>
              <Tooltip title="Refresh">
                <IconButton
                  aria-label="Refresh"
                  onClick={() => router.refresh()}
                >
                  <Refresh />
                </IconButton>
              </Tooltip>
              <Tooltip title="Stock alerts">
                <IconButton
                  aria-label={`Stock alerts (${ws.alerts.length})`}
                  component={NextLink}
                  href="/alerts"
                >
                  <Badge
                    color="warning"
                    variant="dot"
                    invisible={!ws.alerts.length}
                  >
                    <NotificationsNoneOutlined />
                  </Badge>
                </IconButton>
              </Tooltip>
              {canEdit && (
                <Button
                  startIcon={<Add />}
                  onClick={() => setRecord(true)}
                  sx={{ display: { xs: "none", sm: "inline-flex" } }}
                >
                  Record stock
                </Button>
              )}
            </Toolbar>
          </AppBar>
          <Box
            component="main"
            sx={{
              p: { xs: 2, sm: 3, md: 4 },
              maxWidth: 1360,
              width: "100%",
              mx: "auto",
              flex: 1,
            }}
          >
            {children}
            <Box
              sx={{
                mt: 5,
                display: "flex",
                justifyContent: "space-between",
                gap: 2,
                flexWrap: "wrap",
              }}
            >
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{ letterSpacing: "0.06em" }}
              >
                STOCKALERT · INVENTORY INTELLIGENCE
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Updated {ws.generatedAt.slice(11, 16)} UTC · computed in{" "}
                {ws.processingMs} ms
              </Typography>
            </Box>
          </Box>
        </Box>
      </Box>
      {record && <MovementDialog onClose={() => setRecord(false)} />}
    </Ctx.Provider>
  );
}
