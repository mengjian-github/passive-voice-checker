"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { analyzeText, cleanDraft, suggestedText, validEdit, type AnalysisResult, type Finding, type Sentence } from "@/lib/passive-engine";
import { formatMessage, formatNumber, type UiStrings } from "@/lib/ui-strings";
import { track } from "@/lib/shipsite-events";

export type PassiveCheckerStrings = UiStrings;

const SAMPLE =
  "The report was submitted by the whole team on Friday. Maya approved the budget after the meeting. " +
  "Mistakes were made during the first pass, and the numbers were checked twice. " +
  "The client was told about the delay, but no timeline was promised.";

type Props = { t: PassiveCheckerStrings };

/** One passive span rendered inside its sentence. */
function Marked({ sentence, onPick }: { sentence: Sentence; onPick: (i: number) => void }) {
  const parts: React.ReactNode[] = [];
  let cursor = 0;
  const ordered = [...sentence.findings].sort((a, b) => a.start - b.start);
  ordered.forEach((f, oi) => {
    if (f.start > cursor) parts.push(sentence.text.slice(cursor, f.start));
    parts.push(
      <mark
        key={oi}
        className={f.confidence === "possible" ? "pvc-mark pvc-mark-possible" : "pvc-mark"}
        data-finding={f.index}
        onClick={() => onPick(f.index)}
      >
        {sentence.text.slice(f.start, f.end)}
      </mark>
    );
    cursor = f.end;
  });
  if (cursor < sentence.text.length) parts.push(sentence.text.slice(cursor));
  return <span className="pvc-sentence">{parts}</span>;
}

export default function PassiveChecker({ t }: Props) {
  const [draft, setDraft] = useState("");
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [state, setState] = useState<"idle" | "working" | "success" | "error">("idle");
  const [error, setError] = useState("");
  const [rewrites, setRewrites] = useState<Record<number, string>>({});
  const [verbEdits, setVerbEdits] = useState<Set<number>>(new Set());
  const [accepted, setAccepted] = useState<Set<number>>(new Set());
  const [copied, setCopied] = useState(false);
  const [undoDraft, setUndoDraft] = useState<string | null>(null);
  const [sampleShown, setSampleShown] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  const ready = draft.trim().length > 0;
  const isSampleResult = Boolean(result) && draft === SAMPLE;

  const cleanText = useMemo(
    () => result ? cleanDraft(result, accepted, rewrites, verbEdits) : "",
    [result, accepted, rewrites, verbEdits]
  );

  const pick = useCallback((index: number) => {
    const el = document.getElementById(`pvc-flag-${index}`);
    if (el) {
      el.scrollIntoView({ block: "nearest", behavior: "smooth" });
      el.classList.add("pvc-flag-flash");
      window.setTimeout(() => el.classList.remove("pvc-flag-flash"), 900);
    }
  }, []);

  const runCheck = useCallback(
    (text: string) => {
      if (!text.trim()) {
        inputRef.current?.focus();
        setState("idle");
        return;
      }
      setState("working");
      setError("");
      track("task_start", { tool_id: "passive-voice-checker" });
      try {
        const r = analyzeText(text);
        setResult(r);
        setVerbEdits(new Set());
        setRewrites(Object.fromEntries(r.findings.map((f) => [f.index, suggestedText(text, f)])));
        setAccepted(new Set());
        setState("success");
        track("task_complete", { tool_id: "passive-voice-checker" });
        if (window.innerWidth < 768) window.setTimeout(() => resultRef.current?.scrollIntoView({ block: "start", behavior: "smooth" }), 30);
      } catch {
        setState("error");
        setError(t.errorGeneric);
        track("task_error", { tool_id: "passive-voice-checker", reason: "analysis_failed" });
      }
    },
    [t.errorGeneric]
  );

  const onCheck = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      setSampleShown(draft === SAMPLE);
      runCheck(draft);
    },
    [draft, runCheck]
  );

  const onTrySample = useCallback(() => {
    if (draft.trim() && draft !== SAMPLE) setUndoDraft(draft);
    setDraft(SAMPLE);
    setSampleShown(true);
    runCheck(SAMPLE);
  }, [draft, runCheck]);

  const onUndoSample = useCallback(() => {
    const prev = undoDraft ?? "";
    setUndoDraft(null);
    setSampleShown(false);
    setDraft(prev);
    setResult(null);
    setAccepted(new Set());
    setRewrites({});
    setState("idle");
    inputRef.current?.focus();
  }, [undoDraft]);

  const onChangeDraft = useCallback((v: string) => {
    setDraft(v);
    setResult(null);
    setAccepted(new Set());
    setRewrites({});
    setState("idle");
    setError("");
    setUndoDraft(null);
    setSampleShown(false);
  }, []);

  const accept = useCallback((f: Finding) => {
    setAccepted((prev) => new Set(prev).add(f.index));
  }, []);
  const unaccept = useCallback((f: Finding) => {
    setAccepted((prev) => {
      const next = new Set(prev);
      next.delete(f.index);
      return next;
    });
  }, []);

  const onCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(cleanText);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = cleanText;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }, [cleanText]);

  const onDownload = useCallback(() => {
    const blob = new Blob([cleanText], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "clean-draft.txt";
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, [cleanText]);

  const statusText =
    state === "error"
      ? error
      : result
        ? result.passiveCount === 0
          ? t.statusNoPassives
          : formatMessage(t.statusAnalysed, {
              sentences: formatNumber(result.sentenceCount, "en"),
              passive: formatNumber(result.passiveCount, "en"),
              percent: formatNumber(result.percent, "en"),
            })
        : state === "idle"
          ? t.draftHint
          : "";

  return (
    <div
      id="tool"
      className="pvc-tool"
      data-capability="passive-voice-checker"
      data-operation="tool-spec"
      data-state={state}
      data-shipsite-manual-tasks=""
      data-error={state === "error" ? "check_failed" : undefined}
    >
      <form onSubmit={onCheck}>
        <label className="pvc-field-label" htmlFor="pvc-draft">
          {t.draftLabel}
        </label>
        <textarea
          id="pvc-draft"
          ref={inputRef}
          className="pvc-input"
          data-tool-input="draft"
          rows={3}
          value={draft}
          onChange={(e) => onChangeDraft(e.target.value)}
          placeholder={t.draftPlaceholder}
          aria-describedby="pvc-hint"
        />
        <p id="pvc-hint" className="pvc-hint">
          {t.draftHint}
        </p>
        <div className="capability-actions pvc-actions">
          <button
            type="submit"
            className="ss-btn ss-primary primary"
            aria-disabled={!ready}
            aria-busy={state === "working"}
          >
            {ready ? t.checkReady : t.checkNotReady}
          </button>
          <button type="button" className="ss-btn ss-secondary" onClick={onTrySample}>
            {t.sampleLabel}
          </button>
          {undoDraft !== null ? (
            <button type="button" className="ss-btn ss-text pvc-undo" onClick={onUndoSample}>
              {t.undoSampleLabel}
            </button>
          ) : null}
        </div>
        <p className="pvc-status" role="status" aria-live="polite">
          {statusText}
        </p>
      </form>

      <div className="pvc-result" ref={resultRef}>
        {result ? (
          <div
            className="pvc-result-body"
            data-tool-output={result.findings.length > 0 ? "" : undefined}
            data-shipsite-sample={isSampleResult || sampleShown ? "" : undefined}
          >
            <div className="pvc-summary">
              <p className="pvc-percent">
                <span className="pvc-percent-number">{formatNumber(result.percent, "en")}</span>
                <span className="pvc-percent-unit">%</span>
                <span className="pvc-percent-label">{t.summaryLabel}</span>
              </p>
              <p className="pvc-summary-line">
                {formatMessage(t.summaryLine, {
                  passive: formatNumber(result.passiveCount, "en"),
                  sentences: formatNumber(result.sentenceCount, "en"),
                })}
              </p>
              {isSampleResult || sampleShown ? <p className="pvc-sample-tag">{t.sampleBadge}</p> : null}
            </div>

            <h3 className="pvc-sub">{t.markedHeading}</h3>
            <p className="pvc-legend">{t.markedLegend}</p>
            <div className="pvc-marked">
              {result.sentences.map((s) => (
                <p key={s.index}>
                  <Marked sentence={s} onPick={pick} />
                </p>
              ))}
            </div>

            <h3 className="pvc-sub">{t.flagsHeading}</h3>
            {result.findings.length === 0 ? (
              <p className="pvc-empty-note">{t.reasonNone}</p>
            ) : (
              <ol className="pvc-flags">
                {result.findings.map((f) => {
                  const verbOnly = f.multiple || verbEdits.has(f.index);
                  const value = rewrites[f.index] ?? "";
                  const readyToApply = validEdit(f, value, verbOnly);
                  return (
                    <li key={f.index} id={`pvc-flag-${f.index}`} className={accepted.has(f.index) ? "pvc-flag pvc-flag-used" : "pvc-flag"}>
                      <p className="pvc-flag-quote">
                        <span className="pvc-flag-span">{draft.slice(f.sentenceStart + f.start, f.sentenceStart + f.end)}</span>
                        <span className={`pvc-flag-conf pvc-flag-conf-${f.confidence}`}>
                          {f.confidence === "likely" ? t.confidenceLikely : t.confidencePossible}
                        </span>
                      </p>
                      <p className="pvc-flag-reason">{f.reason}</p>
                      {!f.multiple && (
                        <label>
                          <input
                            type="checkbox"
                            checked={verbOnly}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              const next = new Set(verbEdits);
                              if (checked) next.add(f.index);
                              else next.delete(f.index);
                              setVerbEdits(next);
                              unaccept(f);
                              setRewrites((prev) => ({ ...prev, [f.index]: checked ? f.span : suggestedText(draft, f) }));
                            }}
                          />{" "}{t.verbOnlyLabel}
                        </label>
                      )}
                      <p className="pvc-flag-reason" id={`pvc-help-${f.index}`}>
                        {f.multiple ? t.multipleHint : verbOnly ? t.verbEditHint : t.sentenceEditHint}
                        {value.trim() && !readyToApply && value !== f.span ? " " + t.needsEdit : ""}
                      </p>
                      <label className="pvc-rewrite-label" htmlFor={`pvc-rewrite-${f.index}`}>
                        {verbOnly ? t.verbEditLabel : t.rewriteLabel}
                      </label>
                      <div className="pvc-rewrite-row">
                        <input
                          id={`pvc-rewrite-${f.index}`}
                          className="pvc-input pvc-rewrite-input"
                          type="text"
                          value={value}
                          aria-describedby={`pvc-help-${f.index}`}
                          onChange={(e) => {
                            const text = e.target.value;
                            unaccept(f);
                            setRewrites((prev) => ({ ...prev, [f.index]: text }));
                          }}
                        />
                        {accepted.has(f.index) ? (
                          <button
                            type="button"
                            className="ss-btn ss-secondary"
                            aria-pressed="true"
                            onClick={() => unaccept(f)}
                          >
                            {t.acceptedLabel}
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="ss-btn ss-secondary"
                            aria-pressed="false"
                            disabled={!readyToApply}
                            onClick={() => accept(f)}
                          >
                            {t.acceptLabel}
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}

            <h3 className="pvc-sub">{t.cleanHeading}</h3>
            <p className="pvc-legend">{t.cleanHint}</p>
            <div data-tool-output={result.findings.length === 0 ? "" : undefined}>
              <textarea className="pvc-input pvc-clean" rows={2} readOnly value={cleanText} aria-label={t.cleanHeading} />
            </div>
            <div className="pvc-export">
              <button type="button" className="ss-btn ss-primary" onClick={onCopy}>
                {copied ? t.copiedLabel : t.copyLabel}
              </button>
              <button type="button" className="ss-btn ss-secondary" data-shipsite-export="txt" onClick={onDownload}>
                {t.downloadLabel}
              </button>
              <button type="button" className="ss-btn ss-text" onClick={() => onChangeDraft("")}>
                {t.resetLabel}
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
