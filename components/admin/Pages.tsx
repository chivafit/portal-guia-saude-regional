"use client";

import { RESOURCES } from "@/lib/admin/resources";
import { AdminPage } from "./AdminShell";
import { ResourcePage } from "./ResourceViews";
import { ApprovedCatalog } from "./ApprovedCatalog";
import { CommercialPipeline } from "./CommercialPipeline";
import { CommercialOverview } from "./CommercialOverview";
import { DashboardScreen, QualityScreen, ReportsScreen } from "./Overview";
import { CalendarPanel, CityAssociations, EmergencyScreen, HighlightsScreen, ProfessionalRelated, RequestsScreen } from "./Operations";
import { AdvertiserContracts, ContractExtras, FinanceScreen, PlanBenefits } from "./Finance";
import { AuditScreen, MediaScreen, PermissionsScreen, SettingsScreen, UsersScreen } from "./Settings";

export type AdminRoute =
  | "dashboard" | "quality" | "reports" | "professionals" | "organizations" | "specialties" | "insurance_plans" | "cities"
  | "articles" | "magazines" | "podcasts" | "media" | "pharmacy_shifts" | "health_events" | "emergency" | "advertisers"
  | "commercial_plans" | "highlights" | "requests" | "users" | "permissions" | "audit" | "settings"
  | "finance" | "plan_benefits" | "commercial_promotions" | "commercial_contracts" | "commercial_payments" | "ad_inventory" | "ad_bookings";

/** Ponto de entrada de cada rota do painel (as páginas em app/admin só escolhem o módulo). */
export function AdminRouteView({ route }: { route: AdminRoute }) {
  switch (route) {
    case "dashboard": return <AdminPage><DashboardScreen /></AdminPage>;
    case "quality": return <AdminPage need="directory.read_private"><QualityScreen /></AdminPage>;
    case "reports": return <AdminPage need={["directory.read_private", "content.manage", "commercial.read_metrics", "requests.review"]}><ReportsScreen /></AdminPage>;
    case "media": return <AdminPage need={["media.manage", "media.editorial", "media.commercial", "submissions.review"]}><MediaScreen /></AdminPage>;
    case "emergency": return <AdminPage need="directory.read_private"><EmergencyScreen /></AdminPage>;
    case "highlights": return <AdminPage need={["commercial.highlights", "directory.manage"]}><HighlightsScreen /></AdminPage>;
    case "requests": return <AdminPage need="requests.review"><RequestsScreen /></AdminPage>;
    case "users": return <AdminPage need="users.read"><UsersScreen /></AdminPage>;
    case "permissions": return <AdminPage need="users.read"><PermissionsScreen /></AdminPage>;
    case "audit": return <AdminPage need="audit.read"><AuditScreen /></AdminPage>;
    case "settings": return <AdminPage><SettingsScreen /></AdminPage>;
    case "finance": return <AdminPage need={["commercial.manage", "commercial.read_metrics"]}><FinanceScreen /></AdminPage>;
    case "commercial_contracts": {
      const resource = RESOURCES.commercial_contracts;
      return <AdminPage need={resource.readPermission}><ResourcePage resource={resource} editorExtra={(id) => <ContractExtras id={id} />} /></AdminPage>;
    }
    case "advertisers": {
      const resource = RESOURCES.advertisers;
      return <AdminPage need={resource.readPermission}><ResourcePage resource={resource} listExtra={<><CommercialOverview /><CommercialPipeline /></>} editorExtra={(id) => <AdvertiserContracts id={id} />} /></AdminPage>;
    }
    case "commercial_plans": {
      const resource = RESOURCES.commercial_plans;
      return <AdminPage need={resource.readPermission}><ResourcePage resource={resource} listExtra={<ApprovedCatalog />} editorExtra={(id) => <PlanBenefits id={id} />} /></AdminPage>;
    }
    case "pharmacy_shifts": {
      const resource = RESOURCES.pharmacy_shifts;
      return <AdminPage need={resource.readPermission}><ResourcePage resource={resource}
        listExtra={<CalendarPanel table="pharmacy_shifts" path={resource.path} titleKey="organization.name" select="id, starts_at, ends_at, organization_id, organization:organizations(name)" />} /></AdminPage>;
    }
    case "health_events": {
      const resource = RESOURCES.health_events;
      return <AdminPage need={resource.readPermission}><ResourcePage resource={resource}
        listExtra={<CalendarPanel table="health_events" path={resource.path} titleKey="title" select="id, title, starts_at, ends_at" />} /></AdminPage>;
    }
    case "cities": {
      const resource = RESOURCES.cities;
      return <AdminPage need={resource.readPermission}><ResourcePage resource={resource} editorExtra={(id) => <CityAssociations id={id} />} /></AdminPage>;
    }
    case "professionals": {
      const resource = RESOURCES.professionals;
      return <AdminPage need={resource.readPermission}><ResourcePage resource={resource} editorExtra={(id) => <ProfessionalRelated id={id} />} /></AdminPage>;
    }
    default: {
      const resource = RESOURCES[route];
      return <AdminPage need={resource.readPermission}><ResourcePage resource={resource} /></AdminPage>;
    }
  }
}
