import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import StatsBar from "../StatsBar";

const baseStats = {
  totalProjects: 2129,
  overdueCount: 45,
  neglectedCount: 120,
  activeCount: 800,
  completedCount: 1000,
  disruptedKm: "342.5 km",
  contractors: 87,
};

describe("StatsBar", () => {
  it("renders all 6 stat cards with correct values", () => {
    render(<StatsBar stats={baseStats} />);

    expect(screen.getByText("2129")).toBeInTheDocument();
    expect(screen.getByText("Road Projects")).toBeInTheDocument();

    expect(screen.getByText("45")).toBeInTheDocument();
    expect(screen.getByText("Overdue")).toBeInTheDocument();

    expect(screen.getByText("120")).toBeInTheDocument();
    expect(screen.getByText("Neglected")).toBeInTheDocument();

    expect(screen.getByText("800")).toBeInTheDocument();
    expect(screen.getByText("Active Work")).toBeInTheDocument();

    expect(screen.getByText("342.5 km")).toBeInTheDocument();
    expect(screen.getByText("Disrupted")).toBeInTheDocument();

    expect(screen.getByText("87")).toBeInTheDocument();
    expect(screen.getByText("Contractors")).toBeInTheDocument();
  });

  it("marks clickable items with role=button when onDisruptionToggle provided", () => {
    const toggle = vi.fn();
    render(
      <StatsBar stats={baseStats} onDisruptionToggle={toggle} />
    );

    const buttons = screen.getAllByRole("button");
    // Overdue, Neglected, Active Work have filterKeys
    expect(buttons).toHaveLength(3);
  });

  it("does not render role=button when onDisruptionToggle is absent", () => {
    render(<StatsBar stats={baseStats} />);
    expect(screen.queryAllByRole("button")).toHaveLength(0);
  });

  it("calls onDisruptionToggle with correct key on click", () => {
    const toggle = vi.fn();
    render(
      <StatsBar stats={baseStats} onDisruptionToggle={toggle} />
    );

    fireEvent.click(screen.getByText("Overdue").closest('[role="button"]')!);
    expect(toggle).toHaveBeenCalledWith("overdue");

    fireEvent.click(screen.getByText("Neglected").closest('[role="button"]')!);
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

    const neglectedBtn = screen.getByText("Neglected").closest('[role="button"]')!;
    fireEvent.keyDown(neglectedBtn, { key: " " });
    expect(toggle).toHaveBeenCalledWith("neglected");
  });

  it("sets tabIndex=0 on clickable cards", () => {
    const toggle = vi.fn();
    render(
      <StatsBar stats={baseStats} onDisruptionToggle={toggle} />
    );

    const buttons = screen.getAllByRole("button");
    buttons.forEach((btn) => {
      expect(btn).toHaveAttribute("tabindex", "0");
    });
  });

  it("applies active ring style when disruption is in activeDisruptions", () => {
    const toggle = vi.fn();
    render(
      <StatsBar
        stats={baseStats}
        activeDisruptions={["overdue"]}
        onDisruptionToggle={toggle}
      />
    );

    const overdueCard = screen.getByText("Overdue").closest('[role="button"]')!;
    expect(overdueCard.className).toContain("border-accent-cyan/70");
    expect(overdueCard.className).toContain("ring-1");
  });

  it("does not apply active style when disruption is not in activeDisruptions", () => {
    const toggle = vi.fn();
    render(
      <StatsBar
        stats={baseStats}
        activeDisruptions={["overdue"]}
        onDisruptionToggle={toggle}
      />
    );

    const neglectedCard = screen.getByText("Neglected").closest('[role="button"]')!;
    expect(neglectedCard.className).not.toContain("border-accent-cyan/70");
  });

  it("applies highlight border when overdueCount > 0 and not active", () => {
    render(<StatsBar stats={baseStats} />);

    // The overdue card should have highlight styling (border-accent-red/50)
    const overdueCard = screen.getByText("45").closest(".stat-card")!;
    expect(overdueCard.className).toContain("border-accent-red/50");
  });

  it("does not highlight overdue card when overdueCount is 0", () => {
    render(<StatsBar stats={{ ...baseStats, overdueCount: 0 }} />);

    const overdueCard = screen.getByText("0").closest(".stat-card")!;
    // First "0" matches overdueCount. Should not have highlight.
    expect(overdueCard.className).not.toContain("border-accent-red/50");
  });
});
