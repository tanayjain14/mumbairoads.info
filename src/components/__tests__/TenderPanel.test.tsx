import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import TenderPanel from "../TenderPanel";

const mockTenders = [
  {
    id: 1,
    filename: "cctv-tender.pdf",
    file_size_mb: 2.5,
    page_count: 156,
    status: "completed",
    tender_title: "CCTV Surveillance System at Tansa Dam",
    contractor_name: "M/s SecureTech Pvt Ltd",
    estimated_cost_rupees: 150000000, // 15 Cr
    created_at: "2026-01-19T10:00:00Z",
    summary: {
      executive_summary: "Installation of CCTV cameras at Tansa Dam for security monitoring.",
      key_facts: {
        tender_number: "BMC/2026/001",
        issuing_authority: "MCGM",
        estimated_cost: 150000000,
        earnest_money_deposit: 3000000,
        completion_period_days: 180,
        bid_submission_deadline: "2026-02-28",
        work_location: "Tansa Dam, Thane",
        key_specifications: ["IP67 rated cameras", "Night vision capability", "24/7 monitoring"],
      },
      scope_of_work: "Supply, installation and commissioning of CCTV surveillance system.",
    },
  },
  {
    id: 2,
    filename: "water-mains.pdf",
    file_size_mb: 1.2,
    page_count: 80,
    status: "completed",
    tender_title: "Water Mains Replacement - Ward K/W",
    contractor_name: "M/s AquaPipe Industries",
    estimated_cost_rupees: 230000000, // 23 Cr
    created_at: "2026-01-15T08:00:00Z",
    summary: {
      executive_summary: "Replacement of aged water mains in Ward K/W.",
      key_facts: {
        tender_number: "BMC/2026/002",
        issuing_authority: "MCGM",
        work_location: "Ward K/W, Andheri",
      },
      scope_of_work: "Replace 12km of water mains.",
    },
  },
  {
    id: 3,
    filename: "medical-supplies.pdf",
    file_size_mb: 0.5,
    page_count: 30,
    status: "completed",
    tender_title: "Medical Equipment Procurement",
    contractor_name: null,
    estimated_cost_rupees: 5000000, // 50 L
    created_at: "2026-01-20T14:00:00Z",
    summary: {
      executive_summary: "Procurement of medical equipment for civic hospitals.",
      key_facts: {},
      scope_of_work: null,
    },
  },
];

const mockStats = {
  total_documents: 6,
  completed: 3,
  processing: 0,
  failed: 0,
  total_estimated_cost: 385000000,
  total_pages_processed: 266,
};

function setupFetchMock() {
  global.fetch = vi.fn((url: string | URL | Request) => {
    const urlStr = typeof url === "string" ? url : url instanceof URL ? url.toString() : url.url;
    if (urlStr.includes("format=stats")) {
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve(mockStats),
      } as Response);
    }
    return Promise.resolve({
      ok: true,
      json: () => Promise.resolve(mockTenders),
    } as Response);
  });
}

describe("TenderPanel", () => {
  beforeEach(() => {
    setupFetchMock();
  });

  it("shows loading spinner initially", () => {
    // Don't resolve fetch immediately
    global.fetch = vi.fn(() => new Promise<Response>(() => {}));
    render(<TenderPanel />);
    expect(document.querySelector(".animate-spin")).toBeInTheDocument();
  });

  it("renders tender cards after loading", async () => {
    render(<TenderPanel />);

    await waitFor(() => {
      expect(screen.getByText("CCTV Surveillance System at Tansa Dam")).toBeInTheDocument();
    });

    expect(screen.getByText("Water Mains Replacement - Ward K/W")).toBeInTheDocument();
    expect(screen.getByText("Medical Equipment Procurement")).toBeInTheDocument();
  });

  it("renders stats header with correct values", async () => {
    render(<TenderPanel />);

    await waitFor(() => {
      expect(screen.getByText("3")).toBeInTheDocument(); // completed count
    });
    expect(screen.getByText("Analyzed")).toBeInTheDocument();
    expect(screen.getByText("266")).toBeInTheDocument(); // pages
    expect(screen.getByText("Pages")).toBeInTheDocument();
  });

  it("shows tender count in sort bar", async () => {
    render(<TenderPanel />);

    await waitFor(() => {
      expect(screen.getByText("3 tenders")).toBeInTheDocument();
    });
  });

  it("sorts tenders by value when sort dropdown changes", async () => {
    render(<TenderPanel />);

    await waitFor(() => {
      expect(screen.getByText("CCTV Surveillance System at Tansa Dam")).toBeInTheDocument();
    });

    const sortSelect = screen.getByRole("combobox");
    fireEvent.change(sortSelect, { target: { value: "value" } });

    // After sorting by value, highest value (Water Mains, 23 Cr) should be first
    const cards = screen.getAllByRole("button");
    // First card should be Water Mains (23 Cr > 15 Cr > 50 L)
    expect(cards[0]).toHaveTextContent("Water Mains");
  });

  it("sorts tenders by pages", async () => {
    render(<TenderPanel />);

    await waitFor(() => {
      expect(screen.getByText("CCTV Surveillance System at Tansa Dam")).toBeInTheDocument();
    });

    const sortSelect = screen.getByRole("combobox");
    fireEvent.change(sortSelect, { target: { value: "pages" } });

    const cards = screen.getAllByRole("button");
    // CCTV has 156 pages (most), should be first
    expect(cards[0]).toHaveTextContent("CCTV Surveillance");
  });

  it("expands tender card on click showing summary", async () => {
    render(<TenderPanel />);

    await waitFor(() => {
      expect(screen.getByText("CCTV Surveillance System at Tansa Dam")).toBeInTheDocument();
    });

    // Click the CCTV tender card
    const cctvCard = screen.getByText("CCTV Surveillance System at Tansa Dam").closest('[role="button"]')!;
    fireEvent.click(cctvCard);

    // Expanded details should appear
    await waitFor(() => {
      expect(screen.getByText("Summary")).toBeInTheDocument();
    });
    expect(screen.getByText(/Installation of CCTV cameras/)).toBeInTheDocument();
  });

  it("collapses expanded card on second click", async () => {
    render(<TenderPanel />);

    await waitFor(() => {
      expect(screen.getByText("CCTV Surveillance System at Tansa Dam")).toBeInTheDocument();
    });

    const cctvCard = screen.getByText("CCTV Surveillance System at Tansa Dam").closest('[role="button"]')!;

    // Expand
    fireEvent.click(cctvCard);
    await waitFor(() => {
      expect(screen.getByText("Summary")).toBeInTheDocument();
    });

    // Collapse
    fireEvent.click(cctvCard);
    await waitFor(() => {
      expect(screen.queryByText(/Installation of CCTV cameras/)).not.toBeInTheDocument();
    });
  });

  it("expands card on Enter keydown", async () => {
    render(<TenderPanel />);

    await waitFor(() => {
      expect(screen.getByText("CCTV Surveillance System at Tansa Dam")).toBeInTheDocument();
    });

    const cctvCard = screen.getByText("CCTV Surveillance System at Tansa Dam").closest('[role="button"]')!;
    fireEvent.keyDown(cctvCard, { key: "Enter" });

    await waitFor(() => {
      expect(screen.getByText("Summary")).toBeInTheDocument();
    });
  });

  it("calls onContractorClick when contractor name is clicked", async () => {
    const onContractorClick = vi.fn();
    render(<TenderPanel onContractorClick={onContractorClick} />);

    await waitFor(() => {
      expect(screen.getByText("M/s SecureTech Pvt Ltd")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText("M/s SecureTech Pvt Ltd"));
    expect(onContractorClick).toHaveBeenCalledWith("M/s SecureTech Pvt Ltd");
  });

  it("renders contractor name as plain text when onContractorClick is not provided", async () => {
    render(<TenderPanel />);

    await waitFor(() => {
      expect(screen.getByText("M/s SecureTech Pvt Ltd")).toBeInTheDocument();
    });

    // Should be a span, not a button
    const contractorEl = screen.getByText("M/s SecureTech Pvt Ltd");
    expect(contractorEl.tagName).toBe("SPAN");
  });

  it("renders contractor name as clickable button when onContractorClick is provided", async () => {
    render(<TenderPanel onContractorClick={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByText("M/s SecureTech Pvt Ltd")).toBeInTheDocument();
    });

    const contractorEl = screen.getByText("M/s SecureTech Pvt Ltd");
    expect(contractorEl.tagName).toBe("BUTTON");
  });

  it("formats currency correctly in card values", async () => {
    render(<TenderPanel />);

    await waitFor(() => {
      expect(screen.getByText("CCTV Surveillance System at Tansa Dam")).toBeInTheDocument();
    });

    // 15 Cr
    expect(screen.getByText("₹15.00 Cr")).toBeInTheDocument();
    // 23 Cr
    expect(screen.getByText("₹23.00 Cr")).toBeInTheDocument();
    // 50 L
    expect(screen.getByText("₹50.00 L")).toBeInTheDocument();
  });

  it("shows work location when available", async () => {
    render(<TenderPanel />);

    await waitFor(() => {
      expect(screen.getByText("CCTV Surveillance System at Tansa Dam")).toBeInTheDocument();
    });

    expect(screen.getByText(/Tansa Dam, Thane/)).toBeInTheDocument();
    expect(screen.getByText(/Ward K\/W, Andheri/)).toBeInTheDocument();
  });

  it("shows page count on tender cards", async () => {
    render(<TenderPanel />);

    await waitFor(() => {
      expect(screen.getByText("156 pages")).toBeInTheDocument();
    });
    expect(screen.getByText("80 pages")).toBeInTheDocument();
    expect(screen.getByText("30 pages")).toBeInTheDocument();
  });

  it("sets aria-expanded on tender cards", async () => {
    render(<TenderPanel />);

    await waitFor(() => {
      expect(screen.getByText("CCTV Surveillance System at Tansa Dam")).toBeInTheDocument();
    });

    const cctvCard = screen.getByText("CCTV Surveillance System at Tansa Dam").closest('[role="button"]')!;
    expect(cctvCard).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(cctvCard);
    expect(cctvCard).toHaveAttribute("aria-expanded", "true");
  });
});
