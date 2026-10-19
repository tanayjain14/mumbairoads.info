export interface WardOffice {
  acEmail: string;
}

export const WARD_OFFICES = {
  A: { acEmail: "ac.a@mcgm.gov.in" },
  B: { acEmail: "ac.b@mcgm.gov.in" },
  C: { acEmail: "ac.c@mcgm.gov.in" },
  D: { acEmail: "ac.d@mcgm.gov.in" },
  E: { acEmail: "ac.e@mcgm.gov.in" },
  "F/S": { acEmail: "ac.fs@mcgm.gov.in" },
  "F/N": { acEmail: "ac.fn@mcgm.gov.in" },
  "G/S": { acEmail: "ac.gs@mcgm.gov.in" },
  "G/N": { acEmail: "ac.gn@mcgm.gov.in" },
  "H/E": { acEmail: "ac.heast@mcgm.gov.in" },
  "H/W": { acEmail: "ac.hw@mcgm.gov.in" },
  "K/E": { acEmail: "ac.ke@mcgm.gov.in" },
  "K/W": { acEmail: "ac.kw@mcgm.gov.in" },
  "P/S": { acEmail: "ac.ps@mcgm.gov.in" },
  "P/N": { acEmail: "ac.pn@mcgm.gov.in" },
  "R/S": { acEmail: "ac.rs@mcgm.gov.in" },
  "R/C": { acEmail: "ac.rc@mcgm.gov.in" },
  "R/N": { acEmail: "ac.rn@mcgm.gov.in" },
  L: { acEmail: "ac.l@mcgm.gov.in" },
  "M/E": { acEmail: "ac.meast@mcgm.gov.in" },
  "M/W": { acEmail: "ac.mw@mcgm.gov.in" },
  N: { acEmail: "ac.n@mcgm.gov.in" },
  S: { acEmail: "ac.s@mcgm.gov.in" },
  T: { acEmail: "ac.t@mcgm.gov.in" },
} as const satisfies Record<string, WardOffice>;

/**
 * Returns the verified BMC Assistant Commissioner office contact for a ward.
 *
 * Source:
 *   BMC's published directory "Address & E-mail ID's of Ward Assistant Commissioner/CFC"
 *   (portal.mcgm.gov.in), verified 2026-07-04.
 *
 * @param ward Canonical ward code from projects.json, e.g. "K/W".
 * @returns Office-level Assistant Commissioner email, or null for blank/unknown wards.
 */
export function wardOffice(ward: string | null): WardOffice | null {
  if (!ward) return null;

  return WARD_OFFICES[ward as keyof typeof WARD_OFFICES] ?? null;
}
