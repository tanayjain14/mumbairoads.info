import { describe, expect, it } from "vitest";
import { getStatusDisplayText, MAP_LEGEND_ITEMS } from "./statusLabels";

describe("map status labels", () => {
  it("uses plain legend labels", () => {
    expect(MAP_LEGEND_ITEMS.map((item) => item.label)).toEqual([
      "Overdue",
      "Awaiting closeout",
      "Not Started",
      "Active work",
      "Completed",
      "On Hold",
      "No matched project",
    ]);
  });

  it("uses plain tooltip labels while keeping overdue days", () => {
    expect(getStatusDisplayText("overdue", 7)).toBe("Overdue by 7 days");
    expect(getStatusDisplayText("neglected", 0)).toBe("Not started");
    expect(getStatusDisplayText("completed", 0)).toBe("Completed");
    expect(getStatusDisplayText(null, 0)).toBe("No matched project in BMC data");
  });
});
