import AppShell from "@/components/AppShell";
import InventoryView from "@/components/InventoryView";
import { loadWorkspace } from "@/lib/page";

export default async function Page() {
  const { ws } = await loadWorkspace();
  return (
    <AppShell ws={ws} crumb="Inventory">
      <InventoryView />
    </AppShell>
  );
}
