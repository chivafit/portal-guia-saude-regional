import { adminMetadata } from "@/lib/admin/meta";
import { AdminRouteView } from "@/components/admin/Pages";

export const metadata = adminMetadata("Benefícios dos planos");

export default function Page() {
  return <AdminRouteView route="plan_benefits" />;
}
