import { preload } from "react-dom";
import Dashboard from "@/components/Dashboard";
import { todayIST } from "@/lib/data/derive";
import { deletedRoads, ledgerAliases } from "@/lib/data/ledger";
import { dashboardProjectsJson } from "@/lib/data/road-evidence";
import {
  loadStaticActiveTenders,
  loadStaticLedger,
  loadStaticRoadData,
  roadsGeoJsonUrl,
} from "@/lib/data/static-load";

// Rebuilt by every daily data commit. The client re-derives statuses against its own IST date
// after hydration, so views between IST midnight and the next deploy stay correct.
export const dynamic = "force-static";

export default function DashboardPage() {
  const { projects, meta } = loadStaticRoadData();
  const activeTenders = loadStaticActiveTenders();
  const ledger = loadStaticLedger();
  const roadsUrl = roadsGeoJsonUrl();

  // Start the geometry download alongside the JS bundle instead of after hydration.
  preload(roadsUrl, { as: "fetch", crossOrigin: "anonymous" });

  return (
    <Dashboard
      projectsJson={dashboardProjectsJson(projects)}
      meta={meta}
      activeTenders={activeTenders.tenders}
      activeTendersScrapedAt={activeTenders.scrapedAt}
      renderedTodayIST={todayIST()}
      roadsUrl={roadsUrl}
      roadIdAliases={ledgerAliases(ledger)}
      deletedRoadIds={deletedRoads(ledger).map((road) => road.id)}
    />
  );
}
