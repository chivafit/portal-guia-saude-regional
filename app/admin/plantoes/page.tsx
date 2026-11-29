import { adminMetadata } from "@/lib/admin/meta";
import { AdminRouteView } from "@/components/admin/Pages";

export const metadata = adminMetadata("Farmácias de plantão");

export default function Page() {
  return <AdminRouteView route="pharmacy_shifts" />;
}
