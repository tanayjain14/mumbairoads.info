import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import SidePanelShell from "../SidePanelShell";

describe("SidePanelShell", () => {
  it("toggles with an in-panel hide button and a collapsed floating reopen control", () => {
    const onCollapsedChange = vi.fn();

    function Harness() {
      const [collapsed, setCollapsed] = useState(false);

      return (
        <SidePanelShell
          panelId="test-panel"
          label="test panel"
          collapsed={collapsed}
          onCollapsedChange={(nextCollapsed) => {
            onCollapsedChange(nextCollapsed);
            setCollapsed(nextCollapsed);
          }}
        >
          <div>Panel content</div>
        </SidePanelShell>
      );
    }

    render(<Harness />);

    const shell = document.querySelector(".side-panel-collapsible-shell") as HTMLElement;
    const panel = screen.getByText("Panel content").closest("#test-panel") as HTMLElement;

    const hideButton = screen.getByRole("button", { name: "Hide test panel" });
    expect(hideButton).toHaveAttribute("aria-controls", "test-panel");
    expect(hideButton).toHaveAttribute("aria-expanded", "true");
    expect(panel).toContainElement(hideButton);
    expect(shell).toHaveClass("translate-x-0");

    fireEvent.click(hideButton);

    expect(onCollapsedChange).toHaveBeenLastCalledWith(true);
    const showButton = screen.getByRole("button", { name: "Show test panel" });
    expect(showButton).toHaveAttribute("aria-controls", "test-panel");
    expect(showButton).toHaveAttribute("aria-expanded", "false");
    expect(showButton).toHaveClass("map-control-card");
    expect(panel).not.toContainElement(showButton);
    expect(shell).toHaveClass("translate-x-full");
    expect(panel).toHaveAttribute("inert");

    fireEvent.click(showButton);

    expect(onCollapsedChange).toHaveBeenLastCalledWith(false);
    expect(panel).not.toHaveAttribute("inert");
    expect(screen.getByRole("button", { name: "Hide test panel" })).toHaveAttribute("aria-expanded", "true");
    expect(shell).toHaveClass("translate-x-0");
  });
});
