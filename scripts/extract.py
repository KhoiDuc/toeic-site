"""Extract TOEIC tests from source PDFs into data/<year>/test<NN>.json.

Usage:
  python scripts/extract.py --src "D:\\Toeic" --only 2020:1 --only 2027:1 --only 2019:1
  python scripts/extract.py --src "D:\\Toeic"              # every test in data/manifest.json
Requires: pymupdf, pillow
"""
import argparse
import io
import json
import re
import sys
from collections import Counter
from pathlib import Path

import pymupdf
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
HEADER_RE = re.compile(r"^(Đậu TOEIC ·|dauenglish\.com$)")
NOISE_RE = re.compile(
    r"^(GO ON TO THE NEXT PAGE|STOP$|Mark your answer on your answer sheet\.|"
    r"Directions?:|PART \d\b|Part \d ·|LISTENING TEST|READING TEST)"
)
GROUP_RE = re.compile(r"^Questions? (\d+)(?:-(\d+))? refer", re.I)
LISTEN_GROUP_RE = re.compile(
    r"^Questions? (\d+)(?:-(\d+))? refer to the following (.+?)\.?$", re.I
)
CHOICE_RE = re.compile(r"^\(([A-D])\)\s*(.*)$")
CHOICE_LABEL_RE = re.compile(r"^\(([A-D])\)\s*")
CHOSEN_RE = re.compile(r"chọn \(([A-D])\)")
EN_TURN_RE = re.compile(r"^[MW]\d?:\s*")
VN_TURN_RE = re.compile(r"^(?:Nam|Nữ|[MW])\s?\d?:\s*")
VOCAB_START_RE = re.compile(r"^Từ vựng\b")
RANGES = {
    "reading": [(101, 130, 5), (131, 146, 6), (147, 200, 7)],
    "listening": [(1, 6, 1), (7, 31, 2), (32, 70, 3), (71, 100, 4)],
}
EXPECTED_PART_COUNTS = {
    "reading": {5: 30, 6: 16, 7: 54},
    "listening": {1: 6, 2: 25, 3: 39, 4: 30},
}
EXPECTED_LISTENING_GROUPS = 23
CHOICES_BY_PART = {2: 3}  # listening part 2 has A-C only; all others A-D


def part_of(kind, n):
    for a, b, p in RANGES[kind]:
        if a <= n <= b:
            return p
    return None


def norm(s):
    return " ".join(s.lower().split())


def join_parts(parts):
    return " ".join(p.strip() for p in parts if p and p.strip()).strip()


def dark_green(c):
    r, g, b = (c >> 16) & 255, (c >> 8) & 255, c & 255
    return r < 0x40 and g >= 0x40 and g > r + 0x20 and g > b + 0x10


def split_lang(spans):
    """Split non-white spans of one line into (en, vi, exp) by font size."""
    en, vi, exp = [], [], []
    for size, color, text in spans:
        if color == 0xFFFFFF:
            continue
        t = text.strip()
        if not t:
            continue
        if size >= 9.4:
            en.append(t)
        elif 8.95 <= size < 9.4:
            vi.append(t)
        elif 8.4 <= size < 8.95:
            exp.append(t)
    return join_parts(en), join_parts(vi), join_parts(exp)


def load_pdf(path):
    """Return (lines, images, doc). Each line has text, page, bbox, green, spans, hlines."""
    doc = pymupdf.open(path)
    lines, images = [], []
    for pno, page in enumerate(doc):
        greens, hlines = [], []
        for dr in page.get_drawings():
            f = dr.get("fill")
            r = dr["rect"]
            if f and all(abs(a - b) < 0.03 for a, b in zip(f, (0.86, 0.99, 0.91))):
                greens.append(r)
            if r.height < 3 and 20 <= r.width <= 120:
                hlines.append(r)
        page_lines = []
        for blk in page.get_text("dict")["blocks"]:
            if blk.get("type") != 0:
                continue
            for ln in blk["lines"]:
                raw_spans = [s for s in ln["spans"] if s["text"].strip()]
                if not raw_spans:
                    continue
                spans = [(s["size"], s["color"], s["text"]) for s in raw_spans]
                text = "".join(s["text"] for s in ln["spans"]).strip()
                x0, y0, x1, y1 = ln["bbox"]
                cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
                in_green = any(g.x0 <= cx <= g.x1 and g.y0 <= cy <= g.y1 for g in greens)
                label_green = (
                    raw_spans[0]["text"].strip().startswith("(")
                    and dark_green(raw_spans[0]["color"])
                )
                page_lines.append({
                    "text": text,
                    "page": pno,
                    "bbox": ln["bbox"],
                    "green": in_green or label_green,
                    "spans": spans,
                    "hlines": hlines,
                })
        k = 0  # strip running header: brand line, site line, page number
        while k < min(3, len(page_lines)) and (
            HEADER_RE.match(page_lines[k]["text"]) or re.fullmatch(r"\d{1,3}", page_lines[k]["text"])
        ):
            k += 1
        lines.extend(page_lines[k:])
        for info in page.get_image_info():
            x0, y0, x1, y1 = info["bbox"]
            if (x1 - x0) * (y1 - y0) > 2000:
                images.append({"page": pno, "bbox": info["bbox"]})
    return lines, images, doc


def lookahead_choice_a(lines, i, numre, span=40, next_expected=None):
    """True if an (A) choice follows before the next expected question number or group header."""
    for j in range(i + 1, min(len(lines), i + 1 + span)):
        t = lines[j]["text"]
        m = CHOICE_RE.match(t)
        if m and m.group(1) == "A":
            return True
        if GROUP_RE.match(t):
            return False
        if next_expected is not None:
            if t == str(next_expected):
                return False
        elif numre.match(t):
            return False
    return False


def parse_exam(lines, kind):
    first, last = (101, 200) if kind == "reading" else (1, 100)
    if kind == "reading":
        numre = re.compile(r"^(\d{3})$")
    else:
        numre = re.compile(r"^(\d{1,3})\.(?:\s+(.*))?$")
    qs, groups = [], []
    expected, cur, state, grp, letter = first, None, "idle", None, None
    for i, l in enumerate(lines):
        t = l["text"]
        if NOISE_RE.match(t):
            state, cur = "idle", None
            continue
        if kind == "reading":
            m = GROUP_RE.match(t)
            if m:
                a, b = int(m.group(1)), int(m.group(2) or m.group(1))
                grp = {"id": f"{a}" if a == b else f"{a}-{b}", "range": [a, b], "text": []}
                groups.append(grp)
                state, cur = "passage", None
                continue
        m = numre.match(t)
        if m and int(m.group(1)) == expected and expected <= last and (
            kind == "listening" or lookahead_choice_a(lines, i, numre, next_expected=expected + 1)
        ):
            expected += 1
            cur = {"n": expected - 1, "stem": [], "choices": {}}
            qs.append(cur)
            state = "stem"
            if kind == "listening" and m.group(2):  # number and stem on one line
                cur["stem"].append(m.group(2))
            continue
        if state == "passage" and cur is None:
            if grp is not None:
                grp["text"].append(t)
            continue
        if state == "idle" or cur is None:
            continue
        cm = CHOICE_RE.match(t)
        if cm:
            letter = cm.group(1)
            cur["choices"][letter] = cm.group(2)
            state = "choice"
        elif state == "stem":
            if kind == "reading" and cur["n"] <= 130:
                x0, y0, x1, y1 = l["bbox"]
                has_before = any(
                    0 <= (hr.y0 - y0) <= 16 and abs(hr.x1 - x0) <= 16
                    for hr in l.get("hlines", [])
                )
                has_after = any(
                    0 <= (hr.y0 - y0) <= 16 and abs(hr.x0 - x1) <= 16
                    for hr in l.get("hlines", [])
                )
                seg_txt = t
                if has_before and not (cur["stem"] and cur["stem"][-1].endswith("_______")):
                    seg_txt = "_______ " + seg_txt
                if has_after:
                    seg_txt = seg_txt + " _______"
                cur["stem"].append(seg_txt)
            else:
                cur["stem"].append(t)
        elif state == "choice":
            cur["choices"][letter] = (cur["choices"][letter] + " " + t).strip()
    return qs, groups


def _parse_block(n, seg):
    """Parse one answer-key detail block into structured EN/VI fields."""
    blk = {
        "n": n,
        "stem_en": [],
        "stem_vi": [],
        "choices": {},  # letter -> {"en": str, "vi": str}
        "correct": [],
        "chosen": None,
        "exp": [],
    }
    raw_texts = []
    cur_letter = None
    in_vocab = False
    after_choices = False

    for l in seg:
        t = l["text"]
        raw_texts.append(t)
        if VOCAB_START_RE.match(t):
            in_vocab = True
            cur_letter = None
            continue
        if in_vocab:
            continue
        # Stop explanation/choices if a new section or listening group header starts
        if NOISE_RE.match(t) or LISTEN_GROUP_RE.match(t):
            in_vocab = True
            cur_letter = None
            continue

        en, vi, exp = split_lang(l["spans"])
        if exp and cur_letter is not None:
            after_choices = True
            cur_letter = None
        if after_choices or (exp and not en and not vi):
            if exp:
                blk["exp"].append(exp)
            elif en or vi:
                # rare explanation continuation at slightly different size
                if re.match(r"^(Script|Paraphrase|Dịch nghĩa|Cụm đáng học):", t):
                    blk["exp"].append(t)
            continue

        cm = CHOICE_RE.match(t)
        if cm and cm.group(1) not in blk["choices"]:
            letter = cm.group(1)
            cur_letter = letter
            en_c = CHOICE_LABEL_RE.sub("", en).strip() if en else ""
            blk["choices"][letter] = {"en": [en_c] if en_c else [], "vi": [vi] if vi else []}
            if l["green"]:
                blk["correct"].append(letter)
            continue

        if cur_letter is None:
            if en:
                blk["stem_en"].append(en)
            if vi:
                blk["stem_vi"].append(vi)
        else:
            if en:
                blk["choices"][cur_letter]["en"].append(en)
            if vi:
                blk["choices"][cur_letter]["vi"].append(vi)

    # Finalize strings
    choices_out = {}
    for k, v in blk["choices"].items():
        choices_out[k] = {"en": join_parts(v["en"]), "vi": join_parts(v["vi"])}
    blk["choices"] = choices_out
    blk["stem_en"] = join_parts(blk["stem_en"]) or None
    blk["stem_vi"] = join_parts(blk["stem_vi"]) or None
    # Keep explanation lines joined cleanly
    blk["explanation"] = "\n".join(x for x in blk["exp"] if x).strip() or None
    m = CHOSEN_RE.search(" ".join(raw_texts))
    blk["chosen"] = m.group(1) if m else None
    return blk


def parse_answer_table(lines, first, last):
    """Page-1 'Bảng đáp án': number line followed by a bare letter line. Authoritative answers."""
    start = next((i for i, l in enumerate(lines) if l["text"].startswith("Bảng đáp án")), None)
    if start is None:
        return {}
    table, expected = {}, first
    for i in range(start + 1, len(lines) - 1):
        if expected > last:
            break
        if lines[i]["text"] == str(expected) and re.fullmatch(r"[A-D]", lines[i + 1]["text"]):
            table[expected] = lines[i + 1]["text"]
            expected += 1
    return table


def _is_badge(line, num_str):
    return line["text"] == num_str and line["spans"][0][0] >= 8.0


def parse_reading_answers(lines):
    """Reading detail blocks anchored by standalone number line + (A) lookahead."""
    numre = re.compile(r"^\d{3}$")
    blocks, expected, i = [], 101, 0
    while i < len(lines) and expected <= 200:
        if lines[i]["text"] == str(expected) and lookahead_choice_a(lines, i, numre, span=40):
            j = i + 1
            while j < len(lines) and not _is_badge(lines[j], str(expected + 1)):
                j += 1
            blocks.append(_parse_block(expected, lines[i + 1:j]))
            expected += 1
            i = j
        else:
            i += 1
    return blocks


def parse_listening_answers_and_groups(lines):
    """Listening detail blocks (1..100) and Part 3/4 transcript groups from key PDF."""
    # Skip page-1 answer table
    start = 0
    for idx, l in enumerate(lines):
        if "Part 1" in l["text"] and l["spans"][0][0] > 12:
            start = idx
            break

    blocks, groups = [], []
    warnings = []
    expected = 1
    i = start
    n_lines = len(lines)

    while i < n_lines:
        l = lines[i]
        # Check for Part 3/4 group header
        gm = LISTEN_GROUP_RE.match(l["text"])
        if gm and l["spans"][0][0] >= 9.4:
            a = int(gm.group(1))
            b = int(gm.group(2) or gm.group(1))
            kind_txt = gm.group(3).strip()
            gid = f"{a}" if a == b else f"{a}-{b}"
            j = i + 1
            en_turns, vn_turns = [], []
            cur_en, cur_vn = None, None
            while j < n_lines:
                lj = lines[j]
                if _is_badge(lj, str(expected)) or LISTEN_GROUP_RE.match(lj["text"]) or NOISE_RE.match(lj["text"]):
                    break
                en, vi, _ = split_lang(lj["spans"])
                if en:
                    if EN_TURN_RE.match(en):
                        if cur_en is not None:
                            en_turns.append(cur_en)
                        cur_en = en
                    elif cur_en is not None:
                        cur_en = (cur_en + " " + en).strip()
                    else:
                        cur_en = en
                if vi:
                    if VN_TURN_RE.match(vi):
                        if cur_vn is not None:
                            vn_turns.append(cur_vn)
                        cur_vn = vi
                    elif cur_vn is not None:
                        cur_vn = (cur_vn + " " + vi).strip()
                    else:
                        cur_vn = vi
                j += 1
            if cur_en is not None:
                en_turns.append(cur_en)
            if cur_vn is not None:
                vn_turns.append(cur_vn)

            transcript = []
            if len(en_turns) == len(vn_turns) and en_turns:
                for e_t, v_t in zip(en_turns, vn_turns):
                    transcript.append({"en": e_t, "vi": v_t})
            else:
                if en_turns or vn_turns:
                    warnings.append(
                        f"transcript turn mismatch group {gid} (en={len(en_turns)} vi={len(vn_turns)})"
                    )
                for e_t in en_turns:
                    transcript.append({"en": e_t})

            groups.append({
                "id": gid,
                "range": [a, b],
                "kind": kind_txt,
                "transcript": transcript,
            })
            i = j
            continue

        if expected <= 100 and _is_badge(l, str(expected)):
            j = i + 1
            while j < n_lines:
                lj = lines[j]
                if expected < 100 and _is_badge(lj, str(expected + 1)):
                    break
                if LISTEN_GROUP_RE.match(lj["text"]) and lj["spans"][0][0] >= 9.4:
                    break
                j += 1
            blocks.append(_parse_block(expected, lines[i + 1:j]))
            expected += 1
            i = j
            continue
        i += 1

    return blocks, groups, warnings


def export_images(doc, images, de_lines, year, test):
    """Part 1 photos: map each image to the nearest question number 1-6 on its page."""
    nums = []
    for l in de_lines:
        m = re.match(r"^(\d{1,3})\.(?:\s|$)", l["text"])
        if m and 1 <= int(m.group(1)) <= 6:
            nums.append((int(m.group(1)), l))
    out, used = {}, []
    for img in images:
        cands = [(n, l) for n, l in nums if l["page"] == img["page"]]
        if not cands:
            continue
        y = (img["bbox"][1] + img["bbox"][3]) / 2
        n, _ = min(cands, key=lambda c: abs((c[1]["bbox"][1] + c[1]["bbox"][3]) / 2 - y))
        if n in out:
            continue
        pix = doc[img["page"]].get_pixmap(clip=pymupdf.Rect(img["bbox"]), dpi=150)
        im = Image.open(io.BytesIO(pix.tobytes("png"))).convert("RGB")
        im.thumbnail((800, 800))
        rel = f"img/{year}/t{test:02d}/q{n}.webp"
        dst = ROOT / "public" / rel
        dst.parent.mkdir(parents=True, exist_ok=True)
        im.save(dst, "WEBP", quality=75)
        out[n] = "/" + rel
        used.append((n, im.size))
    return out, used


def make_text_obj(en, vi=None):
    if not en and not vi:
        return None
    obj = {"en": en or ""}
    if vi:
        obj["vi"] = vi
    return obj


def build_skill(kind, de_pdf, da_pdf, year, test):
    errs, warns = [], []
    de_lines, images, doc = load_pdf(de_pdf)
    qs, exam_groups = parse_exam(de_lines, kind)
    da_lines, _, _ = load_pdf(da_pdf)

    first, last = (101, 200) if kind == "reading" else (1, 100)
    table = parse_answer_table(da_lines, first, last)
    if len(table) != last - first + 1:
        errs.append(f"answer table has {len(table)} rows, want {last - first + 1}")

    if kind == "reading":
        blocks = parse_reading_answers(da_lines)
        groups_out = [
            {"id": g["id"], "range": g["range"], "passage": "\n".join(g["text"])}
            for g in exam_groups
        ]
    else:
        blocks, groups_out, g_warns = parse_listening_answers_and_groups(da_lines)
        warns.extend(g_warns)

    ans_by_n = {b["n"]: b for b in blocks}
    nums = [q["n"] for q in qs]
    if nums != list(range(first, last + 1)):
        errs.append(f"exam numbering: got {len(nums)} items, first={nums[:1]} last={nums[-1:]}")
    missing = [n for n in range(first, last + 1) if n not in ans_by_n]
    if missing:
        errs.append(f"key blocks missing for {len(missing)} questions, first={missing[:3]}")

    if kind == "listening" and len(groups_out) != EXPECTED_LISTENING_GROUPS:
        errs.append(f"listening group count {len(groups_out)} != {EXPECTED_LISTENING_GROUPS}")

    images_map, img_used = {}, []
    if kind == "listening":
        images_map, img_used = export_images(doc, images, de_lines, year, test)

    by_n = {q["n"]: q for q in qs}
    questions, mismatch = [], 0
    total_choices, vi_choices, exp_count = 0, 0, 0

    for n in range(first, last + 1):
        part = part_of(kind, n)
        q = by_n.get(n, {"stem": [], "choices": {}})
        a = ans_by_n.get(n, {
            "stem_en": None, "stem_vi": None, "choices": {}, "correct": [],
            "chosen": None, "explanation": None,
        })

        greens = a["correct"]
        letter = table.get(n)
        source = "table"
        if letter is None:
            errs.append(f"Q{n}: no table answer")
        if len(greens) > 1 or (greens and letter and greens[0] != letter):
            errs.append(f"Q{n}: table {letter} vs green {greens}")
        if a["chosen"] and letter and a["chosen"] != letter:
            warns.append(
                f"Q{n}: table {letter} vs text cue {a['chosen']} (table and green agree; cue is noisy)"
            )
        if letter and letter not in a["choices"]:
            errs.append(f"Q{n}: answer {letter} not among key choices {sorted(a['choices'])}")
            letter = None

        want = CHOICES_BY_PART.get(part, 4) if kind == "listening" else 4
        if kind == "reading":
            choices = {}
            for k, exam_txt in q["choices"].items():
                key_c = a["choices"].get(k, {})
                key_en = key_c.get("en", "")
                key_vi = key_c.get("vi", "")
                if key_en and not norm(key_en).startswith(norm(exam_txt)[:15]):
                    mismatch += 1
                c_obj = {"en": exam_txt}
                if key_vi:
                    c_obj["vi"] = key_vi
                choices[k] = c_obj
        else:
            choices = {}
            for k, kc in a["choices"].items():
                c_obj = {"en": kc["en"]}
                if kc.get("vi"):
                    c_obj["vi"] = kc["vi"]
                choices[k] = c_obj

        if len(choices) != want:
            errs.append(f"Q{n}: {len(choices)} choices, want {want}")
        for k, cv in choices.items():
            total_choices += 1
            if not cv["en"].strip():
                errs.append(f"Q{n} ({k}): empty EN choice")
            if cv.get("vi"):
                vi_choices += 1

        group = None
        for g in groups_out:
            if g["range"][0] <= n <= g["range"][1]:
                group = g["id"]
                break
        if kind == "listening" and part in (3, 4) and group is None:
            errs.append(f"Q{n}: listening part {part} missing group")

        exam_stem = " ".join(q["stem"]).strip() if q["stem"] else None
        stem_en = exam_stem or (a["stem_en"] if kind == "listening" else None)
        stem_obj = make_text_obj(stem_en, a["stem_vi"])

        item = {
            "n": n,
            "part": part,
            "group": group,
            "stem": stem_obj,
            "choices": choices,
            "answer": letter,
            "answerSource": source,
        }
        if a.get("explanation"):
            item["explanation"] = a["explanation"]
            exp_count += 1
        if n in images_map:
            item["image"] = images_map[n]
        questions.append(item)

    if mismatch > 3:
        errs.append(f"{mismatch} choice texts differ between exam and key")
    counts = Counter(q["part"] for q in questions)
    for p, want in EXPECTED_PART_COUNTS[kind].items():
        if counts[p] != want:
            errs.append(f"part {p}: {counts[p]} != {want}")

    vi_pct = round(100.0 * vi_choices / total_choices, 1) if total_choices else 0.0
    tx_mismatch = sum(1 for w in warns if "transcript turn mismatch" in w)

    return {
        "ok": not errs,
        "errors": errs,
        "warnings": warns,
        "stats": {
            "viPct": vi_pct,
            "expCount": exp_count,
            "groups": len(groups_out),
            "txMismatch": tx_mismatch,
        },
        "questions": questions,
        "groups": groups_out,
        "images": [{"n": n, "size": s} for n, s in img_used],
    }


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", required=True)
    ap.add_argument("--only", action="append", default=[], help="YEAR:TEST, repeatable")
    args = ap.parse_args()

    src = Path(args.src)
    man = json.loads((ROOT / "data" / "manifest.json").read_text(encoding="utf-8"))
    only = {tuple(int(x) for x in s.split(":")) for s in args.only}
    report = []
    for y in man["years"]:
        for t in y["tests"]:
            key = (y["year"], t["n"])
            if only and key not in only:
                continue
            out = {"year": y["year"], "test": t["n"]}
            for kind in ("listening", "reading"):
                s = t[kind]
                if not (s["deThi"] and s["dapAn"]):
                    out[kind] = {
                        "ok": False, "errors": ["missing deThi or dapAn"],
                        "warnings": [], "stats": {}, "questions": [], "groups": [],
                    }
                else:
                    out[kind] = build_skill(kind, src / s["deThi"], src / s["dapAn"], y["year"], t["n"])
                if kind == "listening":
                    out["audio"] = s.get("audio")
                r = out[kind]
                st = r.get("stats", {})
                report.append(
                    f"{y['year']} T{t['n']:02d} {kind:<9} {'PASS' if r['ok'] else 'FAIL'} "
                    f"q={len(r['questions'])} grp={st.get('groups', 0)} "
                    f"vi={st.get('viPct', 0)}% exp={st.get('expCount', 0)} "
                    f"txMis={st.get('txMismatch', 0)} imgs={len(r.get('images', []))}"
                )
                report += [f"    - {e}" for e in r["errors"]]
                report += [f"    ~ {w}" for w in r.get("warnings", [])]
            dst = ROOT / "data" / str(y["year"]) / f"test{t['n']:02d}.json"
            dst.parent.mkdir(parents=True, exist_ok=True)
            text = json.dumps(out, ensure_ascii=False, indent=1)
            if len(text.encode("utf-8")) > 400_000:
                text = json.dumps(out, ensure_ascii=False, separators=(",", ":"))
            dst.write_text(text, encoding="utf-8")
    rp = ROOT / "scripts" / "report.txt"
    rp.write_text("\n".join(report) + "\n", encoding="utf-8")
    print("\n".join(report))
    print(f"report: {rp}")
    if not only:
        from build_index import build_index
        build_index()


if __name__ == "__main__":
    main()
