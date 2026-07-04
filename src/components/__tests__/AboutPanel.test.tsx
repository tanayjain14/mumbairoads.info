import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import AboutPanel from "../AboutPanel";

describe("AboutPanel", () => {
  it("opens the about dialog from the header button", () => {
    render(<AboutPanel />);

    fireEvent.click(screen.getByRole("button", { name: "About" }));

    const dialog = screen.getByRole("dialog", { name: "About this dashboard" });
    expect(dialog).toBeInTheDocument();
    expect(dialog).toHaveFocus();
    expect(screen.getByRole("heading", { name: "The road-concretisation programme" })).toBeInTheDocument();
  });

  it("shows source links with external-link attributes", () => {
    render(<AboutPanel />);

    fireEvent.click(screen.getByRole("button", { name: "About" }));

    const sourceLink = screen.getByRole("link", { name: /BMC public roads dashboard/ });
    expect(sourceLink).toHaveAttribute("href", "https://roads.mcgm.gov.in/publicdashboard/");
    expect(sourceLink).toHaveAttribute("target", "_blank");
    expect(sourceLink).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("links to the road-work education page", () => {
    render(<AboutPanel />);

    fireEvent.click(screen.getByRole("button", { name: "About" }));

    const educationLink = screen.getByRole("link", {
      name: /Want the deeper story\? How road work happens in Mumbai/,
    });
    expect(educationLink).toHaveAttribute("href", "/how-road-work-happens");
    expect(educationLink).toHaveTextContent("the tendering chain, the monsoon rhythm, and the contractor guarantee");
  });

  it("closes with Escape and the close button", () => {
    render(<AboutPanel />);

    fireEvent.click(screen.getByRole("button", { name: "About" }));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "About this dashboard" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "About" }));
    fireEvent.click(screen.getByRole("button", { name: "Close About panel" }));
    expect(screen.queryByRole("dialog", { name: "About this dashboard" })).not.toBeInTheDocument();
  });
});
