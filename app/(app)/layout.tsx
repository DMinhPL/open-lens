import { Suspense } from "react";
import { cookies } from "next/headers";
import { Sidebar } from "@/components/layout/sidebar";
import { Topbar } from "@/components/layout/topbar";
import { FiltersProvider } from "@/core/filters-context";
import { ModeProvider } from "@/core/mode-context";
import { APP_MODE_COOKIE, parseAppMode } from "@/core/mode-cookie";
import { SidebarProvider } from "@/core/sidebar-context";
import { UserBootstrap } from "@/components/user-bootstrap";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const initialMode = parseAppMode((await cookies()).get(APP_MODE_COOKIE)?.value) ?? "member";

  return (
    <ModeProvider initialMode={initialMode}>
      {/* FiltersProvider reads the URL query string (useSearchParams), which needs Suspense. */}
      <Suspense fallback={null}>
      <FiltersProvider>
        <SidebarProvider>
          <UserBootstrap />
          <div className="app-layout flex min-h-screen w-full">
            <Sidebar />
            <div className="app-layout-main flex min-w-0 flex-1 flex-col">
              <Topbar />
              <main className="main-layout-container app-layout__main flex-1 overflow-x-hidden p-4 md:p-6">{children}</main>
            </div>
          </div>
        </SidebarProvider>
      </FiltersProvider>
      </Suspense>
    </ModeProvider>
  );
}
