import { adminMetadata } from "@/lib/admin/meta";
import { AdminRouteView } from "@/components/admin/Pages";

export const metadata = adminMetadata("Espaços publicitários");

export default function Page() {
  return <AdminRouteView route="ad_inventory" />;
}
