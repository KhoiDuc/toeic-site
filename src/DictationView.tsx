import { useEffect, useRef, useState } from "preact/hooks";
import {
  loadDirHandle,
  pickAudioDirectory,
  resolveAudioFile,
  supportsDirectoryPicker,
} from "./audio.ts";
import {
  clearDictationProgress,
  loadAllDictationProgress,
  loadDictationProgress,
  saveDictationProgress,
} from "./storage.ts";
import type {
  DictationGroup,
  DictationIndexData,
  DictationItem,
  DictationPart,
  DictationTestData,
} from "./types.ts";

function assetUrl(rel: string): string {
  const base = import.meta.env.BASE_URL.replace(/\/$/, "");
  const clean = rel.replace(/^\/+/, "");
  return `${base}/${clean}`;
}

function normWord(s: string): string {
  return s
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[^a-z0-9'\-\s]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function fullSentence(item: DictationItem): string {
  return item.parts
    .map((p) => (typeof p === "string" ? p : p.b))
    .join("")
    .replace(/\s+([.,!?;:])/g, "$1")
    .trim();
}

function sentenceScore(typed: string, expected: string): { hit: number; total: number } {
  const eWords = normWord(expected).split(" ").filter(Boolean);
  const tSet = new Set(normWord(typed).split(" ").filter(Boolean));
  let hit = 0;
  for (const w of eWords) {
    if (tSet.has(w)) hit += 1;
  }
  return { hit, total: eWords.length };
}

export function DictationHome() {
  const [data, setData] = useState<DictationIndexData | null>(null);
  const [err, setErr] = useState("");
  const [year, setYear] = useState<number | null>(null);

  useEffect(() => {
    fetch(assetUrl("data/dictation/index.json"))
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json() as Promise<DictationIndexData>;
      })
      .then((d) => {
        setData(d);
        if (d.years.length > 0) setYear((p) => p ?? d.years[d.years.length - 1].year);
      })
      .catch((e) => setErr(`Không tải được danh sách nghe chép: ${String(e)}`));
  }, []);

  if (err) return <div class="panel error">{err}</div>;
  if (!data) return <div class="panel muted">Đang tải danh sách nghe chép...</div>;
  const yearObj = data.years.find((y) => y.year === year) ?? data.years[0];
  const allProgress = loadAllDictationProgress();

  return (
    <div class="stack">
      <section class="panel">
        <h1>Nghe chép chính tả (2019–2027)</h1>
        <div class="muted small">
          Hỗ trợ 2 chế độ: Bản thường (nghe điền từ) và Bản khó (nghe chép cả câu). Audio từng câu
          được nạp cục bộ từ thư mục <code>D:\Toeic</code>.
        </div>
        <div class="year-tabs" style={{ marginTop: "10px" }}>
          {data.years.map((y) => (
            <button
              key={y.year}
              type="button"
              class={`btn btn-small ${y.year === yearObj.year ? "btn-primary" : ""}`}
              aria-pressed={y.year === yearObj.year}
              onClick={() => setYear(y.year)}
            >
              {y.year}
            </button>
          ))}
        </div>
      </section>

      <section class="grid">
        {yearObj.tests.map((t) => {
          const prog = allProgress[`${yearObj.year}-${t.n}`];
          return (
          <article key={t.n} class="card">
            <div class="card-head">
              <h2>
                {yearObj.year} - Test {String(t.n).padStart(2, "0")}
              </h2>
              <span class="tag">{t.audioDir ? "Có audio rời" : "Chưa có mp3 rời"}</span>
            </div>
            <div class="muted small">
              {t.items} câu | {t.blanks} ô trống
              {prog && typeof prog.correctBlanks === "number" && (
                <span> | Đã đúng: {prog.correctBlanks}/{t.blanks}</span>
              )}
            </div>
            {t.ok ? (
              <a href={`#/dictation/${yearObj.year}/${t.n}`} class="btn">
                {prog ? "Tiếp tục nghe chép" : "Mở bài nghe chép"}
              </a>
            ) : (
              <span class="btn disabled">Chưa sẵn sàng</span>
            )}
          </article>
          );
        })}
      </section>
    </div>
  );
}

export function DictationTest({ year, test }: { year: number; test: number }) {
  const [data, setData] = useState<DictationTestData | null>(null);
  const [err, setErr] = useState("");
  const [mode, setMode] = useState<"fill" | "full">("fill");
  const [activePart, setActivePart] = useState<number>(1);
  const [dirHandle, setDirHandle] = useState<FileSystemDirectoryHandle | null>(null);
  const [revealAll, setRevealAll] = useState(false);
  const [inputs, setInputs] = useState<Record<string, string>>({});
  const [checkedGroups, setCheckedGroups] = useState<Record<string, boolean>>({});
  const [audioUrls, setAudioUrls] = useState<Record<string, string>>({});
  const [audioErr, setAudioErr] = useState<string>("");
  const activeGroupRef = useRef<string | null>(null);
  const audioElsRef = useRef<Record<string, HTMLAudioElement | null>>({});
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canPickDir = supportsDirectoryPicker();

  useEffect(() => {
    setData(null);
    setErr("");
    const saved = loadDictationProgress(year, test);
    setInputs(saved?.inputs ?? {});
    setCheckedGroups(saved?.checkedGroups ?? {});
    setRevealAll(false);
    setAudioErr("");
    Object.values(audioUrls).forEach((u) => URL.revokeObjectURL(u));
    setAudioUrls({});

    const nn = String(test).padStart(2, "0");
    fetch(assetUrl(`data/dictation/${year}/test${nn}.json`))
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json() as Promise<DictationTestData>;
      })
      .then((d) => setData(d))
      .catch((e) => setErr(`Không tải được dữ liệu nghe chép: ${String(e)}`));
  }, [year, test]);

  useEffect(() => {
    if (!data) return;
    if (Object.keys(inputs).length === 0 && Object.keys(checkedGroups).length === 0) return;
    let correctBlanks = 0;
    for (const p of data.parts) {
      for (const g of p.groups) {
        if (!checkedGroups[g.id]) continue;
        for (const it of g.items) {
          it.parts.forEach((seg, pIdx) => {
            if (typeof seg === "string") return;
            const val = inputs[`${g.id}:${it.i}:${pIdx}`] ?? "";
            if (normWord(val) === normWord(seg.b)) correctBlanks += 1;
          });
        }
      }
    }
    const timer = window.setTimeout(() => {
      saveDictationProgress(year, test, {
        inputs,
        checkedGroups,
        updatedAt: new Date().toISOString(),
        correctBlanks,
        totalBlanks: data.blanks,
      });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [inputs, checkedGroups, data, year, test]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.code === "Space") {
        e.preventDefault();
        const gid = activeGroupRef.current;
        const el = gid ? audioElsRef.current[gid] : Object.values(audioElsRef.current).find(Boolean);
        if (el) {
          if (el.paused) el.play().catch(() => {});
          else el.pause();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  function focusNextInput(current: HTMLInputElement) {
    const root = containerRef.current;
    if (!root) return;
    const list = Array.from(root.querySelectorAll<HTMLInputElement>("input.dict-input, input.dict-full-input"));
    const idx = list.indexOf(current);
    if (idx >= 0 && idx + 1 < list.length) {
      list[idx + 1].focus();
    }
  }

  useEffect(() => {
    if (!canPickDir) return;
    loadDirHandle().then((h) => {
      if (h) setDirHandle(h);
    });
  }, [canPickDir]);

  useEffect(() => {
    return () => {
      Object.values(audioUrls).forEach((u) => URL.revokeObjectURL(u));
    };
  }, [audioUrls]);

  if (err) return <div class="panel error">{err}</div>;
  if (!data) return <div class="panel muted">Đang tải bài nghe chép...</div>;

  const partObj: DictationPart =
    data.parts.find((p) => p.part === activePart) ?? data.parts[0];

  async function loadGroupAudio(gid: string) {
    setAudioErr("");
    if (!data?.audioDir) {
      setAudioErr("Đề này chưa có thư mục mp3 rời. Dùng nút 'Chọn mp3' bên cạnh.");
      return;
    }
    let handle = dirHandle;
    if (!handle) {
      handle = await pickAudioDirectory();
      if (!handle) return;
      setDirHandle(handle);
    }
    const file = await resolveAudioFile(handle, `${data.audioDir}/${gid}.mp3`);
    if (!file) {
      setAudioErr(`Không tìm thấy tệp ${data.audioDir}/${gid}.mp3`);
      return;
    }
    setAudioUrls((prev) => {
      if (prev[gid]) URL.revokeObjectURL(prev[gid]);
      return { ...prev, [gid]: URL.createObjectURL(file) };
    });
  }

  return (
    <div class="stack" ref={containerRef}>
      <section class="panel test-header">
        <div>
          <h1>
            Nghe chép {year} - Test {String(test).padStart(2, "0")}
          </h1>
          <div class="muted small">
            {data.items} câu | {data.blanks} ô trống | Phím tắt: <code>Enter</code> sang ô kế,{" "}
            <code>Ctrl+Space</code> phát/dừng audio
          </div>
        </div>
        <div class="header-actions">
          <button
            type="button"
            class={`btn btn-small ${mode === "fill" ? "btn-primary" : ""}`}
            aria-pressed={mode === "fill"}
            onClick={() => setMode("fill")}
          >
            Bản thường (điền từ)
          </button>
          <button
            type="button"
            class={`btn btn-small ${mode === "full" ? "btn-primary" : ""}`}
            aria-pressed={mode === "full"}
            onClick={() => setMode("full")}
          >
            Bản khó (chép cả câu)
          </button>
        </div>
      </section>

      <section class="panel filter-bar">
        <div class="part-tabs">
          {data.parts.map((p) => (
            <button
              key={p.part}
              type="button"
              class={`btn btn-small ${p.part === partObj.part ? "btn-primary" : ""}`}
              aria-pressed={p.part === partObj.part}
              onClick={() => setActivePart(p.part)}
            >
              Part {p.part}
            </button>
          ))}
        </div>
        <div class="header-actions">
          {canPickDir && (
            <button
              type="button"
              class="btn btn-small"
              onClick={async () => {
                try {
                  const h = await pickAudioDirectory();
                  if (h) {
                    setDirHandle(h);
                    setAudioErr("");
                  }
                } catch {
                  // cancelled
                }
              }}
            >
              {dirHandle ? "Đổi thư mục D:\\Toeic" : "Chọn thư mục D:\\Toeic"}
            </button>
          )}
          <label class="checkbox-label">
            <input
              type="checkbox"
              checked={revealAll}
              onChange={(e) => setRevealAll((e.currentTarget as HTMLInputElement).checked)}
            />
            Hiện đáp án & bản dịch
          </label>
          <button
            type="button"
            class="btn btn-small"
            onClick={() => {
              if (!confirm("Xóa toàn bộ tiến độ nghe chép của đề này?")) return;
              clearDictationProgress(year, test);
              setInputs({});
              setCheckedGroups({});
            }}
          >
            Đặt lại
          </button>
        </div>
      </section>

      {audioErr && <div class="panel error small">{audioErr}</div>}

      <div class="stack">
        {partObj.groups.map((grp: DictationGroup) => {
          const checked = Boolean(checkedGroups[grp.id]) || revealAll;
          const url = audioUrls[grp.id];
          return (
            <section key={grp.id} class="panel stack">
              <div class="test-header">
                <div class="q-num">Câu {grp.id}</div>
                <div class="header-actions">
                  {canPickDir && data.audioDir && (
                    <button
                      type="button"
                      class="btn btn-small"
                      onClick={() => loadGroupAudio(grp.id)}
                    >
                      {url ? "Nạp lại audio" : "Phát từ D:\\Toeic"}
                    </button>
                  )}
                  <label class="btn btn-small file-label">
                    Chọn mp3
                    <input
                      type="file"
                      accept="audio/*"
                      class="visually-hidden-input"
                      onChange={(e) => {
                        const f = (e.currentTarget as HTMLInputElement).files?.[0];
                        if (!f) return;
                        setAudioUrls((prev) => {
                          if (prev[grp.id]) URL.revokeObjectURL(prev[grp.id]);
                          return { ...prev, [grp.id]: URL.createObjectURL(f) };
                        });
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    class="btn btn-small btn-primary"
                    onClick={() =>
                      setCheckedGroups((p) => ({ ...p, [grp.id]: !p[grp.id] }))
                    }
                  >
                    {checkedGroups[grp.id] ? "Ẩn kiểm tra" : "Kiểm tra"}
                  </button>
                </div>
              </div>

              {url && (
                <audio
                  controls
                  src={url}
                  class="audio-el"
                  aria-label={`Âm thanh nhóm ${grp.id}`}
                  ref={(el) => {
                    audioElsRef.current[grp.id] = el;
                  }}
                  onPlay={() => {
                    activeGroupRef.current = grp.id;
                  }}
                />
              )}

              <div class="stack">
                {grp.items.map((item) => {
                  const fullKey = `${grp.id}:${item.i}:full`;
                  const fullAns = fullSentence(item);
                  const sc = mode === "full" && checked ? sentenceScore(inputs[fullKey] ?? "", fullAns) : null;
                  return (
                    <div key={item.i} class="dict-item">
                      <div class="dict-row">
                        <span class="dict-idx">{item.i}</span>
                        {item.label && <span class="dict-label">{item.label}</span>}
                        <div class="dict-body">
                          {mode === "fill" ? (
                            <div class="dict-line">
                              {item.parts.map((part, pIdx) => {
                                if (typeof part === "string") return <span key={pIdx} lang="en">{part}</span>;
                                const key = `${grp.id}:${item.i}:${pIdx}`;
                                const val = inputs[key] ?? "";
                                const ok = normWord(val) === normWord(part.b);
                                const cls = checked
                                  ? ok
                                    ? "dict-input is-correct"
                                    : "dict-input is-wrong"
                                  : "dict-input";
                                return (
                                  <span key={pIdx} class="dict-blank-wrap">
                                    <input
                                      type="text"
                                      class={cls}
                                      style={{ width: `${Math.max(6, part.b.length + 2)}ch` }}
                                      value={val}
                                      onInput={(e) => {
                                        const v = (e.currentTarget as HTMLInputElement).value;
                                        setInputs((prev) => ({ ...prev, [key]: v }));
                                      }}
                                      onFocus={() => {
                                        activeGroupRef.current = grp.id;
                                      }}
                                      onKeyDown={(e) => {
                                        if (e.key === "Enter") {
                                          e.preventDefault();
                                          focusNextInput(e.currentTarget);
                                        }
                                      }}
                                      aria-label={`Câu ${item.i}, ô trống ${pIdx + 1}`}
                                      aria-invalid={checked ? !ok : undefined}
                                    />
                                    {checked && ok && <span aria-hidden="true"> ✓</span>}
                                    {checked && !ok && <span class="sr-only">Sai, đáp án: {part.b}</span>}
                                    {checked && !ok && <span class="dict-ans">{part.b}</span>}
                                  </span>
                                );
                              })}
                            </div>
                          ) : (
                            <div class="stack" style={{ gap: "4px" }}>
                              <input
                                type="text"
                                class="dict-full-input"
                                aria-label={`Câu ${item.i}, gõ lại cả câu`}
                                placeholder="Gõ lại cả câu nghe được..."
                                value={inputs[fullKey] ?? ""}
                                onInput={(e) => {
                                  const v = (e.currentTarget as HTMLInputElement).value;
                                  setInputs((prev) => ({ ...prev, [fullKey]: v }));
                                }}
                                onFocus={() => {
                                  activeGroupRef.current = grp.id;
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    e.preventDefault();
                                    focusNextInput(e.currentTarget);
                                  }
                                }}
                              />
                              {checked && (
                                <div class="dict-full-ans" lang="en">
                                  {fullAns}
                                  {sc && (
                                    <span class="tag" style={{ marginLeft: "8px" }}>
                                      {sc.hit}/{sc.total} từ
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          )}
                          {checked && item.vi && <div class="vi small">{item.vi}</div>}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
