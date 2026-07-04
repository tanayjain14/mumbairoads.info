import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import TenderPanel from "../TenderPanel";
import type { ActiveTender } from "@/lib/data/types";

const mockTenders: ActiveTender[] = [
  {
    refNo: "AMC(P)/684",
    tenderId: "2026_MCGM_1299887_2",
    title: "Supply of coldmix for monsoon",
    workDescription: "Supply of Cold Mix for filling potholes in 26 ward offices.",
    category: "Miscellaneous Works / Supply of Coldmix",
    estValueRupees: 30000000,
    emdRupees: 300000,
    ePublishedDate: "30-Jun-2026 11:00 AM",
    closingDate: "06-Jul-2026 04:00 PM",
    openingDate: "07-Jul-2026 04:00 PM",
    orgChain: "Municipal Corporation of Greater Mumbai||Roads and Traffic Department||Deputy Chief Engineer (Roads) City",
    wardHint: null,
  },
  {
    refNo: "AC-216",
    tenderId: "2026_MCGM_1314001_1",
    title: "Mastic asphalt patches below 9 metres",
    workDescription: "Attending pothole bad patches in A, B, C, D and E Wards.",
    category: "Civil Works - Roads / Attending Pothole-Bad Patches",
    estValueRupees: 18500000,
    emdRupees: 185000,
    ePublishedDate: "04-Jul-2026 11:00 AM",
    closingDate: "11-Jul-2026 04:00 PM",
    openingDate: "13-Jul-2026 04:10 PM",
    orgChain: "Municipal Corporation of Greater Mumbai||Roads and Traffic Department||Deputy Chief Engineer (Roads) City",
    wardHint: "A/B/C/D/E",
  },
  {
    refNo: "AC-215",
    tenderId: "2026_MCGM_1313999_1",
    title: "Mastic asphalt patches above 9 metres",
    workDescription: "Mastic asphalt patches above 9 metres",
    category: "Civil Works - Roads / Attending Pothole-Bad Patches",
    estValueRupees: null,
    emdRupees: 204000,
    ePublishedDate: "04-Jul-2026 11:00 AM",
    closingDate: "11-Jul-2026 04:00 PM",
    openingDate: "13-Jul-2026 04:10 PM",
    orgChain: "Municipal Corporation of Greater Mumbai||Roads and Traffic Department||Deputy Chief Engineer (Roads) City",
    wardHint: "A/B/C/D/E",
  },
];

describe("TenderPanel", () => {
  it("renders an empty state when no active tenders are passed", () => {
    render(<TenderPanel tenders={[]} />);

    expect(screen.getByText("Open BMC Roads tenders from mahatenders.gov.in will appear here when any are published.")).toBeInTheDocument();
  });

  it("renders open tender rows", () => {
    render(<TenderPanel tenders={mockTenders} />);

    expect(screen.getByRole("heading", { name: "Open tenders" })).toBeInTheDocument();
    expect(screen.getByText("Supply of coldmix for monsoon")).toBeInTheDocument();
    expect(screen.getByText("Mastic asphalt patches below 9 metres")).toBeInTheDocument();
    expect(screen.getByText("Attending pothole bad patches in A, B, C, D and E Wards.")).toBeInTheDocument();
  });

  it("renders rows in the scraper-provided order", () => {
    render(<TenderPanel tenders={mockTenders} />);

    const rows = screen.getAllByRole("listitem");
    expect(rows[0]).toHaveTextContent("Supply of coldmix");
    expect(rows[1]).toHaveTextContent("AC-216");
    expect(rows[2]).toHaveTextContent("AC-215");
  });

  it("renders count, total listed value, and next close", () => {
    render(<TenderPanel tenders={mockTenders} />);

    expect(screen.getByText("3")).toBeInTheDocument();
    expect(screen.getByText("₹4.8 Cr")).toBeInTheDocument();
    expect(screen.getAllByText("06-Jul-2026 04:00 PM").length).toBeGreaterThan(0);
  });

  it("renders value, department, ward hint, category, ref, and tender id", () => {
    render(<TenderPanel tenders={mockTenders} />);

    expect(screen.getByText("₹1.9 Cr")).toBeInTheDocument();
    expect(screen.getAllByText("Deputy Chief Engineer (Roads) City")).toHaveLength(3);
    expect(screen.getAllByText("A/B/C/D/E")).toHaveLength(2);
    expect(screen.getAllByText("Civil Works - Roads / Attending Pothole-Bad Patches")).toHaveLength(2);
    expect(screen.getByText("AC-216")).toBeInTheDocument();
    expect(screen.getByText("2026_MCGM_1314001_1")).toBeInTheDocument();
  });

  it("shows a dash when estimated value is unavailable", () => {
    render(<TenderPanel tenders={mockTenders} />);

    const unavailableValueRow = screen.getByText("AC-215").closest("article");
    expect(unavailableValueRow).toHaveTextContent("-");
    expect(unavailableValueRow).toHaveTextContent("Listed value");
  });
});
