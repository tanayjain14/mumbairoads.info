import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import InfoTip from "../InfoTip";

describe("InfoTip", () => {
  it("is hidden by default and opens on focus with accessible labeling", () => {
    render(<InfoTip term="Ward">Mumbai ward explanation</InfoTip>);

    const button = screen.getByRole("button", { name: "About Ward" });
    expect(button).toHaveAttribute("aria-label", "About Ward");
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();

    fireEvent.focus(button);

    const tooltip = screen.getByRole("tooltip");
    expect(tooltip).toHaveTextContent("Mumbai ward explanation");
    expect(button).toHaveAttribute("aria-describedby", tooltip.id);
  });

  it("opens on click and closes on Escape", () => {
    render(<InfoTip term="Overdue">Past the expected end date</InfoTip>);

    const button = screen.getByRole("button", { name: "About Overdue" });
    fireEvent.click(button);
    expect(screen.getByRole("tooltip")).toHaveTextContent("Past the expected end date");

    fireEvent.keyDown(button, { key: "Escape" });
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });

  it("closes when clicking outside", () => {
    render(
      <div>
        <InfoTip term="Disrupted">Active, overdue, and not-started length</InfoTip>
        <button type="button">Outside</button>
      </div>,
    );

    fireEvent.click(screen.getByRole("button", { name: "About Disrupted" }));
    expect(screen.getByRole("tooltip")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Outside" }));
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });
});
