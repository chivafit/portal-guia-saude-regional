import { adminMetadata } from "@/lib/admin/meta";
import { AdminRouteView } from "@/components/admin/Pages";

export const metadata = adminMetadata("Veiculações");

export default function Page() {
  return <AdminRouteView route="ad_bookings" />;
}
