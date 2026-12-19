import { pathToFileURL } from "node:url";
import { load, type CheerioAPI } from "cheerio";
import { parseIstClosingTimestamp } from "../src/lib/data/mahatenders-date";
import { assertCurrentScrape, isTransientFailure, readBoundedResponseText } from "../src/lib/data/refresh-http.mjs";
import type { ActiveTender, ActiveTendersFile } from "../src/lib/data/types";
import { writeDataFiles } from "./write-data-files";

export const MAHATENDERS_SOURCE = "https://mahatenders.gov.in";

const ORG_TENDERS_URL = `${MAHATENDERS_SOURCE}/nicgep/app?page=FrontEndTendersByOrganisation&service=page`;
const CLOUD_TENDERS_URL = "https://mumbairoads.info/api/cloud-refresh/tenders";
const OUTPUT_FILE = "tenders-active.json";
const FETCH_ATTEMPTS = 3;
const FETCH_TIMEOUT_MS = 90_000;
const MAX_RESPONSE_BYTES = 8 * 1024 * 1024;
const DETAIL_DELAY_MS = 500;
const MCGM_ORGANISATION = "Municipal Corporation of Greater Mumbai";
const ROADS_DEPARTMENT = /^Roads\s*(?:and|&)\s*Traffic Department$/i;
const TRAFFIC_SUBDEPARTMENT = /\(\s*Traffic\s*\)/i;
// Identifies the site honestly; about 10 requests a day, 500 ms apart (methodology: docs/methodology.md).
const USER_AGENT = "MumbaiRoadsMonitor/1.0 (Mumbai road works dashboard; +https://mumbairoads.info)";

export interface MahatendersListingRow {
  refNo: string;
  tenderId: string;
  title: string;
  ePublishedDate: string;
  closingDate: string;
  openingDate: string;
  orgChain: string;
  detailHref: string;
}

export interface MahatendersTenderDetail {
  refNo: string | null;
  tenderId: string | null;
  title: string | null;
  workDescription: string | null;
  category: string | null;
  estValueRupees: number | null;
  emdRupees: number | null;
  ePublishedDate: string | null;
  closingDate: string | null;
  openingDate: string | null;
  orgChain: string | null;
}

async function main(): Promise<void> {
  const payload = process.argv.includes("--cloud") ? await fetchCloudTenders() : await fetchActiveTenders();
  await writeDataFiles("public/data", { [OUTPUT_FILE]: `${JSON.stringify(payload, null, 2)}\n` });
  printSummary(payload);
}

export async function fetchCloudTenders(): Promise<ActiveTendersFile> {
  const token = process.env.TENDERS_REFRESH_PROXY_TOKEN;
  if (!token) throw new Error("TENDERS_REFRESH_PROXY_TOKEN is required for a cloud refresh");

  const started = Date.now();
  const response = await fetch(CLOUD_TENDERS_URL, {
    headers: { Authorization: `Bearer ${token}`, "User-Agent": "MumbaiRoadsMonitor-GitHubActions/1.0" },
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(300_000),
  });
  console.log(`Mumbai tender proxy returned HTTP ${response.status}`);
  const body = await readBoundedResponseText(response, "tender refresh proxy", MAX_RESPONSE_BYTES);
  const payload: ActiveTendersFile = JSON.parse(body);
  assertValidActiveTendersFile(payload);
  assertCurrentScrape(payload.scrapedAt, started);
  return payload;
}

export async function fetchActiveTenders(): Promise<ActiveTendersFile> {
  const scrapedAt = new Date().toISOString();
  const session = new FetchSession();

  console.log("Fetching mahatenders organisation page");
  const orgHtml = await session.get(ORG_TENDERS_URL, "organisation list");
  const { href, count } = parseOrganisationTenderLink(orgHtml);

  console.log("Fetching MCGM tender listing");
  const listingUrl = absoluteUrl(href);
  const listingHtml = await session.get(listingUrl, "MCGM tender listing", ORG_TENDERS_URL);
  const listingRows = parseRoadTenderListing(listingHtml, count);

  console.log(`Found ${listingRows.length} Roads and Traffic Department listing rows`);
  const tenders: ActiveTender[] = [];

  for (let index = 0; index < listingRows.length; index += 1) {
    const row = listingRows[index]!;
    if (index > 0) {
      await sleep(DETAIL_DELAY_MS);
    }

    console.log(`Fetching detail ${index + 1}/${listingRows.length}: ${row.tenderId}`);
    const detailHtml = await session.get(absoluteUrl(row.detailHref), `tender detail ${row.tenderId}`, listingUrl);
    const detail = parseTenderDetail(detailHtml);
    tenders.push(mergeActiveTender(row, detail));
  }

  const payload: ActiveTendersFile = {
    scrapedAt,
    source: MAHATENDERS_SOURCE,
    tenders: sortByClosingDate(tenders),
  };

  assertValidActiveTendersFile(payload);
  return payload;
}

class FetchSession {
  private readonly cookies = new Map<string, string>();
  private readonly deadline = AbortSignal.timeout(210_000);

  async get(url: string, label: string, referer?: string): Promise<string> {
    for (let attempt = 1; ; attempt += 1) {
      let response: Response | undefined;
      try {
        const headers: HeadersInit = {
          "User-Agent": USER_AGENT,
          Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          "Accept-Language": "en-IN,en;q=0.9",
        };
        const cookieHeader = this.cookieHeader();
        if (cookieHeader) headers.Cookie = cookieHeader;
        if (referer) headers.Referer = referer;

        response = await fetch(url, {
          headers,
          redirect: "error",
          cache: "no-store",
          signal: AbortSignal.any([this.deadline, AbortSignal.timeout(FETCH_TIMEOUT_MS)]),
        });
        const html = await readBoundedResponseText(response, label, MAX_RESPONSE_BYTES);
        this.storeCookies(response);
        return html;
      } catch (error) {
        if (this.deadline.aborted || attempt === FETCH_ATTEMPTS || !isTransientFailure(response, error)) {
          const reason = error instanceof Error ? error.message : String(error);
          throw new Error(`Failed to fetch ${label} after ${attempt} attempt(s): ${reason}`);
        }
        const backoffMs = 1_000 * 2 ** (attempt - 1);
        console.warn(`Fetch ${label} attempt ${attempt} failed; retrying in ${backoffMs}ms`);
        await sleep(backoffMs);
      }
    }
  }

  private cookieHeader(): string {
    return Array.from(this.cookies.entries())
      .map(([name, value]) => `${name}=${value}`)
      .join("; ");
  }

  private storeCookies(response: Response): void {
    for (const header of response.headers.getSetCookie()) {
      const [cookiePair] = header.split(";");
      if (!cookiePair) continue;

      const separatorIndex = cookiePair.indexOf("=");
      if (separatorIndex === -1) continue;

      const name = cookiePair.slice(0, separatorIndex).trim();
      const value = cookiePair.slice(separatorIndex + 1).trim();
      if (name) this.cookies.set(name, value);
    }
  }
}

export function parseOrganisationTenderLink(html: string): { href: string; count: number } {
  const $ = load(html);
  const rows = $("tr").toArray();

  for (const row of rows) {
    const cells = $(row).children("td");
    if (cells.length < 3) continue;

    const organisationName = cleanText(cells.eq(1).text());
    if (organisationName !== MCGM_ORGANISATION) continue;

    const link = cells.eq(2).find("a[href*='FrontEndTendersByOrganisation'][href*='sp=']").first();
    const href = link.attr("href");
    const count = Number(cleanText(link.text()).replace(/,/g, ""));
    if (!href || !Number.isSafeInteger(count) || count <= 0) {
      throw new Error(`Found ${MCGM_ORGANISATION} row but no valid tender-count link`);
    }
    return { href: decodeHtmlAttribute(href), count };
  }

  throw new Error(`Could not find ${MCGM_ORGANISATION} in organisation page`);
}

export function parseRoadTenderListing(html: string, expectedCount: number): MahatendersListingRow[] {
  const $ = load(html);
  const header = $("tr").toArray().find((row) =>
    $(row).children("td,th").toArray().some((cell) => normalizeHeaderText($(cell).text()) === "organisationchain"),
  );
  if (!header) {
    throw new Error("Mahatenders listing shape changed: expected tender table header row was not found");
  }

  const headers = $(header).children("td,th").toArray().map((cell) => normalizeHeaderText($(cell).text()));
  const columns = {
    serial: findHeaderIndex(headers, "S.No"),
    ePublishedDate: findHeaderIndex(headers, "E-Published Date"),
    closingDate: findHeaderIndex(headers, "Closing Date"),
    openingDate: findHeaderIndex(headers, "Opening Date"),
    titleAndIds: findHeaderIndex(headers, "Title and Ref.No./Tender ID"),
    orgChain: findHeaderIndex(headers, "Organisation Chain"),
  };
  const tenders: MahatendersListingRow[] = [];
  let listedRows = 0;

  for (const row of $(header).closest("table").find("tr").toArray()) {
    const cells = $(row).children("td");
    const serialText = cleanText(cells.eq(columns.serial).text());
    if (!/^\d+$/.test(serialText)) continue;
    listedRows += 1;
    if (Number(serialText) !== listedRows) throw new Error("MCGM tender rows are missing or repeated");

    const orgChain = cleanText(cells.eq(columns.orgChain).text());
    if (!isRoadsTender(orgChain)) continue;

    const titleCell = cells.eq(columns.titleAndIds);
    const href = titleCell.find("a[href*='FrontEndViewTender'][href*='sp=']").first().attr("href");
    const titleFromLink = stripOuterBrackets(cleanText(titleCell.find("a").first().text()));
    const ids = parseTitleCellIdentifiers(cleanText(titleCell.text()));

    if (!href) {
      throw new Error(`Mahatenders listing shape changed: Roads row ${serialText} has no tender detail link`);
    }
    if (!ids.refNo || !ids.tenderId) {
      throw new Error(`Mahatenders listing shape changed: Roads row ${serialText} is missing ref/tender id`);
    }

    tenders.push({
      refNo: ids.refNo,
      tenderId: ids.tenderId,
      title: titleFromLink || ids.title || ids.refNo,
      ePublishedDate: cleanText(cells.eq(columns.ePublishedDate).text()),
      closingDate: cleanText(cells.eq(columns.closingDate).text()),
      openingDate: cleanText(cells.eq(columns.openingDate).text()),
      orgChain,
      detailHref: decodeHtmlAttribute(href),
    });
  }

  // A truncated page may contain hundreds of valid rows but none from Roads.
  if (!listedRows || listedRows !== expectedCount) {
    throw new Error(`Incomplete MCGM tender listing: expected ${expectedCount} rows, found ${listedRows}`);
  }

  return tenders;
}

function isRoadsTender(chain: string): boolean {
  const [organisation, department] = chain.split(/\s*\|\|\s*/);
  if (organisation !== MCGM_ORGANISATION || !department) throw new Error("Invalid MCGM organisation chain");
  if (ROADS_DEPARTMENT.test(department)) return !TRAFFIC_SUBDEPARTMENT.test(chain);
  if (/\broads?\b/i.test(department) || /\(Roads\)/i.test(chain)) {
    throw new Error("Unrecognised MCGM Roads department");
  }
  return false;
}

export function parseTenderDetail(html: string): MahatendersTenderDetail {
  const $ = load(html);
  const productCategory = readField($, "Product Category");
  const subCategory = readField($, "Sub category");
  const category = combineCategory(productCategory, subCategory);

  return {
    refNo: nullableText(readField($, "Tender Reference Number")),
    tenderId: nullableText(readField($, "Tender ID")),
    title: nullableText(readField($, "Title")),
    workDescription: nullableText(readField($, "Work Description")),
    category,
    estValueRupees: parseRupees(readField($, "Tender Value in")),
    emdRupees: parseRupees(readField($, "EMD Amount in")),
    ePublishedDate: nullableText(readField($, "Published Date")),
    closingDate: nullableText(readField($, "Bid Submission End Date")),
    openingDate: nullableText(readField($, "Bid Opening Date")),
    orgChain: nullableText(readField($, "Organisation Chain")),
  };
}

export function mergeActiveTender(listing: MahatendersListingRow, detail: MahatendersTenderDetail): ActiveTender {
  if (detail.refNo && detail.refNo !== listing.refNo) {
    throw new Error(`Detail ref number mismatch for ${listing.tenderId}: listing=${listing.refNo} detail=${detail.refNo}`);
  }
  if (detail.tenderId !== listing.tenderId || !detail.closingDate) {
    throw new Error(`Missing or mismatched detail page for ${listing.tenderId}`);
  }

  const title = detail.title ?? listing.title;
  const workDescription = detail.workDescription ?? title;

  return {
    refNo: listing.refNo,
    tenderId: listing.tenderId,
    title,
    workDescription,
    category: detail.category,
    estValueRupees: detail.estValueRupees,
    emdRupees: detail.emdRupees,
    ePublishedDate: detail.ePublishedDate ?? listing.ePublishedDate,
    closingDate: detail.closingDate,
    openingDate: detail.openingDate ?? listing.openingDate,
    orgChain: detail.orgChain ?? listing.orgChain,
    wardHint: parseWardHint(`${title} ${workDescription}`),
  };
}

export function parseWardHint(text: string): string | null {
  const normalizedText = text.replace(/\s+/g, " ");
  const directionalWardMatch = normalizedText.match(/\b([A-Z])\s*[-/ ]\s*(East|West|North|South)\s+[Ww]ard\b/i);
  if (directionalWardMatch?.[1] && directionalWardMatch[2]) {
    return `${directionalWardMatch[1].toUpperCase()}/${directionalWardMatch[2][0].toUpperCase()}`;
  }

  const wardMatch = normalizedText.match(
    /\b((?:[A-Z](?:\/[A-Z])?\s*(?:,|\/|\band\b|\bAND\b|&)?\s*){1,8})\s+[Ww]ards?\b/,
  );
  if (!wardMatch?.[1]) return null;

  const wards = wardMatch[1]
    .replace(/\band\b/gi, "/")
    .replace(/&/g, "/")
    .replace(/,/g, "/")
    .split("/")
    .map((part) => part.trim().toUpperCase())
    .filter(Boolean);

  const validWards = wards.filter((ward) => /^[A-Z](?:\/[A-Z])?$/.test(ward));
  if (validWards.length === 0) return null;

  return Array.from(new Set(validWards)).join("/");
}

export function parseRupees(value: string | null): number | null {
  if (!value) return null;
  if (/^NA$/i.test(value.trim())) return null;

  const normalized = value.replace(/,/g, "").replace(/[^\d.]/g, "");
  if (!normalized) return null;

  const amount = Number(normalized);
  return Number.isFinite(amount) ? amount : null;
}

export function assertValidActiveTendersFile(payload: ActiveTendersFile): void {
  if (!payload.scrapedAt || Number.isNaN(new Date(payload.scrapedAt).getTime())) {
    throw new Error("Invalid active tenders file: scrapedAt must be an ISO timestamp");
  }
  if (payload.source !== MAHATENDERS_SOURCE) {
    throw new Error(`Invalid active tenders file: source must be ${MAHATENDERS_SOURCE}`);
  }
  if (!Array.isArray(payload.tenders)) {
    throw new Error("Invalid active tenders file: tenders must be an array");
  }
  const ids = new Set<string>();
  for (let index = 0; index < payload.tenders.length; index += 1) {
    const tender = payload.tenders[index]!;
    assertNonEmptyString(tender.refNo, `tenders[${index}].refNo`);
    if (!/^\d{4}_MCGM_\d+_\d+$/.test(tender.tenderId) || ids.has(tender.tenderId)) {
      throw new Error(`Invalid or duplicate tender id at row ${index}`);
    }
    ids.add(tender.tenderId);
    assertNonEmptyString(tender.title, `tenders[${index}].title`);
    assertNonEmptyString(tender.workDescription, `tenders[${index}].workDescription`);
    for (const field of ["ePublishedDate", "closingDate", "openingDate"] as const) {
      if (parseIstClosingTimestamp(tender[field]) === null) {
        throw new Error(`Invalid ${field} on tender ${tender.tenderId}`);
      }
    }
    assertNonEmptyString(tender.orgChain, `tenders[${index}].orgChain`);

    if (!isRoadsTender(tender.orgChain)) {
      throw new Error(`Invalid active tenders file: tenders[${index}].orgChain is not a Roads department row`);
    }
    if (tender.category !== null && typeof tender.category !== "string") {
      throw new Error(`Invalid active tenders file: tenders[${index}].category must be string|null`);
    }
    if (!isNullableNonNegativeNumber(tender.estValueRupees)) {
      throw new Error(`Invalid active tenders file: tenders[${index}].estValueRupees must be number|null`);
    }
    if (!isNullableNonNegativeNumber(tender.emdRupees)) {
      throw new Error(`Invalid active tenders file: tenders[${index}].emdRupees must be number|null`);
    }
    if (tender.wardHint !== null && typeof tender.wardHint !== "string") {
      throw new Error(`Invalid active tenders file: tenders[${index}].wardHint must be string|null`);
    }
  }
}

function findHeaderIndex(headers: string[], label: string): number {
  const index = headers.indexOf(normalizeHeaderText(label));
  if (index === -1) {
    throw new Error(`Mahatenders listing shape changed: missing "${label}" column`);
  }
  return index;
}

function parseTitleCellIdentifiers(text: string): { title: string | null; refNo: string | null; tenderId: string | null } {
  const bracketValues = Array.from(text.matchAll(/\[([^\]]+)\]/g), (match) => cleanText(match[1] ?? ""));
  const tenderId = text.match(/\b\d{4}_MCGM_\d+_\d+\b/)?.[0] ?? null;
  const tenderIdIndex = tenderId ? bracketValues.findIndex((value) => value === tenderId) : -1;
  const refNo = tenderIdIndex > 0 ? bracketValues[tenderIdIndex - 1] : null;
  const title = bracketValues.length > 0 ? bracketValues[0] : null;

  return { title, refNo, tenderId };
}

function readField($: CheerioAPI, label: string): string | null {
  const labelNeedle = normalizeLabel(label);

  for (const cell of $("td.td_caption").toArray()) {
    const current = normalizeLabel($(cell).text());
    if (!current.includes(labelNeedle)) continue;

    const value = cleanText($(cell).nextAll("td").first().text());
    return value || null;
  }

  return null;
}

function combineCategory(productCategory: string | null, subCategory: string | null): string | null {
  const product = nullableText(productCategory);
  const sub = nullableText(subCategory);
  if (!product) return sub;
  if (!sub) return product;
  return `${product} / ${sub}`;
}

function sortByClosingDate(tenders: ActiveTender[]): ActiveTender[] {
  return [...tenders].sort((a, b) => {
    const aTime = parseIstClosingTimestamp(a.closingDate) ?? Infinity;
    const bTime = parseIstClosingTimestamp(b.closingDate) ?? Infinity;
    return aTime - bTime || a.tenderId.localeCompare(b.tenderId);
  });
}

function printSummary(payload: ActiveTendersFile): void {
  console.log("");
  console.log("Active tender refresh complete");
  console.log(`Scraped at: ${payload.scrapedAt}`);
  console.log(`Tenders: ${payload.tenders.length}`);
  console.log(`Output: public/data/${OUTPUT_FILE}`);
}

function absoluteUrl(href: string): string {
  const url = new URL(href, MAHATENDERS_SOURCE);
  if (url.origin !== MAHATENDERS_SOURCE || url.username || url.password) {
    throw new Error("Unexpected Mahatenders link");
  }
  return url.href;
}

function decodeHtmlAttribute(value: string): string {
  return value.replace(/&amp;/g, "&");
}

function stripOuterBrackets(value: string): string {
  const trimmed = value.trim();
  return trimmed.startsWith("[") && trimmed.endsWith("]") ? trimmed.slice(1, -1).trim() : trimmed;
}

function normalizeHeaderText(value: string): string {
  return value.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]/g, "");
}

function normalizeLabel(value: string): string {
  return cleanText(value)
    .replace(/₹/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function cleanText(value: string | null | undefined): string {
  return (value ?? "")
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function nullableText(value: string | null): string | null {
  const cleaned = cleanText(value);
  if (!cleaned || /^NA$/i.test(cleaned)) return null;
  return cleaned;
}

function assertNonEmptyString(value: string, label: string): void {
  if (!value || typeof value !== "string") {
    throw new Error(`Invalid active tenders file: ${label} must be a non-empty string`);
  }
}

function isNullableNonNegativeNumber(value: number | null): boolean {
  return value === null || (typeof value === "number" && Number.isFinite(value) && value >= 0);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(() => {
    console.error("Active tender refresh failed");
    process.exitCode = 1;
  });
}
