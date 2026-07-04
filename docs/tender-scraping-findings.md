# Mahatenders Road Tender Scraping Findings

Date checked: 2026-07-04

## Outcome

Blocked for automated PDF download.

`mahatenders.gov.in` exposes the MCGM organisation tender listing and individual tender detail pages anonymously. It does not expose the tender notice/work item documents anonymously: every viable document route I tested redirects to the NIC `DocDownCaptcha` page. The target BMC Roads department tenders are discoverable, but the PDFs require a human CAPTCHA solve.

I did not add `scripts/scrape-mahatenders.ts` because it would be speculative: it could list the rows, but it could not satisfy the required anonymous PDF downloads.

## Mahatenders probes

Base URL tested:

```text
https://mahatenders.gov.in/nicgep/app
```

TLS note: `curl -k` was required during probing. If this is automated later, it will likely need the same scoped TLS exception pattern already used by `scripts/refresh-data.ts`.

Advanced search:

```text
https://mahatenders.gov.in/nicgep/app?page=FrontEndAdvancedSearch&service=page
```

Findings:

- Search page loads anonymously.
- `Municipal Corporation of Greater Mumbai` is present as an organisation option.
- Search submission is CAPTCHA-gated (`captchaText`, base64 CAPTCHA image, "Provide Captcha and click on Search button to list all active tenders.").

Tender status:

```text
https://mahatenders.gov.in/nicgep/app?page=WebTenderStatusLists&service=page
```

Findings:

- Page loads anonymously.
- Tender-status search is also CAPTCHA-gated.

Tenders by organisation:

```text
https://mahatenders.gov.in/nicgep/app?page=FrontEndTendersByOrganisation&service=page
```

Findings:

- Page loads anonymously.
- The filter form is CAPTCHA-gated, but the organisation count links work without solving CAPTCHA.
- `Municipal Corporation of Greater Mumbai` showed 517 tenders.
- Following the MCGM organisation direct link returned the full tender table without CAPTCHA.
- The table columns are: serial number, published date, closing date, opening date, title/ref/tender ID, organisation chain.

Current target examples found in that anonymous table:

```text
2026_MCGM_1314001_1 | AC-216 | Attending pothole/bad patches by using Mastic Asphalt on roads less than 9 mtrs, including roads less than 6 mtrs, in A/B/C/D/E wards, Zone-I, City Division | Municipal Corporation of Greater Mumbai || Roads and Traffic Department || Deputy Chief Engineer (Roads) City
2026_MCGM_1313999_1 | AC-215 | Attending pothole/bad patches by using Mastic Asphalt on roads more than 9 mtrs in A/B/C/D/E wards, Zone-I, City Division | Municipal Corporation of Greater Mumbai || Roads and Traffic Department || Deputy Chief Engineer (Roads) City
2026_MCGM_1299887_2 | AMC(P)/684 | supply of coldmix for monsoon | Municipal Corporation of Greater Mumbai || Roads and Traffic Department || Deputy Chief Engineer (Roads) City
```

One anonymous detail page tested:

```text
https://mahatenders.gov.in/nicgep/app?component=%24DirectLink&page=FrontEndViewTender&service=direct&session=T&sp=STijDE1klE8LRZzA1SrUK6A%3D%3D
```

Findings from this AC-216 detail page:

- Tender reference: `AC-216`
- Tender ID: `2026_MCGM_1314001_1`
- Product category: `Civil Works - Roads`
- Document download/sale dates: `04-Jul-2026 11:00 AM` to `11-Jul-2026 04:00 PM`
- NIT document name is visible: `Tendernotice_1.pdf`
- Work item document names are visible: `AC216FinalDT07032026.pdf`, `BOQ_2253689.xls`

Download attempts from the detail page:

```text
/nicgep/app?component=docDownoad&page=FrontEndTenderDetails&service=direct&session=T
/nicgep/app?component=%24DirectLink_8&page=FrontEndTenderDetails&service=direct&session=T
/nicgep/app?component=%24DirectLink_9&page=FrontEndTenderDetails&service=direct&session=T&sp=...
```

Observed behavior:

- `component=docDownoad` returned HTML, not a PDF. The returned page is `DocDownCaptcha` with `captchaText`, a base64 CAPTCHA image, and heading `Document Download`.
- `DirectLink_8` ("Download as zip file") returned the same `DocDownCaptcha` page.
- `DirectLink_9` opened a document digital-signature popup, not the file.
- A guessed direct `tnid` style URL ended on the common error page.

## MCGM portal fallback probes

Main portal:

```text
https://portal.mcgm.gov.in
```

Findings:

- Normal curl user agents got a SAP iView compatibility error.
- An IE-compatible user agent loaded the portal pages:

```text
Mozilla/5.0 (Windows NT 6.1; Trident/7.0; rv:11.0) like Gecko
```

Tender overview:

```text
https://portal.mcgm.gov.in/irj/portal/anonymous/qletenders_new
```

Findings:

- Page loads anonymously and contains static PDF links under `/irj/go/km/docs/documents/Tenders/...`.
- Static PDFs download anonymously. Example tested:

```text
https://portal.mcgm.gov.in/irj/go/km/docs/documents/Tenders/ETH/ETH_8000109240_180526.pdf
```

This returned `200 application/pdf`.

Why it is not a complete fallback:

- The current static overview did not contain the target mahatenders Roads department IDs/titles/files such as `2026_MCGM_1314001_1`, `2026_MCGM_1313999_1`, `AC216FinalDT07032026.pdf`, or `AC-216`.
- It contains many recent public PDFs, but the road-like hits are mostly SWM, hydraulics, traffic signals, Deonar Abattoir, or ward maintenance items.
- The `qletendersotherdept_new` page has recent road-adjacent ward maintenance PDFs, such as rumblers and thermoplastic painting, but they are not the MCGM Roads and Traffic department tenders requested here.

Major projects page:

```text
https://portal.mcgm.gov.in/irj/portal/anonymous/qlmProject
```

Findings:

- Contains direct static Roads and Traffic PDFs, but the relevant Roads examples are from 2019, not recent.

Old SRM tender status links:

```text
https://tendering.mcgm.gov.in:8000/sap/bc/bsp/sap/zmcgm_3st_open/default.htm
https://tendering.mcgm.gov.in:8000/sap/bc/bsp/sap/zmcgm_3st_close/default.htm
```

Findings:

- DNS failed: `Could not resolve host: tendering.mcgm.gov.in`.

Roads progress dashboard:

```text
https://roads.mcgm.gov.in/publicdashboard/
```

Findings:

- Public Angular dashboard loaded.
- The JavaScript bundle exposes roads progress/report endpoints under `https://roads.mcgm.gov.in:3000/api/`, including mastic work and contractor-wise report routes.
- It did not expose tender-notice PDF routes or the mahatenders target document names.

## Recommended manual path

1. Open the mahatenders organisation listing:

```text
https://mahatenders.gov.in/nicgep/app?page=FrontEndTendersByOrganisation&service=page
```

2. Use the `Municipal Corporation of Greater Mumbai` count link to reach the anonymous MCGM tender table.

3. Filter for current Roads department rows. Good current IDs from 2026-07-04 are:

```text
2026_MCGM_1314001_1
2026_MCGM_1313999_1
2026_MCGM_1299887_2
```

4. Open the tender detail page and manually solve the document download CAPTCHA for:

```text
Tendernotice_1.pdf
AC216FinalDT07032026.pdf
```

5. Save downloaded PDFs as stable filenames under:

```text
data/tenders/road/
```

For example:

```text
data/tenders/road/2026_MCGM_1314001_1-Tendernotice_1.pdf
```

6. Process manually downloaded PDFs:

```text
npx tsx scripts/process-tender-pdf.ts data/tenders/road/2026_MCGM_1314001_1-Tendernotice_1.pdf
```

Many active tender notices will not contain awarded-contractor data; that is expected. Contractor extraction should be evaluated on awarded/completed tender PDFs when available.

## Future ideas

- Awarded-contract values (who won, final ₹) are CAPTCHA-gated; revisit if a machine-readable AOC source appears or via manual document analysis.
