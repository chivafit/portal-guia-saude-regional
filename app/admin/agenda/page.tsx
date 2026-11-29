import { adminMetadata } from "@/lib/admin/meta";
import { AdminRouteView } from "@/components/admin/Pages";

export const metadata = adminMetadata("Agenda da saúde");

export default function Page() {
  return <AdminRouteView route="health_events" />;
}
