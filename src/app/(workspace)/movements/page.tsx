import AppShell from "@/components/AppShell";
import MovementsView from "@/components/MovementsView";
import { loadWorkspace } from "@/lib/page";

export default async function Page() {
  const { ws } = await loadWorkspace();
  return (
    <AppShell ws={ws} crumb="Stock movements">
      <MovementsView />
    </AppShell>
  );
}
