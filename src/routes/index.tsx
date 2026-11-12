import { createFileRoute, ClientOnly } from "@tanstack/react-router";
import { lazy, Suspense } from "react";

const App = lazy(() => import("@/app/App"));

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "SweetBox Manager — Sweet Box Manufacturing ERP" },
      { name: "description", content: "Manage raw material purchases, live stock, production BOM, ready box inventory, sales, wages and accounting for sweet box manufacturing." },
      { property: "og:title", content: "SweetBox Manager" },
      { property: "og:description", content: "Sweet box manufacturing management: purchases, stock, production, sales, labour and accounting." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Loading() {
  return <div className="min-h-screen bg-slate-900" />;
}

function Index() {
  return (
    <ClientOnly fallback={<Loading />}>
      <Suspense fallback={<Loading />}>
        <App />
      </Suspense>
    </ClientOnly>
  );
}
