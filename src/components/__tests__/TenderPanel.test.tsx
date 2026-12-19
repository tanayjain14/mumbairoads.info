import { act, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import TenderPanel, { activeTenderClosingStatus } from "../TenderPanel";
import { parseIstClosingTimestamp } from "@/lib/data/mahatenders-date";
import type { ActiveTender } from "@/lib/data/types";

// Pinned to a moment before every mockTenders closing date so the shared fixtures
// all read as open; individual tests override the fixtures to exercise closed rows.
const NOW_MS = Date.parse("2026-07-01T04:00:00+05:30");
const SCRAPED_AT = "2026-06-30T22:00:00.000Z";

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

function makeTender(overrides: Partial<ActiveTender> = {}): ActiveTender {
  return {
    refNo: "AC-900",
    tenderId: "2026_MCGM_9000000_1",
    title: "Sample road works tender",
    workDescription: "Sample road works tender",
    category: "Civil Works - Roads",
    estValueRupees: 10000000,
    emdRupees: 100000,
    ePublishedDate: "01-Jun-2026 11:00 AM",
    closingDate: "20-Aug-2026 04:00 PM",
    openingDate: "22-Aug-2026 04:00 PM",
    orgChain: "Municipal Corporation of Greater Mumbai||Roads and Traffic Department||Deputy Chief Engineer (Roads) City",
    wardHint: null,
    ...overrides,
  };
}

describe("TenderPanel", () => {
  beforeEach(() => {
    vi.spyOn(Date, "now").mockReturnValue(NOW_MS);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("withholds totals for a future check and when an open tab crosses the freshness limit", () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    const { rerender } = render(<TenderPanel tenders={[]} scrapedAt={new Date(NOW_MS + 3600000).toISOString()} />);
    expect(screen.queryByText("Open")).not.toBeInTheDocument();
    rerender(<TenderPanel tenders={[]} scrapedAt={new Date(NOW_MS - 36 * 3600000).toISOString()} />);
    expect(screen.getByText("Open")).toBeInTheDocument();
    vi.mocked(Date.now).mockReturnValue(NOW_MS + 60000);
    act(() => vi.advanceTimersByTime(60000));
    expect(screen.queryByText("Open")).not.toBeInTheDocument();
  });

  it("rechecks the deadline on focus without waiting for another timer tick", () => {
    const tender = makeTender({ closingDate: "01-Jul-2026 04:01 AM" });
    render(<TenderPanel tenders={[tender]} scrapedAt={SCRAPED_AT} />);
    expect(screen.getByText("Open").parentElement).toHaveTextContent("1");

    vi.mocked(Date.now).mockReturnValue(NOW_MS + 60000);
    act(() => { window.dispatchEvent(new Event("focus")); });
    expect(screen.getByText(/No open BMC Roads/)).toBeInTheDocument();
    expect(screen.getByText("Closed since last check (1)")).toBeInTheDocument();
  });

  it("says there are no open tenders when the scrape found none", () => {
    render(<TenderPanel tenders={[]} scrapedAt={SCRAPED_AT} />);

    expect(screen.getByText("No open BMC Roads & Traffic tenders as of 1 Jul 2026.")).toBeInTheDocument();
  });

  it("says tender data is unavailable when the tender file could not be loaded", () => {
    render(<TenderPanel tenders={[]} scrapedAt={null} />);

    expect(screen.getByText(/Tender data is unavailable right now/)).toBeInTheDocument();
    expect(screen.queryByText(/No open BMC Roads/)).not.toBeInTheDocument();
    expect(screen.queryByText("Open")).not.toBeInTheDocument();
  });

  it("distinguishes a verified empty list from one just past the freshness limit", () => {
    const cutoff = NOW_MS - 36 * 60 * 60 * 1000;
    const { rerender } = render(<TenderPanel tenders={[]} scrapedAt={new Date(cutoff).toISOString()} />);
    expect(screen.getByText(/No open BMC Roads/)).toBeInTheDocument();

    rerender(<TenderPanel tenders={[]} scrapedAt={new Date(cutoff - 1).toISOString()} />);
    expect(screen.queryByText(/No open BMC Roads/)).not.toBeInTheDocument();
    expect(screen.getByText(/current openings are unknown/i)).toBeInTheDocument();
    expect(screen.queryByText("Open")).not.toBeInTheDocument();
  });

  it("keeps expired notices available without reporting zero after a failed refresh", () => {
    vi.mocked(Date.now).mockReturnValue(Date.parse("2026-12-19T09:50:00Z"));
    const expired = makeTender({ closingDate: "18-Dec-2026 04:00 PM" });
    render(<TenderPanel tenders={[expired]} scrapedAt="2026-11-28T03:33:30Z" />);

    expect(screen.getByText(/28 Nov 2026/)).toBeInTheDocument();
    expect(screen.queryByText("Open")).not.toBeInTheDocument();
    expect(screen.queryByText(/No open BMC Roads/)).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /mahatenders\.gov\.in/i })).toHaveAttribute(
      "href", expect.stringMatching(/^https:\/\/mahatenders\.gov\.in\//),
    );
    expect(screen.getByText(expired.tenderId).closest("details")).not.toBeNull();
  });

  it("summarises only open tenders and groups closed ones separately", () => {
    render(
      <TenderPanel
        scrapedAt={SCRAPED_AT}
        tenders={[
          makeTender({ tenderId: "closed-1", title: "Closed tender", closingDate: "25-Jun-2026 04:00 PM", estValueRupees: 50000000 }),
          makeTender({ tenderId: "late-1", title: "Later tender", closingDate: "20-Aug-2026 04:00 PM" }),
          makeTender({ tenderId: "soon-1", title: "Sooner tender", closingDate: "10-Jul-2026 04:00 PM" }),
        ]}
      />,
    );

    expect(screen.getByText("₹2.0 Cr")).toBeInTheDocument();
    const nextClose = screen.getByText("Next close").previousElementSibling;
    expect(nextClose).toHaveTextContent("10-Jul-2026 04:00 PM");
    expect(screen.getByText("Closed since last check (1)")).toBeInTheDocument();
  });

  it("flags a tender list older than 36 hours as possibly out of date", () => {
    render(<TenderPanel tenders={mockTenders} scrapedAt="2026-06-28T00:00:00.000Z" />);

    expect(screen.getByText(/may be out of date/)).toBeInTheDocument();
    expect(screen.queryByText("Open")).not.toBeInTheDocument();
    expect(screen.queryByText("Next close")).not.toBeInTheDocument();
    expect(screen.queryByText("₹4.8 Cr")).not.toBeInTheDocument();
    expect(screen.getByText(mockTenders[0].tenderId).closest("details")).not.toBeNull();
  });

  it("renders open tender rows", () => {
    render(<TenderPanel tenders={mockTenders} scrapedAt={SCRAPED_AT} />);

    expect(screen.getByRole("heading", { name: "Open tenders" })).toBeInTheDocument();
    expect(screen.getByText("Supply of coldmix for monsoon")).toBeInTheDocument();
    expect(screen.getByText("Mastic asphalt patches below 9 metres")).toBeInTheDocument();
    expect(screen.getByText("Attending pothole bad patches in A, B, C, D and E Wards.")).toBeInTheDocument();
  });

  it("renders rows in the scraper-provided order", () => {
    render(<TenderPanel tenders={mockTenders} scrapedAt={SCRAPED_AT} />);

    const rows = screen.getAllByRole("listitem");
    expect(rows[0]).toHaveTextContent("Supply of coldmix");
    expect(rows[1]).toHaveTextContent("AC-216");
    expect(rows[2]).toHaveTextContent("AC-215");
  });

  it("shows how many open notices contribute to a partial listed value", () => {
    render(<TenderPanel tenders={mockTenders} scrapedAt={SCRAPED_AT} />);

    expect(screen.getByText("3")).toBeInTheDocument();
    expect(screen.getByText("₹4.8 Cr")).toBeInTheDocument();
    expect(screen.getByText("Listed value (2 of 3)")).toBeInTheDocument();
    expect(screen.getAllByText("06-Jul-2026 04:00 PM").length).toBeGreaterThan(0);
  });

  it("distinguishes a missing estimate from an explicit zero", () => {
    const { rerender } = render(<TenderPanel tenders={[makeTender({ estValueRupees: null })]} scrapedAt={SCRAPED_AT} />);
    expect(screen.getByText("Unknown")).toBeInTheDocument();
    expect(screen.queryByText("₹0")).not.toBeInTheDocument();

    rerender(<TenderPanel tenders={[makeTender({ estValueRupees: 0 })]} scrapedAt={SCRAPED_AT} />);
    expect(screen.getAllByText("₹0")).toHaveLength(2);
    expect(screen.queryByText("Unknown")).not.toBeInTheDocument();
  });

  it("renders value, department, ward hint, category, ref, and tender id", () => {
    render(<TenderPanel tenders={mockTenders} scrapedAt={SCRAPED_AT} />);

    expect(screen.getByText("₹1.9 Cr")).toBeInTheDocument();
    expect(screen.getAllByText("Deputy Chief Engineer (Roads) City")).toHaveLength(3);
    expect(screen.getAllByText("A/B/C/D/E")).toHaveLength(2);
    expect(screen.getAllByText("Civil Works - Roads / Attending Pothole-Bad Patches")).toHaveLength(2);
    expect(screen.getByText("AC-216")).toBeInTheDocument();
    expect(screen.getByText("2026_MCGM_1314001_1")).toBeInTheDocument();
  });

  it("shows a dash when estimated value is unavailable", () => {
    render(<TenderPanel tenders={mockTenders} scrapedAt={SCRAPED_AT} />);

    const unavailableValueRow = screen.getByText("AC-215").closest("article");
    expect(unavailableValueRow).toHaveTextContent("-");
    expect(unavailableValueRow).toHaveTextContent("Listed value");
  });

  it("excludes a closed tender from the open count and labels it Closed", () => {
    render(
      <TenderPanel
        scrapedAt={SCRAPED_AT}
        tenders={[
          makeTender({ tenderId: "open-1", title: "Open tender", closingDate: "20-Aug-2026 04:00 PM" }),
          makeTender({ tenderId: "closed-1", title: "Closed tender", closingDate: "25-Jun-2026 04:00 PM" }),
        ]}
      />,
    );

    const openBox = screen.getByText("Open").parentElement;
    expect(within(openBox as HTMLElement).getByText("1")).toBeInTheDocument();

    const closedRow = screen.getByText("Closed tender").closest("article") as HTMLElement;
    expect(within(closedRow).getByText("Closed")).toBeInTheDocument();
    expect(closedRow.className).toContain("opacity-60");

    const openRow = screen.getByText("Open tender").closest("article") as HTMLElement;
    expect(within(openRow).queryByText("Closed")).not.toBeInTheDocument();
    expect(openRow.className).not.toContain("opacity-60");
  });

  it("counts a tender whose closing date is still in the future as open", () => {
    render(
      <TenderPanel
        scrapedAt={SCRAPED_AT}
        tenders={[makeTender({ tenderId: "future-1", closingDate: "20-Aug-2026 04:00 PM" })]}
      />,
    );

    const openBox = screen.getByText("Open").parentElement;
    expect(within(openBox as HTMLElement).getByText("1")).toBeInTheDocument();
    expect(screen.queryByText("Closed")).not.toBeInTheDocument();
  });

  it("keeps an unparseable notice visible without claiming a known number of openings", () => {
    render(
      <TenderPanel
        scrapedAt={SCRAPED_AT}
        tenders={[makeTender({ tenderId: "bad-date", title: "Unparseable tender", closingDate: "To be announced" })]}
      />,
    );

    expect(screen.queryByText("Open")).not.toBeInTheDocument();
    expect(screen.queryByText(/No open BMC Roads/)).not.toBeInTheDocument();
    const row = screen.getByText("Unparseable tender").closest("article") as HTMLElement;
    expect(within(row).getByText("Deadline unknown")).toBeInTheDocument();
    expect(within(row).queryByText("Closed")).not.toBeInTheDocument();
    expect(row.className).not.toContain("opacity-60");
  });

  it("renders a scrapedAt caption formatted as an IST date", () => {
    vi.mocked(Date.now).mockReturnValue(Date.parse("2026-07-06T08:00:00Z"));
    render(<TenderPanel tenders={mockTenders} scrapedAt="2026-07-06T07:41:54.298Z" />);

    expect(screen.getByText("Tender list as of 6 Jul 2026")).toBeInTheDocument();
  });

  it("omits the scrapedAt caption when no scrapedAt is provided", () => {
    render(<TenderPanel tenders={mockTenders} />);

    expect(screen.queryByText(/Tender list as of/)).not.toBeInTheDocument();
  });
});

describe("parseIstClosingTimestamp", () => {
  it("parses an IST civil closing date to the correct UTC instant", () => {
    // 06-Jul-2026 04:00 PM IST == 10:30 UTC.
    expect(parseIstClosingTimestamp("06-Jul-2026 04:00 PM")).toBe(Date.parse("2026-07-06T16:00:00+05:30"));
  });

  it("handles the 12 AM / 12 PM meridiem edge cases", () => {
    expect(parseIstClosingTimestamp("06-Jul-2026 12:00 AM")).toBe(Date.parse("2026-07-06T00:00:00+05:30"));
    expect(parseIstClosingTimestamp("06-Jul-2026 12:00 PM")).toBe(Date.parse("2026-07-06T12:00:00+05:30"));
  });

  it("returns null for unrecognized formats and month names", () => {
    expect(parseIstClosingTimestamp("To be announced")).toBeNull();
    expect(parseIstClosingTimestamp("06-Xyz-2026 04:00 PM")).toBeNull();
    expect(parseIstClosingTimestamp("31-Feb-2026 04:00 PM")).toBeNull();
    expect(parseIstClosingTimestamp("2026-07-06 16:00")).toBeNull();
  });
});

describe("activeTenderClosingStatus", () => {
  it("classifies open, closed, and unknown closing dates", () => {
    const now = Date.parse("2026-07-11T12:00:00+05:30");
    expect(activeTenderClosingStatus(parseIstClosingTimestamp("20-Aug-2026 04:00 PM"), now)).toBe("open");
    expect(activeTenderClosingStatus(parseIstClosingTimestamp("06-Jul-2026 04:00 PM"), now)).toBe("closed");
    expect(activeTenderClosingStatus(parseIstClosingTimestamp("To be announced"), now)).toBe("unknown");
    expect(activeTenderClosingStatus(now, now)).toBe("closed");
  });
});
