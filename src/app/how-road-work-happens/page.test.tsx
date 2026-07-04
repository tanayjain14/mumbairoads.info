import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import HowRoadWorkHappensPage, { dynamic, generateMetadata } from "./page";

describe("HowRoadWorkHappensPage", () => {
  it("is statically rendered with the approved metadata", () => {
    const metadata = generateMetadata();

    expect(dynamic).toBe("force-static");
    expect(metadata.title).toBe("How road work happens in Mumbai — Mumbai Roads Monitor");
    expect(metadata.description).toBe(
      "An educational guide to how BMC plans, tenders, builds, and guarantees Mumbai's roads — and what is and isn't publicly tracked.",
    );
  });

  it("renders the guide heading and external source links", () => {
    render(<HowRoadWorkHappensPage />);

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "How road work happens in Mumbai",
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Sources" })).toBeInTheDocument();

    const sourceLink = screen.getByRole("link", {
      name: "https://theprint.in/india/governance/bmcs-road-concretisation-project-has-turned-mumbai-into-a-maze-of-rubble-why-its-going-south/2495926/",
    });
    expect(sourceLink).toHaveAttribute(
      "href",
      "https://theprint.in/india/governance/bmcs-road-concretisation-project-has-turned-mumbai-into-a-maze-of-rubble-why-its-going-south/2495926/",
    );
    expect(sourceLink).toHaveAttribute("target", "_blank");
    expect(sourceLink).toHaveAttribute("rel", "noopener noreferrer");
  });
});
