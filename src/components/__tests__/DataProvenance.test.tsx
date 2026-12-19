import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import DataProvenance from "../DataProvenance";
import type { Meta } from "@/lib/data/types";

const meta: Meta = {
  scrapedAt: "2026-07-04T01:30:00.000Z",
  sources: {
    projects: "https://roads.mcgm.gov.in",
    roadLayer: "https://roads.mcgm.gov.in",
  },
  counts: {
    projects: 10,
    features: 12,
    matchedFeatures: 9,
    unmatchedFeatures: 3,
    projectsWithGeometry: 8,
    deletedProjects: 1,
  },
  validation: {
    joinMatchRate: 0.75,
    ambiguousJoins: 0,
    notes: [],
  },
};

describe("DataProvenance", () => {
  afterEach(() => {
    window.localStorage.clear();
    vi.useRealTimers();
  });

  it("warns visibly when the production snapshot is older than 36 hours", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-07-06T14:00:00.000Z"));

    render(<DataProvenance meta={meta} />);

    expect(screen.getByText("refresh delayed")).toHaveClass("text-accent-red");
    expect(screen.getByText(/Data refresh delayed/)).toHaveClass("text-accent-red");
  });

  it("shows when BMC last edited its road progress data, separately from the refresh time", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-07-04T02:00:00Z"));
    render(<DataProvenance meta={{ ...meta, roadLayerLastEditedAt: "2026-06-10T17:04:19.449Z" }} />);

    expect(screen.getByText(/Newest progress edit citywide: 10 Jun 2026/)).toHaveTextContent("Progress may be outdated");
    expect(screen.queryByText(/refresh delayed/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "About this data" }));
    expect(screen.getByText(/Individual roads may be older/)).toBeInTheDocument();
  });

  it("omits BMC's edit date for snapshots that predate it", () => {
    render(<DataProvenance meta={meta} />);

    expect(screen.queryByText(/Newest progress edit citywide/)).not.toBeInTheDocument();
    expect(screen.getByText(/Progress edit date unknown/)).toBeInTheDocument();
  });

  it("renders expanded by default and toggles the About panel", () => {
    render(<DataProvenance meta={meta} />);

    expect(screen.getByLabelText("Data provenance")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Hide data provenance" })).toHaveAttribute("aria-expanded", "true");
    expect(screen.queryByText(/road shapes BMC publishes/)).not.toBeInTheDocument();
    const sourceLink = screen.getByRole("link", { name: "BMC roads.mcgm.gov.in public dashboard" });
    expect(sourceLink).toHaveAttribute("href", "https://roads.mcgm.gov.in/publicdashboard/");
    expect(sourceLink).toHaveAttribute("target", "_blank");
    expect(sourceLink).toHaveAttribute("rel", "noopener noreferrer");

    const aboutButton = screen.getByRole("button", { name: "About this data" });
    expect(aboutButton).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(aboutButton);
    expect(aboutButton).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText(/road shapes BMC publishes/)).toHaveTextContent("75.0% are matched to a project record");
    expect(screen.getByText(/Work codes come from two BMC-supplied fields/)).toHaveTextContent(
      "blank work code means BMC's records for that project carried no code"
    );
    expect(screen.getByText(/BMC's own records contain occasional data-entry slips/)).toBeInTheDocument();
  });

  it("collapses the full strip and persists the choice", () => {
    render(<DataProvenance meta={meta} />);

    fireEvent.click(screen.getByRole("button", { name: "Hide data provenance" }));

    expect(window.localStorage.getItem("provenanceCollapsed")).toBe("true");
    expect(screen.queryByLabelText("Data provenance")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "About this data" })).not.toBeInTheDocument();
    const chip = screen.getByRole("button", { name: "Show data provenance details" });
    expect(chip).toHaveAttribute("aria-expanded", "false");
    expect(chip).toHaveTextContent("Data");
    expect(chip).toHaveClass("h-6");
    expect(chip).not.toHaveClass("min-h-11");
    expect(chip.parentElement).toHaveClass("py-0");
  });

  it("restores from stored collapsed state and reopens the About panel from the chip", () => {
    window.localStorage.setItem("provenanceCollapsed", "true");

    render(<DataProvenance meta={meta} />);

    fireEvent.click(screen.getByRole("button", { name: "Show data provenance details" }));

    expect(window.localStorage.getItem("provenanceCollapsed")).toBe("false");
    expect(screen.getByLabelText("Data provenance")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "About this data" })).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText(/road shapes BMC publishes/)).toBeInTheDocument();
  });
});
