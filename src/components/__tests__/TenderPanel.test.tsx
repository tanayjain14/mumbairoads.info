import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import TenderPanel from "../TenderPanel";
import type { Tender } from "@/lib/data/types";

const mockTenders: Tender[] = [
  {
    id: "1",
    filename: "cctv-tender.pdf",
    pageCount: 156,
    title: "CCTV Surveillance System at Tansa Dam",
    contractor: "M/s SecureTech Pvt Ltd",
    contractorRaw: "M/s SecureTech Pvt Ltd",
    estimatedCostRupees: 150000000,
    executiveSummary: "Installation of CCTV cameras at Tansa Dam for security monitoring.",
    scopeOfWork: "Supply, installation and commissioning of CCTV surveillance system.",
    keyFacts: {
      tender_number: "BMC/2026/001",
      issuing_authority: "MCGM",
      estimated_cost: 150000000,
      earnest_money_deposit: 3000000,
      completion_period_days: 180,
      bid_submission_deadline: "2026-02-28",
      work_location: "Tansa Dam, Thane",
      key_specifications: ["IP67 rated cameras", "Night vision capability", "24/7 monitoring"],
    },
    processedAt: "2026-01-19T10:00:00Z",
  },
  {
    id: "2",
    filename: "water-mains.pdf",
    pageCount: 80,
    title: "Water Mains Replacement - Ward K/W",
    contractor: "M/s AquaPipe Industries",
    contractorRaw: "M/s AquaPipe Industries",
    estimatedCostRupees: 230000000,
    executiveSummary: "Replacement of aged water mains in Ward K/W.",
    scopeOfWork: "Replace 12km of water mains.",
    keyFacts: {
      tender_number: "BMC/2026/002",
      issuing_authority: "MCGM",
      work_location: "Ward K/W, Andheri",
    },
    processedAt: "2026-01-15T08:00:00Z",
  },
  {
    id: "3",
    filename: "medical-supplies.pdf",
    pageCount: 30,
    title: "Medical Equipment Procurement",
    contractor: null,
    contractorRaw: null,
    estimatedCostRupees: 5000000,
    executiveSummary: "Procurement of medical equipment for civic hospitals.",
    scopeOfWork: "",
    keyFacts: {},
    processedAt: "2026-01-20T14:00:00Z",
  },
];

describe("TenderPanel", () => {
  it("renders an empty state when no tenders are passed", () => {
    render(<TenderPanel tenders={[]} />);

    expect(screen.getByText("No tenders processed yet")).toBeInTheDocument();
  });

  it("renders tender cards", () => {
    render(<TenderPanel tenders={mockTenders} />);

    expect(screen.getByText("CCTV Surveillance System at Tansa Dam")).toBeInTheDocument();
    expect(screen.getByText("Water Mains Replacement - Ward K/W")).toBeInTheDocument();
    expect(screen.getByText("Medical Equipment Procurement")).toBeInTheDocument();
  });

  it("renders stats header with correct values", () => {
    render(<TenderPanel tenders={mockTenders} />);

    expect(screen.getByText("3")).toBeInTheDocument();
    expect(screen.getByText("Analyzed")).toBeInTheDocument();
    expect(screen.getByText("266")).toBeInTheDocument();
    expect(screen.getByText("Pages")).toBeInTheDocument();
  });

  it("shows tender count in sort bar", () => {
    render(<TenderPanel tenders={mockTenders} />);

    expect(screen.getByText("3 tenders")).toBeInTheDocument();
  });

  it("sorts tenders by value when sort dropdown changes", () => {
    render(<TenderPanel tenders={mockTenders} />);

    const sortSelect = screen.getByRole("combobox");
    fireEvent.change(sortSelect, { target: { value: "value" } });

    const cards = screen.getAllByRole("button");
    expect(cards[0]).toHaveTextContent("Water Mains");
  });

  it("sorts tenders by pages", () => {
    render(<TenderPanel tenders={mockTenders} />);

    const sortSelect = screen.getByRole("combobox");
    fireEvent.change(sortSelect, { target: { value: "pages" } });

    const cards = screen.getAllByRole("button");
    expect(cards[0]).toHaveTextContent("CCTV Surveillance");
  });

  it("expands tender card on click showing summary", () => {
    render(<TenderPanel tenders={mockTenders} />);

    const cctvCard = screen.getByText("CCTV Surveillance System at Tansa Dam").closest('[role="button"]')!;
    fireEvent.click(cctvCard);

    expect(screen.getByText("Summary")).toBeInTheDocument();
    expect(screen.getByText(/Installation of CCTV cameras/)).toBeInTheDocument();
  });

  it("collapses expanded card on second click", () => {
    render(<TenderPanel tenders={mockTenders} />);

    const cctvCard = screen.getByText("CCTV Surveillance System at Tansa Dam").closest('[role="button"]')!;

    fireEvent.click(cctvCard);
    expect(screen.getByText("Summary")).toBeInTheDocument();

    fireEvent.click(cctvCard);
    expect(screen.queryByText(/Installation of CCTV cameras/)).not.toBeInTheDocument();
  });

  it("expands card on Enter keydown", () => {
    render(<TenderPanel tenders={mockTenders} />);

    const cctvCard = screen.getByText("CCTV Surveillance System at Tansa Dam").closest('[role="button"]')!;
    fireEvent.keyDown(cctvCard, { key: "Enter" });

    expect(screen.getByText("Summary")).toBeInTheDocument();
  });

  it("calls onContractorClick when contractor name is clicked", () => {
    const onContractorClick = vi.fn();
    render(<TenderPanel tenders={mockTenders} onContractorClick={onContractorClick} />);

    fireEvent.click(screen.getByText("M/s SecureTech Pvt Ltd"));
    expect(onContractorClick).toHaveBeenCalledWith("M/s SecureTech Pvt Ltd");
  });

  it("renders contractor name as plain text when onContractorClick is not provided", () => {
    render(<TenderPanel tenders={mockTenders} />);

    const contractorEl = screen.getByText("M/s SecureTech Pvt Ltd");
    expect(contractorEl.tagName).toBe("SPAN");
  });

  it("renders contractor name as clickable button when onContractorClick is provided", () => {
    render(<TenderPanel tenders={mockTenders} onContractorClick={vi.fn()} />);

    const contractorEl = screen.getByText("M/s SecureTech Pvt Ltd");
    expect(contractorEl.tagName).toBe("BUTTON");
  });

  it("formats currency correctly in card values", () => {
    render(<TenderPanel tenders={mockTenders} />);

    expect(screen.getByText("₹15.00 Cr")).toBeInTheDocument();
    expect(screen.getByText("₹23.00 Cr")).toBeInTheDocument();
    expect(screen.getByText("₹50.00 L")).toBeInTheDocument();
  });

  it("shows work location when available", () => {
    render(<TenderPanel tenders={mockTenders} />);

    expect(screen.getByText(/Tansa Dam, Thane/)).toBeInTheDocument();
    expect(screen.getByText(/Ward K\/W, Andheri/)).toBeInTheDocument();
  });

  it("shows page count on tender cards", () => {
    render(<TenderPanel tenders={mockTenders} />);

    expect(screen.getByText("156 pages")).toBeInTheDocument();
    expect(screen.getByText("80 pages")).toBeInTheDocument();
    expect(screen.getByText("30 pages")).toBeInTheDocument();
  });

  it("sets aria-expanded on tender cards", () => {
    render(<TenderPanel tenders={mockTenders} />);

    const cctvCard = screen.getByText("CCTV Surveillance System at Tansa Dam").closest('[role="button"]')!;
    expect(cctvCard).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(cctvCard);
    expect(cctvCard).toHaveAttribute("aria-expanded", "true");
  });
});
