import { adminMetadata } from "@/lib/admin/meta";
import { AdminRouteView } from "@/components/admin/Pages";

export const metadata = adminMetadata("Usuários");

export default function Page() {
  return <AdminRouteView route="users" />;
}
