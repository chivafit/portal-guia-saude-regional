import { adminMetadata } from "@/lib/admin/meta";
import { AdminRouteView } from "@/components/admin/Pages";

export const metadata = adminMetadata("Especialidades");

export default function Page() {
  return <AdminRouteView route="specialties" />;
}
