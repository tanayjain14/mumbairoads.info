import { describe, expect, it } from "vitest";
import { formatBmcDate, formatDateIST, formatTimestampIST, MALFORMED_BMC_DATE_LABEL } from "./format";

describe("formatTimestampIST", () => {
  it("formats an instant in IST with a fixed month abbreviation", () => {
    expect(formatTimestampIST("2026-09-30T08:56:31.936Z")).toBe("30 Sep 2026, 02:26 pm IST");
  });

  it("rolls the calendar date over at IST midnight, not UTC midnight", () => {
    expect(formatTimestampIST("2026-09-30T18:29:00.000Z")).toBe("30 Sep 2026, 11:59 pm IST");
    expect(formatTimestampIST("2026-09-30T18:30:00.000Z")).toBe("1 Oct 2026, 12:00 am IST");
  });

  it("renders noon as 12 pm", () => {
    expect(formatTimestampIST("2026-07-06T06:30:00.000Z")).toBe("6 Jul 2026, 12:00 pm IST");
  });

  it("reports a missing timestamp and passes an unparseable one through", () => {
    expect(formatTimestampIST(undefined)).toBe("Unavailable");
    expect(formatTimestampIST("not a date")).toBe("not a date");
  });
});

describe("formatDateIST", () => {
  it("returns the IST calendar date", () => {
    expect(formatDateIST("2026-07-06T07:41:54.298Z")).toBe("6 Jul 2026");
    expect(formatDateIST("2026-07-05T19:00:00.000Z")).toBe("6 Jul 2026");
  });

  it("returns null for missing or invalid input", () => {
    expect(formatDateIST(null)).toBeNull();
    expect(formatDateIST("garbage")).toBeNull();
  });
});

describe("formatBmcDate", () => {
  it("formats a civil date without timezone shifts", () => {
    expect(formatBmcDate("2026-09-01")).toEqual({ label: "1 Sep 2026", isMalformed: false });
  });

  it("flags impossible or out-of-range dates instead of guessing", () => {
    expect(formatBmcDate("2026-02-30")).toMatchObject({ label: MALFORMED_BMC_DATE_LABEL, isMalformed: true });
    expect(formatBmcDate("1999-01-01")).toMatchObject({ isMalformed: true, title: "1999-01-01" });
    expect(formatBmcDate("01/02/2026")).toMatchObject({ isMalformed: true });
  });

  it("labels a missing date as N/A", () => {
    expect(formatBmcDate(null)).toEqual({ label: "N/A", isMalformed: false });
  });
});
