"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Alert,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import Add from "@mui/icons-material/Add";
import type { TeamMember } from "@/lib/types";
import { fmt, roleLabel } from "@/lib/format";
import { useWorkspace } from "./AppShell";
import { api } from "./api";
import { PageHeader } from "./ui";

type Edit = { kind: "add" } | { kind: "password"; user: TeamMember } | null;

export default function TeamView({ users }: { users: TeamMember[] | null }) {
  const ws = useWorkspace();
  const router = useRouter();
  const [edit, setEdit] = useState<Edit>(null);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    name: "",
    email: "",
    role: "manager",
    password: "",
  });
  async function run(work: () => Promise<unknown>, close = true) {
    setError("");
    try {
      await work();
      if (close) setEdit(null);
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  if (!users)
    return (
      <>
        <PageHeader title="People & access" />
        <Alert severity="info">
          Only administrators can manage accounts. You are signed in as a{" "}
          {roleLabel[ws.user.role].toLowerCase()}.
        </Alert>
      </>
    );
  return (
    <>
      <PageHeader
        title="People & access"
        subtitle="Administrators create accounts and assign roles. Role, status and password changes sign the person out everywhere."
        actions={
          <Button
            variant="contained"
            startIcon={<Add />}
            onClick={() => {
              setForm({ name: "", email: "", role: "manager", password: "" });
              setEdit({ kind: "add" });
            }}
          >
            Add person
          </Button>
        }
      />
      {error && !edit && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}
      <Paper sx={{ overflow: "hidden" }}>
        <TableContainer>
          <Table sx={{ minWidth: 760 }}>
            <TableHead>
              <TableRow>
                <TableCell>Name</TableCell>
                <TableCell>Role</TableCell>
                <TableCell>Status</TableCell>
                <TableCell>Added</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {users.map((u) => (
                <TableRow key={u.id}>
                  <TableCell>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {u.name}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {u.email}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <TextField
                      select
                      size="small"
                      value={u.role}
                      disabled={u.id === ws.user.id}
                      slotProps={{
                        htmlInput: { "aria-label": `Role for ${u.name}` },
                      }}
                      onChange={(e) =>
                        run(() =>
                          api("users/" + u.id, "PATCH", {
                            role: e.target.value,
                          }),
                        )
                      }
                    >
                      {Object.entries(roleLabel).map(([k, v]) => (
                        <MenuItem key={k} value={k}>
                          {v}
                        </MenuItem>
                      ))}
                    </TextField>
                  </TableCell>
                  <TableCell>
                    <Chip
                      size="small"
                      label={u.active ? "Active" : "Deactivated"}
                      color={u.active ? "success" : "default"}
                      variant="outlined"
                    />
                  </TableCell>
                  <TableCell>{fmt.date(u.created_at)}</TableCell>
                  <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                    <Button
                      size="small"
                      onClick={() => {
                        setForm({ ...form, password: "" });
                        setEdit({ kind: "password", user: u });
                      }}
                    >
                      Reset password
                    </Button>
                    {u.id !== ws.user.id && (
                      <Button
                        size="small"
                        color={u.active ? "error" : "primary"}
                        onClick={() =>
                          run(() =>
                            api("users/" + u.id, "PATCH", {
                              active: !u.active,
                            }),
                          )
                        }
                      >
                        {u.active ? "Deactivate" : "Reactivate"}
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
        Admin: everything, including people and settings. Manager: products and
        stock movements. Viewer: read-only access and exports.
      </Typography>
      {edit && (
        <Dialog open onClose={() => setEdit(null)} fullWidth maxWidth="xs">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (edit.kind === "add") run(() => api("users", "POST", form));
              else
                run(() =>
                  api("users/" + edit.user.id, "PATCH", {
                    password: form.password,
                  }),
                );
            }}
          >
            <DialogTitle>
              {edit.kind === "add"
                ? "Add person"
                : `Reset password for ${edit.user.name}`}
            </DialogTitle>
            <DialogContent
              sx={{ display: "grid", gap: 2, pt: "8px !important" }}
            >
              {error && <Alert severity="error">{error}</Alert>}
              {edit.kind === "add" && (
                <>
                  <TextField
                    label="Full name"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                  />
                  <TextField
                    label="Email"
                    type="email"
                    required
                    value={form.email}
                    onChange={(e) =>
                      setForm({ ...form, email: e.target.value })
                    }
                  />
                  <TextField
                    select
                    label="Role"
                    value={form.role}
                    onChange={(e) => setForm({ ...form, role: e.target.value })}
                  >
                    {Object.entries(roleLabel).map(([k, v]) => (
                      <MenuItem key={k} value={k}>
                        {v}
                      </MenuItem>
                    ))}
                  </TextField>
                </>
              )}
              <TextField
                label={
                  edit.kind === "add" ? "Temporary password" : "New password"
                }
                type="password"
                required
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                helperText="12–128 characters. Share it securely."
              />
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 2 }}>
              <Button onClick={() => setEdit(null)}>Cancel</Button>
              <Button type="submit" variant="contained">
                {edit.kind === "add" ? "Create account" : "Reset password"}
              </Button>
            </DialogActions>
          </form>
        </Dialog>
      )}
    </>
  );
}
