"""Build data/index.json from extracted data/<year>/test<NN>.json files."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def build_index():
    man = json.loads((ROOT / "data" / "manifest.json").read_text(encoding="utf-8"))
    years = []
    for y in man["years"]:
        tests = []
        for t in y["tests"]:
            p = ROOT / "data" / str(y["year"]) / f"test{t['n']:02d}.json"
            if p.exists():
                d = json.loads(p.read_text(encoding="utf-8"))
                l_ok = bool(d.get("listening", {}).get("ok"))
                r_ok = bool(d.get("reading", {}).get("ok"))
                audio = d.get("audio")
            else:
                l_ok, r_ok, audio = False, False, t["listening"].get("audio")
            tests.append({
                "n": t["n"],
                "listening": {"ok": l_ok, "audio": audio},
                "reading": {"ok": r_ok},
            })
        years.append({"year": y["year"], "tests": tests})
    dst = ROOT / "data" / "index.json"
    dst.write_text(json.dumps({"years": years}, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"index written: {dst} ({len(years)} years)")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    build_index()
