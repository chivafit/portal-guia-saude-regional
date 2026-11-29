import { adminMetadata } from "@/lib/admin/meta";
import { AdminRouteView } from "@/components/admin/Pages";

export const metadata = adminMetadata("Revistas");

export default function Page() {
  return <AdminRouteView route="magazines" />;
}
