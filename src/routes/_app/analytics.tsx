import { createFileRoute, Outlet } from "@tanstack/react-router";

export const Route = createFileRoute("/_app/analytics")({
  head: () => ({ meta: [{ title: "Analytics · RIZZ" }] }),
  component: function AnalyticsLayout() {
    return <Outlet />;
  },
});
