import type { Metadata, Viewport } from "next";
import { isAdmin } from "@/lib/auth";
import AdminLogin from "@/components/AdminLogin";
import Dashboard from "@/components/Dashboard";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Midnight Dashboard",
  robots: { index: false, follow: false },
  manifest: "/dashboard.webmanifest",
  appleWebApp: { capable: true, title: "Midnight", statusBarStyle: "black-translucent" },
  icons: { icon: "/dash-icon-192.png", apple: "/dash-icon-180.png" },
};

export const viewport: Viewport = { themeColor: "#111316" };

// A small, self-refreshing view of what is new on the site. Install it as an app for a desktop "widget".
export default function DashboardPage({ searchParams }: { searchParams: { error?: string } }) {
  if (!isAdmin()) {
    return (
      <div className="dash-login">
        <AdminLogin error={searchParams.error} next="/admin/dashboard" title="Midnight Dashboard" />
      </div>
    );
  }
  return <Dashboard />;
}
