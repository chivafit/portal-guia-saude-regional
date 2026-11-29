import { adminMetadata } from "@/lib/admin/meta";
import { AdminRouteView } from "@/components/admin/Pages";

export const metadata = adminMetadata("Serviços de emergência");

export default function Page() {
  return <AdminRouteView route="emergency" />;
}
