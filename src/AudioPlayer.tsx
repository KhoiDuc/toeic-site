import { useEffect, useRef, useState } from "preact/hooks";
import {
  loadDirHandle,
  pickAudioDirectory,
  resolveAudioFile,
  supportsDirectoryPicker,
} from "./audio.ts";

interface Props {
  audioRelPath: string | null;
}

const SPEEDS = [0.75, 1, 1.25, 1.5];

export function AudioPlayer({ audioRelPath }: Props) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [objUrl, setObjUrl] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [status, setStatus] = useState<string>("");
  const [speed, setSpeed] = useState<number>(1);
  const canPickDir = supportsDirectoryPicker();

  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;
    setObjUrl(null);
    setFileName(null);
    setStatus("");

    if (!audioRelPath || !canPickDir) return;

    (async () => {
      const handle = await loadDirHandle();
      if (!handle || !active) return;
      const file = await resolveAudioFile(handle, audioRelPath);
      if (!active) return;
      if (file) {
        createdUrl = URL.createObjectURL(file);
        setObjUrl(createdUrl);
        setFileName(file.name);
      } else {
        setStatus("Không tìm thấy tệp audio trong thư mục đã chọn.");
      }
    })();

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [audioRelPath, canPickDir]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = speed;
    }
  }, [speed, objUrl]);

  if (!audioRelPath) {
    return (
      <div class="audio-box">
        <div class="muted">Chưa có audio cho test này.</div>
        <label class="btn btn-secondary file-label">
          Chọn tệp mp3 thủ công
          <input
            type="file"
            accept="audio/*"
            class="visually-hidden-input"
            onChange={(e) => {
              const file = (e.currentTarget as HTMLInputElement).files?.[0];
              if (!file) return;
              if (objUrl) URL.revokeObjectURL(objUrl);
              setObjUrl(URL.createObjectURL(file));
              setFileName(file.name);
              setStatus("");
            }}
          />
        </label>
        {objUrl && renderPlayer()}
      </div>
    );
  }

  function seek(delta: number) {
    const el = audioRef.current;
    if (!el) return;
    el.currentTime = Math.max(0, Math.min(el.duration || Infinity, el.currentTime + delta));
  }

  function renderPlayer() {
    return (
      <div class="audio-controls">
        {fileName && <div class="audio-file">{fileName}</div>}
        <audio ref={audioRef} controls src={objUrl ?? undefined} class="audio-el" aria-label="Âm thanh bài nghe" />
        <div class="audio-row">
          <button type="button" class="btn btn-small" onClick={() => seek(-10)}>
            -10s
          </button>
          <button type="button" class="btn btn-small" onClick={() => seek(10)}>
            +10s
          </button>
          <div class="speed-group" role="group" aria-label="Tốc độ phát">
            {SPEEDS.map((sp) => (
              <button
                key={sp}
                type="button"
                class={`btn btn-small ${speed === sp ? "btn-primary" : ""}`}
                aria-pressed={speed === sp}
                onClick={() => setSpeed(sp)}
              >
                {sp}x
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div class="audio-box">
      <div class="audio-header">
        <span>Audio cục bộ</span>
        <div class="audio-actions">
          {canPickDir && (
            <button
              type="button"
              class="btn btn-small"
              onClick={async () => {
                try {
                  const dir = await pickAudioDirectory();
                  if (!dir) return;
                  const file = await resolveAudioFile(dir, audioRelPath);
                  if (file) {
                    if (objUrl) URL.revokeObjectURL(objUrl);
                    setObjUrl(URL.createObjectURL(file));
                    setFileName(file.name);
                    setStatus("");
                  } else {
                    setStatus(`Không tìm thấy tệp: ${audioRelPath}`);
                  }
                } catch {
                  setStatus("Đã hủy chọn thư mục.");
                }
              }}
            >
              Chọn thư mục D:\Toeic
            </button>
          )}
          <label class="btn btn-small file-label">
            Chọn tệp mp3
            <input
              type="file"
              accept="audio/*"
              class="visually-hidden-input"
              onChange={(e) => {
                const file = (e.currentTarget as HTMLInputElement).files?.[0];
                if (!file) return;
                if (objUrl) URL.revokeObjectURL(objUrl);
                setObjUrl(URL.createObjectURL(file));
                setFileName(file.name);
                setStatus("");
              }}
            />
          </label>
        </div>
      </div>
      {status && <div class="muted small">{status}</div>}
      {!objUrl && !status && (
        <div class="muted small">
          Tệp dự kiến: <code>{audioRelPath}</code>
        </div>
      )}
      {objUrl && renderPlayer()}
    </div>
  );
}
