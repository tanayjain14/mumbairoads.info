# /// script
# dependencies = ["pdfplumber==0.11.11"]
# ///
"""Rebuild the lookup offline: uv run scripts/sources/import-bids.py <five PDFs>"""

from collections import Counter
from hashlib import sha256
from pathlib import Path
import sys

import pdfplumber


# These page ranges and column positions apply only to the reviewed editions.
# E-322 and W-447 omit the top border of the table on continuation pages.
BIDS = {
    "C-320": (67, 75, 295, None, "3587d0d63ba58bfd07d50078d36f97c0406ec83a2685b9a1d7e65bb1ba3495d3"),
    "E-322": (65, 71, 261, 75, "11147fd71750c6be1cf8d19f2132e7cc4ebe08673314afbb2a9dc2cacbdd76f6"),
    "W-445": (107, 119, 255, None, "00d5f7f31b3e7ad160abaf2894d0ee8761caf16977e66c94ce6a8b32a39bcc9e"),
    "W-446": (107, 118, 247, None, "5e1b5ebe894beda459d601c6bd472f6cdec92194af6ce7b9aa284780c85bb8f5"),
    "W-447": (108, 119, 249, 53, "6cc894dd359173af5f15191f364147ff05be2dc585c1bf9481895a7f80d83292"),
}
WARDS = {
    "FN": "F/N", "F/South": "F/S", "H East Ward": "H/E", "H West Ward": "H/W",
    "K East Ward": "K/E", "R/ Central": "R/C", "R/North": "R/N", "R/South": "R/S",
}


def rows(pdf, code, first, border):
    section = None
    for page in pdf.pages:
        top = [border] if border and page.page_number != first else []
        settings = {"explicit_horizontal_lines": top}
        if code == "C-320" and page.page_number == 69:
            # The final row has open cell borders. Extend the printed grid to its baseline.
            settings = {"explicit_horizontal_lines": [788], "explicit_vertical_lines": [143, 192, 263, 532]}
        table = page.extract_table(settings)
        for i, cells in enumerate(table):
            row = [" ".join((cell or "").split()) for cell in cells]
            if row[0].endswith(" Ward"):
                section = WARDS[row[0]]
            if not row[0].isdigit():
                continue
            if code == "W-447":
                if row[1] != "VII":  # column numbering in the header
                    continue
                ward, work, road, diameter, length = row[2:7]
                # Exclude other schemes (e.g. IMPROV-19). This agrees with the 18/18/41
                # roads in this tender's ward summary on page 119.
                proposed = row[7] in ("TOC", "RSC/TOC") and diameter.isdigit()
                quantities = [length] if proposed else []
            elif code in ("W-445", "W-446"):
                ward = section if code == "W-445" else row[1]
                work, road = row[2:4]
                # Only the pipe diameter columns, not the last two service connection columns.
                quantities = row[4:-2]
            else:
                fields = list(dict.fromkeys(filter(None, row)))
                if len(fields) != 3:
                    raise ValueError(f"Ambiguous {code} road row: {row}")
                _, ward, road = fields
                # A broken border sometimes splits the second line of a name into a new cell.
                if i + 1 < len(table) and not table[i + 1][0]:
                    extra = " ".join(filter(None, table[i + 1])).strip()
                    if extra and extra != road:
                        road += " " + extra
                work = code
                quantities = None

            key = f"{code}|{WARDS.get(ward, ward)}|{road.lower()}"
            eligible = work.replace(" ", "") == code and (
                quantities is None or any(q.isdigit() and int(q) > 0 for q in quantities)
            )
            yield key, page.page_number, int(row[0]), eligible


def main(paths):
    files = {sha256(path.read_bytes()).hexdigest(): path for path in paths}
    if set(files) != {spec[-1] for spec in BIDS.values()}:
        raise ValueError("Expected the five reviewed BMC PDFs. Check the source editions before importing.")

    result = []
    for code, (first, last, total, border, digest) in BIDS.items():
        with pdfplumber.open(files[digest], pages=range(first, last + 1)) as pdf:
            items = list(rows(pdf, code, first, border))
        if [n for _, _, n, _ in items] != list(range(1, total + 1)):
            raise ValueError(f"Unexpected serial numbers in {code}")
        counts = Counter(key for key, *_ in items)
        kept = [(key, p, n) for key, p, n, ok in items if ok and counts[key] == 1]
        print(f"{code}: {len(items)}/{total} rows read, {sum(ok for *_, ok in items)} eligible, {len(kept)} unique")
        result.extend(kept)

    # Publish lookup fingerprints and locators, not the schedules' street lists.
    lines = sorted(f'  "{sha256(key.encode()).hexdigest()}": [{p}, {n}]' for key, p, n in result)
    output = Path(__file__).resolve().parents[2] / "src/lib/data/tender-index.json"
    output.write_text("{\n" + ",\n".join(lines) + "\n}\n", encoding="utf-8")


if __name__ == "__main__":
    main(map(Path, sys.argv[1:]))
