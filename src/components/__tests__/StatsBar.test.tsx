import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import StatsBar from "../StatsBar";

const baseStats = {
  coverage: "2,129 listed",
  totalProjects: 2129,
  overdueCount: 45,
  awaitingCloseoutCount: 12,
  neglectedCount: 120,
  notStartedPastDeadlineCount: 30,
  activeCount: 800,
  completedCount: 1000,
  disruptedKm: "342.5 km",
  contractors: 87,
};

const metricLabels = [
  "Road Projects",
  "Completed",
  "Overdue",
  "Awaiting closeout",
  "Not Started",
  "Active Work",
  "Disrupted",
  "Contractors",
];

function getStatCardButtons(container: HTMLElement) {
  return Array.from(container.querySelectorAll('.stat-card[role="button"]'));
}

describe("StatsBar", () => {
  it("renders the project, completion and disruption totals", () => {
    render(<StatsBar stats={baseStats} />);

    expect(screen.getByText("2129")).toBeInTheDocument();
    expect(screen.getByText("Road Projects")).toBeInTheDocument();
    expect(screen.getByText("1000")).toBeInTheDocument();
    expect(screen.getByText("Completed")).toBeInTheDocument();

    expect(screen.getByText("45")).toBeInTheDocument();
    expect(screen.getByText("Overdue")).toBeInTheDocument();

    expect(screen.getByText("12")).toBeInTheDocument();
    expect(screen.getByText("Awaiting closeout")).toBeInTheDocument();

    expect(screen.getByText("120")).toBeInTheDocument();
    expect(screen.getByText("Not Started")).toBeInTheDocument();

    expect(screen.getByText("800")).toBeInTheDocument();
    expect(screen.getByText("Active Work")).toBeInTheDocument();

    expect(screen.getByText("342.5 km")).toBeInTheDocument();
    expect(screen.getByText("Disrupted")).toBeInTheDocument();

    expect(screen.getByText("87")).toBeInTheDocument();
    expect(screen.getByText("Contractors")).toBeInTheDocument();
  });

  it("marks clickable items with role=button when onDisruptionToggle provided", () => {
    const toggle = vi.fn();
    const { container } = render(
      <StatsBar stats={baseStats} onDisruptionToggle={toggle} />
    );

    const buttons = getStatCardButtons(container);
    // Overdue, Awaiting closeout, Not Started, Active Work have filterKeys
    expect(buttons).toHaveLength(4);
  });

  it("does not mark stat cards as role=button when onDisruptionToggle is absent", () => {
    const { container } = render(<StatsBar stats={baseStats} />);
    expect(getStatCardButtons(container)).toHaveLength(0);
  });

  it("renders an InfoTip for each metric", () => {
    render(<StatsBar stats={baseStats} />);

    metricLabels.forEach((label) => {
      expect(screen.getByRole("button", { name: `About ${label}` })).toBeInTheDocument();
    });
  });

  it("calls onDisruptionToggle with correct key on click", () => {
    const toggle = vi.fn();
    render(
      <StatsBar stats={baseStats} onDisruptionToggle={toggle} />
    );

    fireEvent.click(screen.getByText("Overdue").closest('[role="button"]')!);
    expect(toggle).toHaveBeenCalledWith("overdue");

    fireEvent.click(screen.getByText("Awaiting closeout").closest('[role="button"]')!);
    expect(toggle).toHaveBeenCalledWith("awaiting_closeout");

    fireEvent.click(screen.getByText("Not Started").closest('[role="button"]')!);
    expect(toggle).toHaveBeenCalledWith("neglected");

    fireEvent.click(screen.getByText("Active Work").closest('[role="button"]')!);
    expect(toggle).toHaveBeenCalledWith("active");
  });

  it("responds to Enter keydown on clickable cards", () => {
    const toggle = vi.fn();
    render(
      <StatsBar stats={baseStats} onDisruptionToggle={toggle} />
    );

    const overdueBtn = screen.getByText("Overdue").closest('[role="button"]')!;
    fireEvent.keyDown(overdueBtn, { key: "Enter" });
    expect(toggle).toHaveBeenCalledWith("overdue");
  });

  it("responds to Space keydown on clickable cards", () => {
    const toggle = vi.fn();
    render(
      <StatsBar stats={baseStats} onDisruptionToggle={toggle} />
    );

    const neglectedBtn = screen.getByText("Not Started").closest('[role="button"]')!;
    fireEvent.keyDown(neglectedBtn, { key: " " });
    expect(toggle).toHaveBeenCalledWith("neglected");
  });

  it("sets tabIndex=0 on clickable cards", () => {
    const toggle = vi.fn();
    const { container } = render(
      <StatsBar stats={baseStats} onDisruptionToggle={toggle} />
    );

    const buttons = getStatCardButtons(container);
    buttons.forEach((btn) => {
      expect(btn).toHaveAttribute("tabindex", "0");
    });
  });

  it("does not toggle disruption filters when a metric InfoTip is activated", () => {
    const toggle = vi.fn();
    render(
      <StatsBar stats={baseStats} onDisruptionToggle={toggle} />
    );

    fireEvent.click(screen.getByRole("button", { name: "About Overdue" }));

    expect(screen.getByRole("tooltip")).toHaveTextContent("past its expected end date");
    expect(toggle).not.toHaveBeenCalled();
  });

  it("toggles disruption filters when a metric label is tapped", () => {
    const toggle = vi.fn();
    render(
      <StatsBar stats={baseStats} onDisruptionToggle={toggle} />
    );

    fireEvent.click(screen.getByText("Overdue"));

    expect(toggle).toHaveBeenCalledWith("overdue");
  });

  it("explains which evidence moves a road to awaiting closeout, and that photos do not", () => {
    render(<StatsBar stats={baseStats} />);

    fireEvent.focus(screen.getByRole("button", { name: "About Awaiting closeout" }));

    expect(screen.getByRole("tooltip")).toHaveTextContent("PQC");
    expect(screen.getByRole("tooltip")).toHaveTextContent("PQC) is at 100% or has a past completion date");
    expect(screen.getByRole("tooltip")).toHaveTextContent("A progress photo alone does not count");
  });

  it("marks a disruption card as pressed when active", () => {
    const toggle = vi.fn();
    render(
      <StatsBar
        stats={baseStats}
        activeDisruptions={["overdue"]}
        onDisruptionToggle={toggle}
      />
    );

    const overdueCard = screen.getByText("Overdue").closest('[role="button"]')!;
    expect(overdueCard).toHaveAttribute("aria-pressed", "true");
  });

  it("marks inactive disruption cards as not pressed", () => {
    const toggle = vi.fn();
    render(
      <StatsBar
        stats={baseStats}
        activeDisruptions={["overdue"]}
        onDisruptionToggle={toggle}
      />
    );

    const neglectedCard = screen.getByText("Not Started").closest('[role="button"]')!;
    expect(neglectedCard).toHaveAttribute("aria-pressed", "false");
  });

  it("highlights the overdue card when overdueCount > 0 and not active", () => {
    render(<StatsBar stats={baseStats} />);

    const overdueCard = screen.getByText("45").closest(".stat-card")!;
    expect(overdueCard.className).toContain("bg-accent-red/10");
  });

  it("does not highlight overdue card when overdueCount is 0", () => {
    render(<StatsBar stats={{ ...baseStats, overdueCount: 0 }} />);

    const overdueCard = screen.getByText("0").closest(".stat-card")!;
    // First "0" matches overdueCount. Should not have highlight.
    expect(overdueCard.className).not.toContain("bg-accent-red/10");
  });
});
