import { adminMetadata } from "@/lib/admin/meta";
import { AdminRouteView } from "@/components/admin/Pages";

export const metadata = adminMetadata("Anunciantes");

export default function Page() {
  return <AdminRouteView route="advertisers" />;
}
