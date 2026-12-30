import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { AudioPlayer } from "./AudioPlayer.tsx";
import { DictationHome, DictationTest } from "./DictationView.tsx";
import { convertScore, formatDuration } from "./score.ts";
import {
  clearHistory,
  deleteAttempt,
  exportHistoryJson,
  importHistoryJson,
  loadHistory,
  saveAttempt,
} from "./storage.ts";
import type {
  AttemptRecord,
  Group,
  IndexData,
  Question,
  SkillData,
  SkillKind,
  TestData,
} from "./types.ts";

type Route =
  | { page: "home" }
  | { page: "history" }
  | { page: "wrong" }
  | { page: "dictation-home" }
  | { page: "dictation-test"; year: number; test: number }
  | { page: "test"; year: number; test: number; skill: SkillKind; reviewId?: string };

function parseHash(): Route {
  const h = location.hash.replace(/^#\/?/, "");
  if (h === "history") return { page: "history" };
  if (h === "wrong") return { page: "wrong" };
  if (h === "dictation") return { page: "dictation-home" };
  const dm = h.match(/^dictation\/(\d{4})\/(\d+)$/);
  if (dm) return { page: "dictation-test", year: Number(dm[1]), test: Number(dm[2]) };
  const m = h.match(/^test\/(\d{4})\/(\d+)(?:\/(listening|reading))?(?:\/review\/([^/]+))?$/);
  if (m) {
    return {
      page: "test",
      year: Number(m[1]),
      test: Number(m[2]),
      skill: (m[3] as SkillKind) || "reading",
      reviewId: m[4],
    };
  }
  return { page: "home" };
}

function assetUrl(rel: string): string {
  const base = import.meta.env.BASE_URL.replace(/\/$/, "");
  const clean = rel.replace(/^\/+/, "");
  return `${base}/${clean}`;
}

export function App() {
  const [route, setRoute] = useState<Route>(() => parseHash());
  const [indexData, setIndexData] = useState<IndexData | null>(null);
  const [indexError, setIndexError] = useState<string>("");
  const [selectedYear, setSelectedYear] = useState<number | null>(null);
  const [history, setHistory] = useState<AttemptRecord[]>(() => loadHistory());

  useEffect(() => {
    const onHash = () => setRoute(parseHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    fetch(assetUrl("data/index.json"))
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json() as Promise<IndexData>;
      })
      .then((d) => {
        setIndexData(d);
        if (d.years.length > 0) {
          setSelectedYear((prev) => prev ?? d.years[d.years.length - 1].year);
        }
      })
      .catch((e) => setIndexError(`Không tải được danh sách đề: ${String(e)}`));
  }, []);

  const firstRoute = useRef(true);
  useEffect(() => {
    const label =
      route.page === "home" ? "Đề thi"
      : route.page === "dictation-home" ? "Nghe chép"
      : route.page === "dictation-test" ? `Nghe chép ${route.year} Test ${route.test}`
      : route.page === "wrong" ? "Câu sai"
      : route.page === "history" ? "Lịch sử"
      : `TOEIC ${route.year} Test ${String(route.test).padStart(2, "0")} ${route.skill === "listening" ? "Listening" : "Reading"}`;
    document.title = `${label} - Luyện thi TOEIC`;
    if (firstRoute.current) {
      firstRoute.current = false;
      return;
    }
    const h = document.querySelector<HTMLElement>("#main h1");
    if (h) {
      h.tabIndex = -1;
      h.focus();
    } else {
      document.getElementById("main")?.focus();
    }
  }, [route]);

  function navigate(hash: string) {
    location.hash = hash;
  }

  return (
    <div class="shell">
      <a
        href="#main"
        class="skip-link"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById("main")?.focus();
        }}
      >
        Bỏ qua đến nội dung chính
      </a>
      <header class="topbar">
        <a href="#/" class="brand">
          Luyện thi TOEIC
        </a>
        <nav class="nav" aria-label="Điều hướng chính">
          <a href="#/" class={route.page === "home" ? "active" : ""} aria-current={route.page === "home" ? "page" : undefined}>
            Đề thi
          </a>
          <a
            href="#/dictation"
            class={route.page === "dictation-home" || route.page === "dictation-test" ? "active" : ""} aria-current={route.page === "dictation-home" || route.page === "dictation-test" ? "page" : undefined}
          >
            Nghe chép
          </a>
          <a href="#/wrong" class={route.page === "wrong" ? "active" : ""} aria-current={route.page === "wrong" ? "page" : undefined}>
            Câu sai
          </a>
          <a href="#/history" class={route.page === "history" ? "active" : ""} aria-current={route.page === "history" ? "page" : undefined}>
            Lịch sử ({history.length})
          </a>
        </nav>
      </header>

      <main class="main" id="main" tabIndex={-1}>
        {route.page === "home" && (
          <HomeView
            data={indexData}
            error={indexError}
            selectedYear={selectedYear}
            onSelectYear={setSelectedYear}
            history={history}
          />
        )}
        {route.page === "dictation-home" && <DictationHome />}
        {route.page === "dictation-test" && (
          <DictationTest year={route.year} test={route.test} />
        )}
        {route.page === "wrong" && <WrongReviewView history={history} />}
        {route.page === "history" && (
          <HistoryView
            history={history}
            onChange={setHistory}
            onOpenReview={(rec) =>
              navigate(`#/test/${rec.year}/${rec.test}/${rec.skill}/review/${rec.id}`)
            }
          />
        )}
        {route.page === "test" && (
          <TestView
            year={route.year}
            test={route.test}
            skill={route.skill}
            reviewId={route.reviewId}
            history={history}
            onSaved={(list) => setHistory(list)}
            onSwitchSkill={(sk) => navigate(`#/test/${route.year}/${route.test}/${sk}`)}
          />
        )}
      </main>

      <footer class="footer">
        Nguồn tài liệu tham khảo: Đậu TOEIC (dauenglish.com). TOEIC là nhãn hiệu đã đăng ký của ETS.
      </footer>
    </div>
  );
}

function HomeView({
  data,
  error,
  selectedYear,
  onSelectYear,
  history,
}: {
  data: IndexData | null;
  error: string;
  selectedYear: number | null;
  onSelectYear: (y: number) => void;
  history: AttemptRecord[];
}) {
  if (error) return <div class="panel error" role="alert">{error}</div>;
  if (!data) return <div class="panel muted">Đang tải danh sách đề...</div>;

  const yearObj = data.years.find((y) => y.year === selectedYear) ?? data.years[0];

  function bestFor(year: number, test: number, skill: SkillKind): AttemptRecord | null {
    const items = history.filter((h) => h.year === year && h.test === test && h.skill === skill);
    if (items.length === 0) return null;
    return items.reduce((a, b) => (b.correct > a.correct ? b : a));
  }

  return (
    <div class="stack">
      <section class="panel">
        <div class="year-tabs" role="group" aria-label="Chọn năm">
          {data.years.map((y) => (
            <button
              key={y.year}
              type="button"
              aria-pressed={y.year === yearObj.year}
              class={`btn btn-small ${y.year === yearObj.year ? "btn-primary" : ""}`}
              onClick={() => onSelectYear(y.year)}
            >
              {y.year}
            </button>
          ))}
        </div>
      </section>

      <section class="grid">
        {yearObj.tests.map((t) => {
          const lBest = bestFor(yearObj.year, t.n, "listening");
          const rBest = bestFor(yearObj.year, t.n, "reading");
          const testLabel = `Test ${String(t.n).padStart(2, "0")}`;
          return (
            <article key={t.n} class="card">
              <div class="card-head">
                <h2>
                  {yearObj.year} - {testLabel}
                </h2>
                {t.listening.audio ? (
                  <span class="tag">Có audio</span>
                ) : (
                  <span class="tag muted">Chưa có audio</span>
                )}
              </div>
              <div class="card-actions">
                {t.listening.ok ? (
                  <a href={`#/test/${yearObj.year}/${t.n}/listening`} class="btn">
                    Listening{lBest ? ` (${lBest.correct}/${lBest.total})` : ""}
                  </a>
                ) : (
                  <span class="btn disabled">Listening (chưa sẵn sàng)</span>
                )}
                {t.reading.ok ? (
                  <a href={`#/test/${yearObj.year}/${t.n}/reading`} class="btn">
                    Reading{rBest ? ` (${rBest.correct}/${rBest.total})` : ""}
                  </a>
                ) : (
                  <span class="btn disabled">Reading (chưa sẵn sàng)</span>
                )}
              </div>
            </article>
          );
        })}
      </section>
    </div>
  );
}

function TestView({
  year,
  test,
  skill,
  reviewId,
  history,
  onSaved,
  onSwitchSkill,
}: {
  year: number;
  test: number;
  skill: SkillKind;
  reviewId?: string;
  history: AttemptRecord[];
  onSaved: (list: AttemptRecord[]) => void;
  onSwitchSkill: (sk: SkillKind) => void;
}) {
  const [data, setData] = useState<TestData | null>(null);
  const [error, setError] = useState<string>("");
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [submitted, setSubmitted] = useState<AttemptRecord | null>(null);
  const [onlyWrong, setOnlyWrong] = useState<boolean>(false);
  const [partFilter, setPartFilter] = useState<number | "all">("all");
  const [elapsed, setElapsed] = useState<number>(0);
  const [timerMode, setTimerMode] = useState<"up" | "down">("up");
  const timeLimitSec = skill === "listening" ? 45 * 60 : 75 * 60;
  const remainingSec = Math.max(0, timeLimitSec - elapsed);

  useEffect(() => {
    setData(null);
    setError("");
    setAnswers({});
    setSubmitted(null);
    setOnlyWrong(false);
    setPartFilter("all");
    setElapsed(0);
    const nn = String(test).padStart(2, "0");
    fetch(assetUrl(`data/${year}/test${nn}.json`))
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json() as Promise<TestData>;
      })
      .then((d) => setData(d))
      .catch((e) => setError(`Không tải được dữ liệu đề: ${String(e)}`));
  }, [year, test]);

  useEffect(() => {
    if (!reviewId) return;
    const found = history.find((h) => h.id === reviewId);
    if (found && found.year === year && found.test === test && found.skill === skill) {
      setAnswers(found.answers);
      setSubmitted(found);
      setElapsed(found.elapsedSec);
    }
  }, [reviewId, history, year, test, skill]);

  useEffect(() => {
    if (!data || submitted) return;
    const timer = window.setInterval(() => setElapsed((x) => x + 1), 1000);
    return () => window.clearInterval(timer);
  }, [data, submitted]);

  useEffect(() => {
    if (!data || submitted || timerMode !== "down") return;
    if (elapsed >= timeLimitSec) {
      handleSubmit();
    }
  }, [elapsed, timerMode, timeLimitSec, data, submitted]);

  const [timerMsg, setTimerMsg] = useState<string>("");
  useEffect(() => {
    if (timerMode !== "down" || submitted || !data) return;
    if (remainingSec === 300) setTimerMsg("Còn 5 phút.");
    else if (remainingSec === 60) setTimerMsg("Còn 1 phút.");
  }, [remainingSec, timerMode, submitted, data]);

  const skillData: SkillData | null = data ? data[skill] : null;
  const groupsById = useMemo(() => {
    const map = new Map<string, Group>();
    for (const g of skillData?.groups ?? []) map.set(g.id, g);
    return map;
  }, [skillData]);

  if (error) return <div class="panel error" role="alert">{error}</div>;
  if (!data || !skillData) return <div class="panel muted">Đang tải đề thi...</div>;
  if (!skillData.ok) {
    return (
      <div class="panel error">
        Phần {skill === "listening" ? "Listening" : "Reading"} của đề này chưa đạt kiểm tra dữ liệu nên tạm thời không mở.
      </div>
    );
  }

  const questions = skillData.questions;
  const parts = Array.from(new Set(questions.map((q) => q.part))).sort((a, b) => a - b);
  const answeredCount = questions.filter((q) => Boolean(answers[q.n])).length;

  function handleSubmit() {
    let correct = 0;
    for (const q of questions) {
      if (answers[q.n] === q.answer) correct += 1;
    }
    const rec: AttemptRecord = {
      id: `${year}-${test}-${skill}-${Date.now()}`,
      timestamp: new Date().toISOString(),
      year,
      test,
      skill,
      answers: { ...answers },
      correct,
      total: questions.length,
      scaledScore: convertScore(correct, skill),
      elapsedSec: elapsed,
    };
    const nextList = saveAttempt(rec);
    onSaved(nextList);
    setSubmitted(rec);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleRetry() {
    setAnswers({});
    setSubmitted(null);
    setOnlyWrong(false);
    setElapsed(0);
    if (reviewId) {
      location.hash = `#/test/${year}/${test}/${skill}`;
    }
  }

  const visibleQuestions = questions.filter((q) => {
    if (partFilter !== "all" && q.part !== partFilter) return false;
    if (submitted && onlyWrong && answers[q.n] === q.answer) return false;
    return true;
  });

  // Track rendered group headers so each passage/transcript shows once per contiguous block
  let lastGroupId: string | null = null;

  return (
    <div class="stack">
      <section class="panel test-header">
        <div>
          <h1>
            TOEIC {year} - Test {String(test).padStart(2, "0")} -{" "}
            {skill === "listening" ? "Listening" : "Reading"}
          </h1>
          <div class="muted small">
            Đã chọn {answeredCount}/{questions.length} câu |{" "}
            <span class={timerMode === "down" && remainingSec <= 300 && !submitted ? "timer-warn" : ""}>
              {timerMode === "down" && !submitted
                ? `Còn lại: ${formatDuration(remainingSec)}${remainingSec <= 300 ? " (sắp hết giờ)" : ""}`
                : `Thời gian: ${formatDuration(elapsed)}`}
            </span>
          </div>
        </div>
        <div class="header-actions">
          {!submitted && (
            <button
              type="button"
              class="btn btn-small"
              onClick={() => setTimerMode((m) => (m === "up" ? "down" : "up"))}
              title="Đổi giữa đếm lên và đếm ngược chuẩn thi thật (45p Listening / 75p Reading)"
            >
              {timerMode === "up" ? `Đếm ngược (${skill === "listening" ? "45p" : "75p"})` : "Đếm tự do"}
            </button>
          )}
          <button
            type="button"
            class={`btn btn-small ${skill === "listening" ? "btn-primary" : ""}`}
            aria-pressed={skill === "listening"}
            onClick={() => onSwitchSkill("listening")}
          >
            Listening
          </button>
          <button
            type="button"
            class={`btn btn-small ${skill === "reading" ? "btn-primary" : ""}`}
            aria-pressed={skill === "reading"}
            onClick={() => onSwitchSkill("reading")}
          >
            Reading
          </button>
        </div>
      </section>

      <div class="sr-only" role="status" aria-live="polite">{timerMsg}</div>

      {skill === "listening" && <AudioPlayer audioRelPath={data.audio} />}

      {submitted && (
        <section class="panel result-box" role="status">
          <div>
            <strong>
              Kết quả: {submitted.correct}/{submitted.total} câu đúng
            </strong>
            <div class="muted small">
              Điểm quy đổi tham khảo: <strong>{submitted.scaledScore}/495</strong> | Thời gian:{" "}
              {formatDuration(submitted.elapsedSec)}
            </div>
          </div>
          <div class="result-actions">
            <label class="checkbox-label">
              <input
                type="checkbox"
                checked={onlyWrong}
                onChange={(e) => setOnlyWrong((e.currentTarget as HTMLInputElement).checked)}
              />
              Chỉ hiện câu sai / bỏ trống
            </label>
            <button type="button" class="btn btn-small" onClick={handleRetry}>
              Làm lại
            </button>
          </div>
        </section>
      )}

      <section class="panel filter-bar">
        <div class="part-tabs">
          <button
            type="button"
            class={`btn btn-small ${partFilter === "all" ? "btn-primary" : ""}`}
            aria-pressed={partFilter === "all"}
            onClick={() => setPartFilter("all")}
          >
            Tất cả
          </button>
          {parts.map((p) => (
            <button
              key={p}
              type="button"
              class={`btn btn-small ${partFilter === p ? "btn-primary" : ""}`}
              aria-pressed={partFilter === p}
              onClick={() => setPartFilter(p)}
            >
              Part {p}
            </button>
          ))}
        </div>
        {!submitted && (
          <button type="button" class="btn btn-primary" onClick={handleSubmit}>
            Nộp bài
          </button>
        )}
      </section>

      <div class="exam-layout">
        <div class="questions-col">
          {visibleQuestions.map((q) => {
            const grp = q.group ? groupsById.get(q.group) : undefined;
            const showGroup = grp && grp.id !== lastGroupId;
            if (grp) lastGroupId = grp.id;
            else lastGroupId = null;
            return (
              <div key={q.n} id={`q-${q.n}`} class="question-wrap">
                {showGroup && grp && <GroupBox group={grp} submitted={Boolean(submitted)} skill={skill} />}
                <QuestionCard
                  q={q}
                  selected={answers[q.n]}
                  submitted={Boolean(submitted)}
                  onSelect={(letter) => {
                    if (submitted) return;
                    setAnswers((prev) => ({ ...prev, [q.n]: letter }));
                  }}
                />
              </div>
            );
          })}
          {!submitted && (
            <div class="panel submit-footer">
              <button type="button" class="btn btn-primary" onClick={handleSubmit}>
                Nộp bài ({answeredCount}/{questions.length})
              </button>
            </div>
          )}
        </div>

        <aside class="panel navigator">
          <div class="nav-title">Bảng câu hỏi</div>
          <div class="nav-grid">
            {questions.map((q) => {
              const sel = answers[q.n];
              let cls = "nav-cell";
              if (submitted) {
                cls += sel === q.answer ? " is-correct" : " is-wrong";
              } else if (sel) {
                cls += " is-answered";
              }
              return (
                <button
                  key={q.n}
                  type="button"
                  class={cls}
                  onClick={() => {
                    if (partFilter !== "all" && partFilter !== q.part) setPartFilter("all");
                    if (onlyWrong && sel === q.answer) setOnlyWrong(false);
                    requestAnimationFrame(() => {
                      document.getElementById(`q-${q.n}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
                    });
                  }}
                >
                  {q.n}
                </button>
              );
            })}
          </div>
        </aside>
      </div>
    </div>
  );
}

function GroupBox({
  group,
  submitted,
  skill,
}: {
  group: Group;
  submitted: boolean;
  skill: SkillKind;
}) {
  if (skill === "reading") {
    return (
      <div class="panel group-box">
        <div class="group-title">
          Questions {group.range[0]}-{group.range[1]}
        </div>
        {group.passage && <pre class="passage">{group.passage}</pre>}
      </div>
    );
  }
  if (!submitted) {
    return (
      <div class="panel group-box">
        <div class="group-title">
          Questions {group.range[0]}-{group.range[1]}
          {group.kind ? ` (${group.kind})` : ""}
        </div>
        <div class="muted small">Transcript sẽ hiển thị sau khi nộp bài.</div>
      </div>
    );
  }
  return (
    <details class="panel group-box" open>
      <summary class="group-title">
        Transcript {group.range[0]}-{group.range[1]}
        {group.kind ? ` (${group.kind})` : ""}
      </summary>
      <div class="transcript">
        {(group.transcript ?? []).map((turn, idx) => (
          <div key={idx} class="turn">
            <div lang="en">{turn.en}</div>
            {turn.vi && <div class="vi">{turn.vi}</div>}
          </div>
        ))}
      </div>
    </details>
  );
}

function QuestionCard({
  q,
  selected,
  submitted,
  onSelect,
}: {
  q: Question;
  selected?: string;
  submitted: boolean;
  onSelect: (letter: string) => void;
}) {
  const letters = Object.keys(q.choices).sort();
  const isCorrect = submitted && selected === q.answer;
  const isWrong = submitted && selected !== q.answer;

  return (
    <article class={`panel q-card ${isCorrect ? "q-correct" : isWrong ? "q-wrong" : ""}`}>
      <div class="q-head">
        <span class="q-num" id={`q-label-${q.n}`}>Câu {q.n}</span>
        <span class="tag">Part {q.part}</span>
        {submitted && <span class="sr-only">{!selected ? "Chưa trả lời" : isCorrect ? "Đúng" : "Sai"}</span>}
      </div>

      {q.image && (
        <div class="q-image-wrap">
          <img src={assetUrl(q.image)} alt={`Hình câu ${q.n}, Part ${q.part}`} loading="lazy" class="q-image" />
        </div>
      )}

      {q.stem && (q.part >= 3 || submitted) && (
        <div class="q-stem">
          {q.stem.en && <div lang="en">{q.stem.en}</div>}
          {submitted && q.stem.vi && <div class="vi">{q.stem.vi}</div>}
        </div>
      )}

      <div class="choices" role="group" aria-labelledby={`q-label-${q.n}`}>
        {letters.map((letter) => {
          const ch = q.choices[letter];
          const chosen = selected === letter;
          const correctChoice = submitted && letter === q.answer;
          const wrongChoice = submitted && chosen && letter !== q.answer;
          let cls = "choice";
          if (chosen && !submitted) cls += " is-selected";
          if (correctChoice) cls += " is-correct";
          if (wrongChoice) cls += " is-wrong";
          const showText = q.part >= 5 || submitted;
          return (
            <button
              key={letter}
              type="button"
              class={cls}
              aria-pressed={chosen}
              onClick={() => onSelect(letter)}
              disabled={submitted}
            >
              <span class="choice-letter">{letter}</span>
              {submitted && correctChoice && <span class="sr-only">Đáp án đúng. </span>}
              {submitted && wrongChoice && <span class="sr-only">Bạn chọn sai. </span>}
              {submitted && (correctChoice || wrongChoice) && (
                <span aria-hidden="true">{correctChoice ? "✓" : "✗"}</span>
              )}
              <span class="choice-body">
                {showText ? (
                  <>
                    <span lang="en">{ch.en}</span>
                    {submitted && ch.vi && <span class="vi block">{ch.vi}</span>}
                  </>
                ) : (
                  <span class="muted">Phương án {letter}</span>
                )}
              </span>
            </button>
          );
        })}
      </div>

      {submitted && q.explanation && (
        <div class="explanation">
          <div class="exp-title">Giải thích</div>
          <pre class="exp-text">{q.explanation}</pre>
        </div>
      )}
    </article>
  );
}

function HistoryView({
  history,
  onChange,
  onOpenReview,
}: {
  history: AttemptRecord[];
  onChange: (list: AttemptRecord[]) => void;
  onOpenReview: (rec: AttemptRecord) => void;
}) {
  const [msg, setMsg] = useState<string>("");

  function handleExport() {
    const blob = new Blob([exportHistoryJson()], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "toeic-history.json";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div class="stack">
      <section class="panel history-toolbar">
        <h1>Lịch sử làm bài</h1>
        <div class="header-actions">
          <button type="button" class="btn btn-small" onClick={handleExport}>
            Xuất JSON
          </button>
          <label class="btn btn-small file-label">
            Nhập JSON
            <input
              type="file"
              accept="application/json"
              class="visually-hidden-input"
              onChange={async (e) => {
                const file = (e.currentTarget as HTMLInputElement).files?.[0];
                if (!file) return;
                const res = importHistoryJson(await file.text());
                if (res.ok) {
                  onChange(loadHistory());
                  setMsg(`Đã nhập thêm ${res.count} lượt làm bài.`);
                } else {
                  setMsg(res.error ?? "Lỗi nhập dữ liệu.");
                }
              }}
            />
          </label>
          {history.length > 0 && (
            <button
              type="button"
              class="btn btn-small"
              onClick={() => {
                if (!confirm("Xóa toàn bộ lịch sử làm bài?")) return;
                clearHistory();
                onChange([]);
              }}
            >
              Xóa tất cả
            </button>
          )}
        </div>
      </section>

      {msg && <div class="panel small" role="status">{msg}</div>}

      {history.length === 0 ? (
        <div class="panel muted">Chưa có lượt làm bài nào.</div>
      ) : (
        <section class="panel table-wrap">
          <table class="table">
            <thead>
              <tr>
                <th>Thời gian</th>
                <th>Đề</th>
                <th>Kỹ năng</th>
                <th>Đúng</th>
                <th>Điểm tham khảo</th>
                <th>Thời lượng</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {history.map((rec) => (
                <tr key={rec.id}>
                  <td>{new Date(rec.timestamp).toLocaleString("vi-VN")}</td>
                  <td>
                    {rec.year} - T{String(rec.test).padStart(2, "0")}
                  </td>
                  <td>{rec.skill === "listening" ? "Listening" : "Reading"}</td>
                  <td>
                    {rec.correct}/{rec.total}
                  </td>
                  <td>{rec.scaledScore}/495</td>
                  <td>{formatDuration(rec.elapsedSec)}</td>
                  <td class="row-actions">
                    <button type="button" class="btn btn-small" onClick={() => onOpenReview(rec)}>
                      Xem lại
                    </button>
                    <button
                      type="button"
                      class="btn btn-small"
                      onClick={() => onChange(deleteAttempt(rec.id))}
                    >
                      Xóa
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}

interface WrongItem {
  key: string;
  year: number;
  test: number;
  skill: SkillKind;
  question: Question;
  userAnswer: string | null;
  timestamp: string;
}

const MASTERED_KEY = "toeic:v1:mastered-wrong";

function loadMastered(): Set<string> {
  try {
    const raw = localStorage.getItem(MASTERED_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr) : new Set();
  } catch {
    return new Set();
  }
}

function saveMastered(s: Set<string>) {
  localStorage.setItem(MASTERED_KEY, JSON.stringify(Array.from(s)));
}

function WrongReviewView({ history }: { history: AttemptRecord[] }) {
  const [items, setItems] = useState<WrongItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [skillFilter, setSkillFilter] = useState<"all" | SkillKind>("all");
  const [mastered, setMastered] = useState<Set<string>>(() => loadMastered());

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      const uniqueTests = new Map<string, { year: number; test: number }>();
      for (const rec of history) {
        uniqueTests.set(`${rec.year}-${rec.test}`, { year: rec.year, test: rec.test });
      }
      const cache = new Map<string, TestData>();
      await Promise.all(
        Array.from(uniqueTests.entries()).map(async ([k, v]) => {
          const nn = String(v.test).padStart(2, "0");
          try {
            const r = await fetch(assetUrl(`data/${v.year}/test${nn}.json`));
            if (r.ok) cache.set(k, (await r.json()) as TestData);
          } catch {
            // ignore missing
          }
        })
      );
      if (!active) return;

      // Latest attempt per (year, test, skill, question) determines current wrong status
      const seen = new Set<string>();
      const collected: WrongItem[] = [];
      for (const rec of history) {
        const td = cache.get(`${rec.year}-${rec.test}`);
        if (!td) continue;
        const sd = td[rec.skill];
        if (!sd || !sd.ok) continue;
        for (const q of sd.questions) {
          const qk = `${rec.year}-${rec.test}-${rec.skill}-${q.n}`;
          if (seen.has(qk)) continue;
          seen.add(qk);
          const picked = rec.answers[q.n] ?? null;
          // Include answered-wrong items (skip completely unanswered to keep review focused)
          if (picked && picked !== q.answer) {
            collected.push({
              key: qk,
              year: rec.year,
              test: rec.test,
              skill: rec.skill,
              question: q,
              userAnswer: picked,
              timestamp: rec.timestamp,
            });
          }
        }
      }
      setItems(collected);
      setLoading(false);
    }
    load();
    return () => {
      active = false;
    };
  }, [history]);

  const visible = items.filter((it) => {
    if (mastered.has(it.key)) return false;
    if (skillFilter !== "all" && it.skill !== skillFilter) return false;
    return true;
  });

  function markMastered(key: string) {
    const next = new Set(mastered);
    next.add(key);
    setMastered(next);
    saveMastered(next);
  }

  return (
    <div class="stack">
      <section class="panel history-toolbar">
        <div>
          <h1>Ôn lại câu từng sai</h1>
          <div class="muted small">
            Tổng hợp câu đã chọn sai từ các lượt làm bài trong lịch sử ({visible.length} câu cần ôn).
          </div>
        </div>
        <div class="header-actions">
          <button
            type="button"
            class={`btn btn-small ${skillFilter === "all" ? "btn-primary" : ""}`}
            aria-pressed={skillFilter === "all"}
            onClick={() => setSkillFilter("all")}
          >
            Tất cả
          </button>
          <button
            type="button"
            class={`btn btn-small ${skillFilter === "listening" ? "btn-primary" : ""}`}
            aria-pressed={skillFilter === "listening"}
            onClick={() => setSkillFilter("listening")}
          >
            Listening
          </button>
          <button
            type="button"
            class={`btn btn-small ${skillFilter === "reading" ? "btn-primary" : ""}`}
            aria-pressed={skillFilter === "reading"}
            onClick={() => setSkillFilter("reading")}
          >
            Reading
          </button>
          {mastered.size > 0 && (
            <button
              type="button"
              class="btn btn-small"
              onClick={() => {
                const empty = new Set<string>();
                setMastered(empty);
                saveMastered(empty);
              }}
            >
              Hiện lại đã thuộc ({mastered.size})
            </button>
          )}
        </div>
      </section>

      {loading ? (
        <div class="panel muted">Đang tổng hợp câu sai...</div>
      ) : visible.length === 0 ? (
        <div class="panel muted">
          Không còn câu sai nào cần ôn. Làm thêm đề hoặc bấm "Hiện lại đã thuộc" để xem lại.
        </div>
      ) : (
        <div class="stack">
          {visible.slice(0, 100).map((it) => {
            const q = it.question;
            const letters = Object.keys(q.choices).sort();
            return (
              <article key={it.key} class="panel q-card q-wrong">
                <div class="q-head">
                  <span class="q-num">
                    {it.year} - T{String(it.test).padStart(2, "0")} -{" "}
                    {it.skill === "listening" ? "Listening" : "Reading"} - Câu {q.n} (Part {q.part})
                  </span>
                  <button
                    type="button"
                    class="btn btn-small"
                    onClick={() => markMastered(it.key)}
                  >
                    Đã nắm vững
                  </button>
                </div>
                {q.image && (
                  <div class="q-image-wrap">
                    <img src={assetUrl(q.image)} alt={`Hình câu ${q.n}, Part ${q.part}`} loading="lazy" class="q-image" />
                  </div>
                )}
                {q.stem && (
                  <div class="q-stem">
                    {q.stem.en && <div lang="en">{q.stem.en}</div>}
                    {q.stem.vi && <div class="vi">{q.stem.vi}</div>}
                  </div>
                )}
                <div class="choices">
                  {letters.map((letter) => {
                    const ch = q.choices[letter];
                    const isAns = letter === q.answer;
                    const isPick = letter === it.userAnswer;
                    const cls = `choice ${isAns ? "is-correct" : isPick ? "is-wrong" : ""}`;
                    return (
                      <div key={letter} class={cls}>
                        <span class="choice-letter">{letter}</span>
                        <span class="choice-body">
                          <span lang="en">{ch.en}</span>
                          {ch.vi && <span class="vi block">{ch.vi}</span>}
                        </span>
                      </div>
                    );
                  })}
                </div>
                {q.explanation && (
                  <div class="explanation">
                    <div class="exp-title">Giải thích</div>
                    <pre class="exp-text">{q.explanation}</pre>
                  </div>
                )}
              </article>
            );
          })}
          {visible.length > 100 && (
            <div class="panel muted small">
              Đang hiển thị 100/{visible.length} câu gần nhất.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
