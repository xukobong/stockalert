import AppShell from "@/components/AppShell";
import TeamView from "@/components/TeamView";
import { loadWorkspace } from "@/lib/page";
import { pool } from "@/lib/db";
import type { TeamMember } from "@/lib/types";

export default async function Page() {
  const { ws, user } = await loadWorkspace();
  const users =
    user.role === "admin"
      ? (
          await pool.query<TeamMember>(
            "SELECT id, name, email, role, active, created_at FROM users ORDER BY created_at",
          )
        ).rows
      : null;
  return (
    <AppShell ws={ws} crumb="People & access">
      <TeamView users={users} />
    </AppShell>
  );
}
