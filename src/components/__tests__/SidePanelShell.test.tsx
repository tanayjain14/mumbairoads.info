import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import SidePanelShell, { SIDE_PANEL_HANDLE_WIDTH } from "../SidePanelShell";

describe("SidePanelShell", () => {
  it("toggles collapse state and keeps the handle width wired through the component", () => {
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
    expect(shell.style.getPropertyValue("--side-panel-handle-width")).toBe(SIDE_PANEL_HANDLE_WIDTH);

    const hideButton = screen.getByRole("button", { name: "Hide test panel" });
    expect(hideButton).toHaveAttribute("aria-controls", "test-panel");
    expect(hideButton).toHaveAttribute("aria-expanded", "true");
    expect(shell).toHaveClass("translate-x-0");

    fireEvent.click(hideButton);

    expect(onCollapsedChange).toHaveBeenLastCalledWith(true);
    expect(screen.getByRole("button", { name: "Show test panel" })).toHaveAttribute("aria-expanded", "false");
    expect(shell.className).toContain("translate-x-[calc(100%-var(--side-panel-handle-width))]");

    fireEvent.click(screen.getByRole("button", { name: "Show test panel" }));

    expect(onCollapsedChange).toHaveBeenLastCalledWith(false);
    expect(screen.getByRole("button", { name: "Hide test panel" })).toHaveAttribute("aria-expanded", "true");
    expect(shell).toHaveClass("translate-x-0");
  });
});
