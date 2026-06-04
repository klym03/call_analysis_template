"use client";

import { useSearchParams, useRouter } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { StagesTab } from "@/components/settings/stages-tab";
import { ManagersTab } from "@/components/settings/managers-tab";
import { AdminsTab } from "@/components/settings/admins-tab";
import { SystemSection } from "@/components/settings/system-section";

const VALID_TABS = [
  "stages",
  "managers",
  "admins",
  "other",
] as const;
type TabValue = (typeof VALID_TABS)[number];

export default function SettingsPage() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const tabParam = searchParams.get("tab") as TabValue | null;
  const activeTab: TabValue =
    tabParam && VALID_TABS.includes(tabParam) ? tabParam : "stages";

  const handleTabChange = (value: string) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", value);
    router.replace(`/settings?${params.toString()}`);
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Налаштування" />

      <Tabs value={activeTab} onValueChange={handleTabChange}>
        <TabsList>
          <TabsTrigger value="stages">Етапи та критерії</TabsTrigger>
          <TabsTrigger value="managers">Локацiї та менеджери</TabsTrigger>
          <TabsTrigger value="admins">Адміністратори</TabsTrigger>
          <TabsTrigger value="other">Інше</TabsTrigger>
        </TabsList>

        <TabsContent value="stages">
          <StagesTab />
        </TabsContent>
        <TabsContent value="managers">
          <ManagersTab />
        </TabsContent>
        <TabsContent value="admins">
          <AdminsTab />
        </TabsContent>
        <TabsContent value="other">
          <SystemSection />
        </TabsContent>
      </Tabs>
    </div>
  );
}
