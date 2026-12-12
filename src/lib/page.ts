import { redirect } from "next/navigation";
import { currentUser } from "./auth";
import { workspace } from "./data";

export async function loadWorkspace() {
  const user = await currentUser();
  if (!user) redirect("/login");
  return { user, ws: await workspace(user) };
}
