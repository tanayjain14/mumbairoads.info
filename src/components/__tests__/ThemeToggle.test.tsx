import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import ThemeToggle from "../ThemeToggle";

describe("ThemeToggle", () => {
  afterEach(() => {
    document.documentElement.className = "";
    document.documentElement.style.colorScheme = "";
    window.localStorage.clear();
  });

  it("toggles the light class and persists the selected theme", () => {
    render(<ThemeToggle />);

    const toggle = screen.getByRole("button", { name: "Switch to light theme" });
    expect(document.documentElement).not.toHaveClass("light");

    fireEvent.click(toggle);
    expect(document.documentElement).toHaveClass("light");
    expect(document.documentElement.style.colorScheme).toBe("light");
    expect(window.localStorage.getItem("theme")).toBe("light");

    fireEvent.click(screen.getByRole("button", { name: "Switch to dark theme" }));
    expect(document.documentElement).not.toHaveClass("light");
    expect(document.documentElement.style.colorScheme).toBe("dark");
    expect(window.localStorage.getItem("theme")).toBe("dark");
  });
});
