import { adminMetadata } from "@/lib/admin/meta";
import { AdminRouteView } from "@/components/admin/Pages";

export const metadata = adminMetadata("Pagamentos");

export default function Page() {
  return <AdminRouteView route="commercial_payments" />;
}
