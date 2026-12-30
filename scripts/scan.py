"""Scan the source folder and write data/manifest.json.

Usage:
  python scripts/scan.py --src "D:\\Toeic" [--check]
"""
import argparse
import json
import re
import sys
from pathlib import Path

PATTERN = re.compile(
    r"TOEIC (\d{4}) - Test (\d{1,2}) - (Listening|Reading) - (De thi|Dap an|Audio)\.(pdf|mp3)$",
    re.IGNORECASE,
)
EXPECTED_TESTS = {2021: 5}  # all other years: 10
AUDIO_YEARS = {2019, 2020, 2021, 2022, 2026, 2027}  # informational only


def scan(src: Path) -> dict:
    root = src / "1. De thi"
    if not root.is_dir():
        raise SystemExit(f"Missing folder: {root}")
    found: dict[tuple[int, int, str, str], str] = {}
    for p in root.rglob("*"):
        if not p.is_file():
            continue
        m = PATTERN.search(p.name)
        if not m:
            continue
        year, n, skill, kind = int(m.group(1)), int(m.group(2)), m.group(3), m.group(4)
        key = (year, n, skill.lower(), kind.lower().replace(" ", ""))
        found[key] = p.relative_to(src).as_posix()

    years = sorted({k[0] for k in found})
    out = []
    for y in years:
        nums = sorted({k[1] for k in found if k[0] == y})
        tests = []
        for n in nums:
            entry = {"n": n}
            for skill in ("listening", "reading"):
                s = {
                    "deThi": found.get((y, n, skill, "dethi")),
                    "dapAn": found.get((y, n, skill, "dapan")),
                }
                if skill == "listening":
                    s["audio"] = found.get((y, n, skill, "audio"))
                entry[skill] = s
            tests.append(entry)
        out.append({"year": y, "tests": tests})
    return {"source": str(src), "years": out}


def check(manifest: dict) -> int:
    bad = 0
    print(f"{'year':<6}{'test':<6}{'L.de':<6}{'L.dap':<7}{'L.aud':<7}{'R.de':<6}{'R.dap':<7}")
    for y in manifest["years"]:
        for t in y["tests"]:
            L, R = t["listening"], t["reading"]
            mark = lambda v: "Y" if v else "-"
            row = (
                f"{y['year']:<6}{t['n']:<6}{mark(L['deThi']):<6}{mark(L['dapAn']):<7}"
                f"{mark(L['audio']):<7}{mark(R['deThi']):<6}{mark(R['dapAn']):<7}"
            )
            print(row)
            if not (L["deThi"] and L["dapAn"] and R["deThi"] and R["dapAn"]):
                bad += 1
        expected = EXPECTED_TESTS.get(y["year"], 10)
        if len(y["tests"]) != expected:
            print(f"!! {y['year']}: {len(y['tests'])} tests, expected {expected}")
            bad += 1
    print(f"\nincomplete or unexpected: {bad}")
    return 0


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", required=True)
    ap.add_argument("--check", action="store_true")
    ap.add_argument("--out", default=str(Path(__file__).resolve().parent.parent / "data" / "manifest.json"))
    args = ap.parse_args()

    manifest = scan(Path(args.src))
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"wrote {out}")
    if args.check:
        return check(manifest)
    return 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    raise SystemExit(main())
