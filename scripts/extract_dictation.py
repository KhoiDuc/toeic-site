"""Extract TOEIC dictation ('2. Nghe chep') from Dap an PDFs into data/dictation/<year>/test<NN>.json.

Usage:
  python scripts/extract_dictation.py --src "D:\\Toeic"
  python scripts/extract_dictation.py --src "D:\\Toeic" --only 2020:1
"""
import argparse
import json
import re
import sys
from pathlib import Path

import pymupdf

ROOT = Path(__file__).resolve().parent.parent
HEADER_RE = re.compile(r"^(Đậu TOEIC ·|dauenglish\.com$)")
PART_RE = re.compile(r"^Part\s+(\d)\b")
GROUP_RE = re.compile(r"^Câu\s+(\d+)(?:\s*[-–]\s*(\d+))?\b")
GREEN_COLOR = 0x14532D
LABEL_COLOR = 0x1D4ED8
IDX_COLOR = 0x94A3B8


def find_dapan_dir(year_dir: Path):
    sach = year_dir / "1. Sach PDF"
    if not sach.exists():
        return None
    for sub in sorted(sach.iterdir()):
        if sub.is_dir() and sub.name.startswith("3."):
            return sub
    return None


def parse_test_num(filename: str):
    m = re.search(r"Test\s*0?(\d+)", filename, re.I)
    return int(m.group(1)) if m else None


def clean_join_parts(parts):
    """Merge adjacent string parts and clean spacing before punctuation."""
    merged = []
    for p in parts:
        if isinstance(p, str):
            if not p:
                continue
            if merged and isinstance(merged[-1], str):
                merged[-1] += p
            else:
                merged.append(p)
        else:
            merged.append(p)
    # Trim extra spaces before punctuation inside strings
    out = []
    for idx, p in enumerate(merged):
        if isinstance(p, str):
            s = re.sub(r"\s+([.,!?;:])", r"\1", p)
            if idx == 0:
                s = s.lstrip()
            if idx == len(merged) - 1:
                s = s.rstrip()
            if s:
                out.append(s)
        else:
            out.append(p)
    return out


def extract_one(pdf_path: Path):
    doc = pymupdf.open(pdf_path)
    parts_data = []
    cur_part = None
    cur_group = None
    cur_item = None
    blanks_total = 0
    items_total = 0

    def flush_item():
        nonlocal cur_item, blanks_total, items_total
        if not cur_item or not cur_group:
            cur_item = None
            return
        cur_item["parts"] = clean_join_parts(cur_item["parts"])
        cur_item["vi"] = " ".join(cur_item["vi"]).strip()
        if not cur_item["vi"]:
            del cur_item["vi"]
        if not cur_item["label"]:
            del cur_item["label"]
        if cur_item["parts"]:
            blanks_total += sum(1 for p in cur_item["parts"] if isinstance(p, dict))
            items_total += 1
            cur_group["items"].append(cur_item)
        cur_item = None

    for pno, page in enumerate(doc):
        if pno == 0:
            continue
        page_lines = []
        for blk in page.get_text("dict")["blocks"]:
            if blk.get("type") != 0:
                continue
            for ln in blk["lines"]:
                sp = [s for s in ln["spans"] if s["text"].strip()]
                if not sp:
                    continue
                text = "".join(s["text"] for s in ln["spans"]).strip()
                page_lines.append((text, sp))
        k = 0
        while k < min(3, len(page_lines)) and (
            HEADER_RE.match(page_lines[k][0]) or re.fullmatch(r"\d{1,3}", page_lines[k][0])
        ):
            k += 1
        for text, spans in page_lines[k:]:
            s0 = spans[0]
            if s0["size"] >= 14:
                pm = PART_RE.match(text)
                if pm:
                    flush_item()
                    cur_part = {"part": int(pm.group(1)), "groups": []}
                    parts_data.append(cur_part)
                    cur_group = None
                continue
            if s0["size"] >= 10 and s0["size"] < 14:
                gm = GROUP_RE.match(text)
                if gm and cur_part is not None:
                    flush_item()
                    a, b = gm.group(1), gm.group(2)
                    gid = f"{a}-{b}" if b else f"{a}"
                    cur_group = {"id": gid, "items": []}
                    cur_part["groups"].append(cur_group)
                continue
            if cur_group is None:
                continue

            # Check if line starts a new sentence item (index badge color 0x94a3b8 size ~7.8)
            starts_new = (s0["color"] == IDX_COLOR and 7.2 <= s0["size"] <= 8.2 and re.fullmatch(r"\d+", s0["text"].strip()))
            if starts_new:
                flush_item()
                cur_item = {"i": int(s0["text"].strip()), "label": "", "parts": [], "vi": []}
                rem = spans[1:]
            else:
                rem = spans

            if cur_item is None:
                continue

            for sp in rem:
                sz, col, tx = sp["size"], sp["color"], sp["text"]
                if not tx.strip():
                    continue
                # Skip vocab / meta lines
                if sz < 8.55:
                    continue
                if 8.55 <= sz <= 8.8 and col == LABEL_COLOR:
                    cur_item["label"] = tx.strip()
                    continue
                if 8.95 <= sz < 9.4 and col == 0x1E3A8A:
                    cur_item["vi"].append(tx.strip())
                    continue
                if sz >= 9.4:
                    # Keep spacing consistent between spans
                    raw = tx
                    if col == GREEN_COLOR:
                        word = raw.strip()
                        if cur_item["parts"] and isinstance(cur_item["parts"][-1], dict):
                            cur_item["parts"].append(" ")
                        elif cur_item["parts"] and isinstance(cur_item["parts"][-1], str) and not cur_item["parts"][-1].endswith(" "):
                            cur_item["parts"].append(" ")
                        cur_item["parts"].append({"b": word})
                    else:
                        if cur_item["parts"] and isinstance(cur_item["parts"][-1], dict) and not raw.startswith(" ") and not re.match(r"^[.,!?;:]", raw.strip()):
                            raw = " " + raw
                        elif cur_item["parts"] and isinstance(cur_item["parts"][-1], str) and not cur_item["parts"][-1].endswith(" ") and not raw.startswith(" ") and not re.match(r"^[.,!?;:]", raw.strip()):
                            raw = " " + raw
                        cur_item["parts"].append(raw)

    flush_item()
    return {
        "ok": len(parts_data) == 4 and items_total >= 100 and blanks_total >= 100,
        "items": items_total,
        "blanks": blanks_total,
        "parts": parts_data,
    }


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", required=True)
    ap.add_argument("--only", action="append", default=[])
    args = ap.parse_args()

    base = Path(args.src) / "2. Nghe chep"
    only = {tuple(int(x) for x in s.split(":")) for s in args.only}
    out_root = ROOT / "data" / "dictation"
    out_root.mkdir(parents=True, exist_ok=True)

    index_years = []
    pass_cnt = fail_cnt = 0
    for yr_dir in sorted(p for p in base.iterdir() if p.is_dir() and p.name.isdigit()):
        year = int(yr_dir.name)
        da_dir = find_dapan_dir(yr_dir)
        if not da_dir:
            continue
        a100_dir = yr_dir / "3. Audio 100 câu riêng lẻ"
        tests_meta = []
        for pdf in sorted(da_dir.glob("*.pdf")):
            tn = parse_test_num(pdf.name)
            if tn is None:
                continue
            if only and (year, tn) not in only:
                continue
            res = extract_one(pdf)
            res["year"] = year
            res["test"] = tn
            has_audio = (a100_dir / f"t{tn}").exists() and any((a100_dir / f"t{tn}").glob("*.mp3"))
            res["audioDir"] = f"2. Nghe chep/{year}/3. Audio 100 câu riêng lẻ/t{tn}" if has_audio else None
            dst = out_root / str(year) / f"test{tn:02d}.json"
            dst.parent.mkdir(parents=True, exist_ok=True)
            dst.write_text(json.dumps(res, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
            status = "PASS" if res["ok"] else "FAIL"
            if res["ok"]:
                pass_cnt += 1
            else:
                fail_cnt += 1
            print(f"{year} T{tn:02d} {status} parts={len(res['parts'])} items={res['items']} blanks={res['blanks']} audio={bool(res['audioDir'])}")
            tests_meta.append({
                "n": tn,
                "ok": res["ok"],
                "items": res["items"],
                "blanks": res["blanks"],
                "audioDir": res["audioDir"],
            })
        if tests_meta:
            index_years.append({"year": year, "tests": sorted(tests_meta, key=lambda x: x["n"])})

    if not only:
        idx_path = out_root / "index.json"
        idx_path.write_text(json.dumps({"years": index_years}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        print(f"DICTATION SUMMARY: PASS={pass_cnt} FAIL={fail_cnt} index={idx_path}")


if __name__ == "__main__":
    main()
