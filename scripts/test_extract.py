"""Sanity assertions on extracted spike tests (2019:1, 2020:1, 2027:1)."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

for year in (2019, 2020, 2027):
    p = ROOT / "data" / str(year) / "test01.json"
    assert p.exists(), f"missing {p}"
    d = json.loads(p.read_text(encoding="utf-8"))
    for kind, expected_first, expected_last in (("listening", 1, 100), ("reading", 101, 200)):
        s = d[kind]
        assert s["ok"] is True, f"{year} T01 {kind} not ok: {s['errors']}"
        qs = s["questions"]
        assert len(qs) == 100, f"{year} T01 {kind} count {len(qs)}"
        assert [q["n"] for q in qs] == list(range(expected_first, expected_last + 1))
        for q in qs:
            assert q["answer"] in ("A", "B", "C", "D"), f"{year} Q{q['n']} invalid answer {q['answer']}"
            assert q["answer"] in q["choices"], f"{year} Q{q['n']} answer not in choices"
            for k, v in q["choices"].items():
                assert isinstance(v, dict) and v.get("en", "").strip(), f"{year} Q{q['n']}({k}) empty en"
    assert len(d["listening"]["groups"]) == 23, f"{year} listening groups != 23"

print("test_extract.py PASS (3 tests x 2 skills)")
