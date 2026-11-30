import { AdminPage } from "@/components/admin/AdminShell";
import { adminMetadata } from "@/lib/admin/meta";
import { PublicationLab } from "./publication-lab";

export const metadata = adminMetadata("Publicação de laboratório");

export default function Page() {
  return <AdminPage need="content.publish"><PublicationLab /></AdminPage>;
}
