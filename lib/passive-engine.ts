// Deterministic, in-browser English passive-voice detection and active rewrites.
// No network calls, no storage: everything here runs on the visitor's own text.
// Tense and negation are preserved in rewrites; when the sentence carries a
// by-phrase naming the agent, the agent becomes the subject of the rewrite.

const SMALL_SUBJECT_WORDS = new Set(["the","a","an","this","that","these","those","it","he","she","they","we","you","i","his","her","its","their","our","your","my"]);

export type Confidence = "likely" | "possible";

export type Finding = {
  /** Character offsets of the passive verb span inside the sentence. */
  start: number;
  end: number;
  /** The marked span, e.g. "was approved". */
  span: string;
  /** Sequential index of this finding across the whole analysis. */
  index: number;
  /** Absolute offset of the finding's sentence in the analysed text. */
  sentenceStart: number;
  /** End of the untrimmed sentence, separate from the highlighted verb. */
  sentenceEnd: number;
  multiple: boolean;
  /** The auxiliary chain, e.g. "was" or "is being". */
  aux: string;
  /** The past participle, e.g. "approved". */
  participle: string;
  /** The agent from a by-phrase, when the sentence names one. */
  agent?: string;
  /** "likely" for a clear passive, "possible" when the participle may be adjectival. */
  confidence: Confidence;
  /** One plain-English sentence on the pattern matched. */
  reason: string;
  /** The suggested active sentence, or a fill-in template when no agent is named. */
  rewrite: string;
  /** True when the rewrite names its doer outright (accept as-is); false when it needs the doer filled in. */
  rewriteComplete: boolean;
};

export type Sentence = {
  index: number;
  text: string;
  /** Offset of the sentence's first character in the analysed text. */
  start: number;
  findings: Finding[];
};

export type AnalysisResult = {
  text: string;
  sentences: Sentence[];
  findings: Finding[];
  sentenceCount: number;
  passiveCount: number;
  /** Passive sentences as a share of all sentences, 0–100. */
  percent: number;
};

// Past participle → simple past (active) and base form, for rewrites that keep// tense and negation.
const PARTICIPLES: Record<string, { past: string; base: string }> = {
  approved: { past: "approved", base: "approve" },
  written: { past: "wrote", base: "write" },
  made: { past: "made", base: "make" },
  done: { past: "did", base: "do" },
  given: { past: "gave", base: "give" },
  taken: { past: "took", base: "take" },
  seen: { past: "saw", base: "see" },
  known: { past: "knew", base: "know" },
  shown: { past: "showed", base: "show" },
  sent: { past: "sent", base: "send" },
  built: { past: "built", base: "build" },
  held: { past: "held", base: "hold" },
  kept: { past: "kept", base: "keep" },
  told: { past: "told", base: "tell" },
  found: { past: "found", base: "find" },
  left: { past: "left", base: "leave" },
  felt: { past: "felt", base: "feel" },
  held_: { past: "held", base: "hold" },
  kept_: { past: "kept", base: "keep" },
  put: { past: "put", base: "put" },
  set: { past: "set", base: "set" },
  cut: { past: "cut", base: "cut" },
  run: { past: "ran", base: "run" },
  brought: { past: "brought", base: "bring" },
  bought: { past: "bought", base: "buy" },
  thought: { past: "thought", base: "think" },
  caught: { past: "caught", base: "catch" },
  taught: { past: "taught", base: "teach" },
  driven: { past: "drove", base: "drive" },
  eaten: { past: "ate", base: "eat" },
  forgotten: { past: "forgot", base: "forget" },
  hidden: { past: "hid", base: "hide" },
  broken: { past: "broke", base: "break" },
  spoken: { past: "spoke", base: "speak" },
  stolen: { past: "stole", base: "steal" },
  chosen: { past: "chose", base: "choose" },
  drawn: { past: "drew", base: "draw" },
  grown: { past: "grew", base: "grow" },
  thrown: { past: "threw", base: "throw" },
  worn: { past: "wore", base: "wear" },
  begun: { past: "began", base: "begin" },
  drunk: { past: "drank", base: "drink" },
  sung: { past: "sang", base: "sing" },
  swum: { past: "swam", base: "swim" },
  borne: { past: "bore", base: "bear" },
  met: { past: "met", base: "meet" },
  read: { past: "read", base: "read" },
  paid: { past: "paid", base: "pay" },
  said: { past: "said", base: "say" },
  led: { past: "led", base: "lead" },
  lost: { past: "lost", base: "lose" },
  sold: { past: "sold", base: "sell" },
  spent: { past: "spent", base: "spend" },
  won: { past: "won", base: "win" },
  dealt: { past: "dealt", base: "deal" },
  meant: { past: "meant", base: "mean" },
  understood: { past: "understood", base: "understand" },
  heard: { past: "heard", base: "hear" },
  built__: { past: "built", base: "build" },
  done_: { past: "did", base: "do" },
  drawn_: { past: "drew", base: "draw" },
  gone: { past: "went", base: "go" },
  come: { past: "came", base: "come" },
  become: { past: "became", base: "become" },
  reviewed: { past: "reviewed", base: "review" },
  signed: { past: "signed", base: "sign" },
  tested: { past: "tested", base: "test" },
  rejected: { past: "rejected", base: "reject" },
  published: { past: "published", base: "publish" },
  designed: { past: "designed", base: "design" },
  translated: { past: "translated", base: "translate" },
  deleted: { past: "deleted", base: "delete" },
  accepted: { past: "accepted", base: "accept" },
  requested: { past: "requested", base: "request" },
  described: { past: "described", base: "describe" },
  reported: { past: "reported", base: "report" },
  removed: { past: "removed", base: "remove" },
  ignored: { past: "ignored", base: "ignore" },
  opened: { past: "opened", base: "open" },
  closed: { past: "closed", base: "close" },
  saved: { past: "saved", base: "save" },
  shared: { past: "shared", base: "share" },
  submitted: { past: "submitted", base: "submit" },
  printed: { past: "printed", base: "print" },
  updated: { past: "updated", base: "update" },
  copied: { past: "copied", base: "copy" },
  studied: { past: "studied", base: "study" },
  carried: { past: "carried", base: "carry" },
  named: { past: "named", base: "name" },
  timed: { past: "timed", base: "time" },
  released: { past: "released", base: "release" },
  replaced: { past: "replaced", base: "replace" },
  repeated: { past: "repeated", base: "repeat" },
  repaired: { past: "repaired", base: "repair" },
  considered: { past: "considered", base: "consider" },
  completed: { past: "completed", base: "complete" },
  collected: { past: "collected", base: "collect" },
  confirmed: { past: "confirmed", base: "confirm" },
  covered: { past: "covered", base: "cover" },
  created: { past: "created", base: "create" },
  compared: { past: "compared", base: "compare" },
  connected: { past: "connected", base: "connect" },
  converted: { past: "converted", base: "convert" },
  corrected: { past: "corrected", base: "correct" },
  delivered: { past: "delivered", base: "deliver" },
  deployed: { past: "deployed", base: "deploy" },
  drafted: { past: "drafted", base: "draft" },
  edited: { past: "edited", base: "edit" },
  encouraged: { past: "encouraged", base: "encourage" },
  estimated: { past: "estimated", base: "estimate" },
  examined: { past: "examined", base: "examine" },
  expected: { past: "expected", base: "expect" },
  explained: { past: "explained", base: "explain" },
  explored: { past: "explored", base: "explore" },
  finalized: { past: "finalized", base: "finalize" },
  followed: { past: "followed", base: "follow" },
  formed: { past: "formed", base: "form" },
  granted: { past: "granted", base: "grant" },
  guided: { past: "guided", base: "guide" },
  handled: { past: "handled", base: "handle" },
  hired: { past: "hired", base: "hire" },
  improved: { past: "improved", base: "improve" },
  influenced: { past: "influenced", base: "influence" },
  inspected: { past: "inspected", base: "inspect" },
  installed: { past: "installed", base: "install" },
  interviewed: { past: "interviewed", base: "interview" },
  introduced: { past: "introduced", base: "introduce" },
  launched: { past: "launched", base: "launch" },
  locked: { past: "locked", base: "lock" },
  maintained: { past: "maintained", base: "maintain" },
  managed: { past: "managed", base: "manage" },
  measured: { past: "measured", base: "measure" },
  mentioned: { past: "mentioned", base: "mention" },
  migrated: { past: "migrated", base: "migrate" },
  missed: { past: "missed", base: "miss" },
  moderated: { past: "moderated", base: "moderate" },
  moved: { past: "moved", base: "move" },
  observed: { past: "observed", base: "observe" },
  ordered: { past: "ordered", base: "order" },
  organized: { past: "organized", base: "organize" },
  planned: { past: "planned", base: "plan" },
  prepared_: { past: "prepared", base: "prepare" },
  presented: { past: "presented", base: "present" },
  processed: { past: "processed", base: "process" },
  produced: { past: "produced", base: "produce" },
  promised: { past: "promised", base: "promise" },
  proposed: { past: "proposed", base: "propose" },
  protected: { past: "protected", base: "protect" },
  provided: { past: "provided", base: "provide" },
  published_: { past: "published", base: "publish" },
  quoted: { past: "quoted", base: "quote" },
  rated: { past: "rated", base: "rate" },
  received: { past: "received", base: "receive" },
  recognized: { past: "recognized", base: "recognize" },
  recommended: { past: "recommended", base: "recommend" },
  recorded: { past: "recorded", base: "record" },
  refused: { past: "refused", base: "refuse" },
  requested_: { past: "requested", base: "request" },
  resolved: { past: "resolved", base: "resolve" },
  restored: { past: "restored", base: "restore" },
  returned: { past: "returned", base: "return" },
  revealed: { past: "revealed", base: "reveal" },
  reviewed_: { past: "reviewed", base: "review" },
  saved_: { past: "saved", base: "save" },
  scheduled: { past: "scheduled", base: "schedule" },
  selected: { past: "selected", base: "select" },
  served: { past: "served", base: "serve" },
  skipped: { past: "skipped", base: "skip" },
  solved: { past: "solved", base: "solve" },
  started: { past: "started", base: "start" },
  stopped: { past: "stopped", base: "stop" },
  stored: { past: "stored", base: "store" },
  supported: { past: "supported", base: "support" },
  trained: { past: "trained", base: "train" },
  transferred: { past: "transferred", base: "transfer" },
  trusted: { past: "trusted", base: "trust" },
  typed: { past: "typed", base: "type" },
  valued: { past: "valued", base: "value" },
  verified: { past: "verified", base: "verify" },
  visited: { past: "visited", base: "visit" },
  voted: { past: "voted", base: "vote" },
  welcomed: { past: "welcomed", base: "welcome" },
};

// Past participles that usually work as adjectives, not passives: these are
// reported as "possible" and worded so the reader can judge.
const ADJECTIVAL = new Set([
  "tired", "excited", "interested", "pleased", "delighted", "surprised",
  "worried", "satisfied", "concerned", "located", "based", "used", "supposed",
  "allowed", "dedicated", "committed", "determined", "prepared", "qualified",
  "married", "involved", "related", "convinced", "experienced", "accustomed",
  "finished", "educated", "limited", "crowded", "puzzled", "reserved",
]);

const BE_FORMS = new Set([
  "am", "is", "are", "was", "were", "be", "been", "being", "'s", "'re", "'m",
  "isn't", "aren't", "wasn't", "weren't",
]);
const GET_FORMS = new Set(["get", "gets", "got", "getting"]);
const ADVERBS = new Set([
  "already", "also", "just", "now", "still", "only", "never", "recently",
  "finally", "formally", "officially", "apparently", "certainly", "carefully",
]);

type Token = { raw: string; norm: string; start: number; end: number };

function tokenize(text: string): Token[] {
  const tokens: Token[] = [];
  const re = /[\w'’-]+|\s+|[^\s\w'’-]+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (/^\s+$/.test(m[0])) continue;
    tokens.push({
      raw: m[0],
      norm: m[0].toLowerCase().replace(/[’]/g, "'"),
      start: m.index,
      end: m.index + m[0].length,
    });
  }
  return tokens;
}

function splitSentences(text: string): { text: string; start: number }[] {
  const out: { text: string; start: number }[] = [];
  const re = /[^.!?\n]+[.!?]+["'”’)\]]*|[^.!?\n]+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m[0].trim().length) out.push({ text: m[0], start: m.index });
  }
  return out;
}

function isParticiple(norm: string): boolean {
  if (BE_FORMS.has(norm) || GET_FORMS.has(norm)) return false;
  if (norm === "not") return false;
  if (PARTICIPLES[norm]) return true;
  if (ADJECTIVAL.has(norm)) return true;
  return norm.length > 3 && norm.endsWith("ed");
}

function participleBase(norm: string): string {
  const entry = PARTICIPLES[norm];
  if (entry) return entry.base;
  if (norm.endsWith("ied")) return norm.slice(0, -3) + "y";
  if (norm.endsWith("eed")) return norm.slice(0, -1);
  if (norm.endsWith("ed")) {
    const stem = norm.slice(0, -1);
    if (stem.length >= 3 && stem[stem.length - 1] === stem[stem.length - 2]) return stem.slice(0, -1);
    return stem;
  }
  return norm;
}

/** The simple past of the participle (irregular from the table, else itself). */
function simplePast(norm: string): string {
  const entry = PARTICIPLES[norm];
  if (entry) return entry.past;
  return norm;
}

function presentVerb(norm: string, plural: boolean): string {
  const base = participleBase(norm);
  if (plural || base === "be") return base;
  if (/(s|sh|ch|x|z|o)$/.test(base)) return base + "es";
  if (/[^aeiou]y$/.test(base)) return base.slice(0, -1) + "ies";
  return base + (base.endsWith("e") ? "s" : "s");
}

function analyzeSentence(sentence: string, index: number): Sentence {
  const tokens = tokenize(sentence);
  const findings: Finding[] = [];
  let i = 0;
  while (i < tokens.length) {
    const t = tokens[i];
    const isBe = BE_FORMS.has(t.norm);
    const isGet = GET_FORMS.has(t.norm);
    if (!isBe && !isGet) { i += 1; continue; }

    // Skip a small gap of adverbs or a negation before the participle.
    let j = i + 1;
    let negated = false;
    let gap = 0;
    let part: Token | undefined;
    while (j < tokens.length && gap < 3) {
      const n = tokens[j].norm;
      if (n === "not" || n === "n't") { negated = true; j += 1; gap += 1; continue; }
      if (ADVERBS.has(n)) { j += 1; gap += 1; continue; }
      if (isParticiple(n)) { part = tokens[j]; j += 1; break; }
      break;
    }
    if (part) {
      const end = part.end;
      const span = sentence.slice(t.start, end).trim();
      const subject = tokens.slice(0, i).map((tok) => tok.raw).join(" ").trim();
      const after = sentence.slice(end);
      const byMatch = /\bby\s+((?:the|a|an|[A-Z])[\w'’&.,-]*(?:\s+(?:the|a|an|[A-Z]|of|and)[\w'’&.,-]*)*?)(?=[.,;:!?]|\s+(?:and|but|before|after|when|while|which|that|so|to|because)\s|$)/.exec(after);
      let agent = byMatch ? byMatch[1].trim() : undefined;
      if (agent) {
        // Drop a trailing connective the greedy capture pulled in, and any sentence punctuation.
        agent = agent.replace(/\s+(?:and|but|of|the|a|an)$/i, "").trim().replace(/[.,;:!?]+$/, "").trim();
        if (!agent.length) agent = undefined;
      }
      const adjective = ADJECTIVAL.has(part.norm);
      const confidence: Confidence = isGet || adjective ? "possible" : "likely";
      const pastAux = /^(was|were|got)$/i.test(t.norm) || (i > 0 && /^(been)$/.test(tokens[i - 1].norm) || (i > 1 && /^(was|were|has|have|had|is|are)$/i.test(tokens[i - 2].norm ?? "") === false && false));
      const tense: "past" | "present" = /^(was|were|got|been)$/i.test(t.norm) || (i > 0 && /^(was|were|has|have|had)$/i.test(tokens[i - 1].norm)) ? "past" : "present";
      const plural = /(?:s|[^s])\s*$/.test(subject) && /\s/.test(subject) ? /,\s*|\band\b/.test(subject) || /\b[A-Za-z]+s\b(?!,?and\b)/.test(subject) : /s$/.test(subject) && !/ss$/.test(subject);
      const verb = agent
        ? negated
          ? `${tense === "past" ? "did not" : plural ? "do not" : "does not"} ${participleBase(part.norm)}`
          : tense === "past" ? simplePast(part.norm) : presentVerb(part.norm, plural)
        : "";
      let rewrite: string;
      let rewriteComplete: boolean;
      if (agent) {
        // The passive's grammatical subject becomes the active verb's object.
        const firstWord = (subject.split(/\s+/)[0] ?? "").replace(/[.,;:!?]+$/, "").toLowerCase();
        const objectText = SMALL_SUBJECT_WORDS.has(firstWord)
          ? subject.charAt(0).toLowerCase() + subject.slice(1)
          : subject;
        const tail = byMatch ? after.slice(byMatch.index + byMatch[0].length).replace(/^\s*/, "") : after;
        rewrite = `${agent.charAt(0).toUpperCase()}${agent.slice(1)} ${verb} ${objectText}${tail}`.replace(/\s+/g, " ").trim();
        rewriteComplete = true;
      } else {
        rewrite = negated
          ? `[Who] ${tense === "past" ? "did not" : "does not"} ${participleBase(part.norm)} …`
          : tense === "past" ? `[Who] ${simplePast(part.norm)} …` : `[Who] ${presentVerb(part.norm, false)} …`;
        rewriteComplete = false;
      }
      void pastAux;
      findings.push({
        index: findings.length,
        sentenceStart: 0,
        sentenceEnd: sentence.length,
        multiple: false,
        start: t.start,
        end,
        span,
        aux: t.raw,
        participle: part.raw,
        agent,
        confidence,
        reason: adjective
          ? `“${span}” matches the be + participle pattern; “${part.norm}” often works as an adjective, so judge it in context.`
          : isGet
            ? `“${span}” uses the get-passive (“get” + participle), a casual passive form.`
            : `“${span}” is the be-passive: ${t.raw} + past participle${agent ? `, with the doer named in “by ${agent}”` : ", with the doer left out"}.`,
        rewrite,
        rewriteComplete,
      });
      i = j;
      continue;
    }
    i += 1;
  }
  return { index, text: sentence, findings, start: 0 };
}

/** The full analysis the tool renders. */
export function analyzeText(text: string): AnalysisResult {
  const parts = splitSentences(text);
  const sentences = parts.map((p, index) => ({ ...analyzeSentence(p.text, index), start: p.start }));
  const findings: Finding[] = [];
  sentences.forEach((s) => {
    s.findings = s.findings.map((f) => {
      const flag = {
        ...f, index: findings.length, sentenceStart: s.start,
        sentenceEnd: s.start + s.text.length, multiple: s.findings.length > 1,
      };
      findings.push(flag);
      return flag;
    });
  });
  const passiveSentences = sentences.filter((s) => s.findings.length > 0).length;
  const sentenceCount = sentences.length;
  return {
    text,
    sentences,
    findings,
    sentenceCount,
    passiveCount: passiveSentences,
    percent: sentenceCount ? Math.round((passiveSentences / sentenceCount) * 100) : 0,
  };
}

/** Only offer the generated clause when it covers the complete sentence.
 * Keep every other detection visible for a manual edit. */
export function suggestedText(text: string, f: Finding): string {
  if (!f.rewriteComplete || !f.agent || f.multiple) return "";
  const line = text.slice(f.sentenceStart, f.sentenceEnd);
  const subject = line.slice(0, f.start).trim();
  if (!subject || /[^\p{L}\p{N} '\u2019\-]/u.test(subject)) return "";
  // Avoid turning a subject pronoun into an object with the wrong case.
  if (/^(?:I|he|she|we|they)$/i.test(subject)) return "";
  if (!/^(?:was|were)\s+(?:not\s+)?\S+$/i.test(f.span)) return "";
  if (line.slice(f.end).trim().replace(/[.!?]+$/, "") !== "by " + f.agent) return "";
  const words = subject.split(/\s+/);
  if (words.some((word) => /^(?:although|because|if|when|while|until|whenever|that)$/i.test(word))) return "";
  const object = SMALL_SUBJECT_WORDS.has(words[0].toLowerCase())
    ? subject[0].toLowerCase() + subject.slice(1) : subject;
  const stem = f.rewrite.replace(/[.!?]+$/, "");
  if (!stem.endsWith(" " + object.replace(/\s+/g, " "))) return "";
  return stem + (line.trimEnd().match(/[.!?]+$/)?.[0] ?? "");
}

export function validEdit(f: Finding, value: string, verbOnly: boolean): boolean {
  const edit = value.trim();
  if (!edit || /\[\s*who\s*\]|\u2026|\.{3}/i.test(edit)) return false;
  if (verbOnly) {
    const bare = (value: string) => value.trim().replace(/[.!?]+$/, "").toLowerCase();
    return edit !== f.span && (!f.rewriteComplete || bare(edit) !== bare(f.rewrite));
  }
  if (f.multiple) return false;
  // An edited passive verb belongs in the shorter range, never over the sentence.
  return !/^(?:was|were|is|are|be|been|being|got|get|gets)\b/i.test(edit);
}

/** All offsets refer to the original draft. Never apply a second replacement
 * inside a range that has already been rewritten. */
export function cleanDraft(
  result: AnalysisResult,
  accepted: ReadonlySet<number>,
  values: Record<number, string>,
  verbEdits: ReadonlySet<number>,
): string {
  const edits: { start: number; end: number; text: string }[] = [];
  for (const f of result.findings) {
    if (!accepted.has(f.index)) continue;
    const text = (values[f.index] ?? "").trim();
    const verbOnly = f.multiple || verbEdits.has(f.index);
    if (!validEdit(f, text, verbOnly)) continue;
    if (verbOnly) {
      edits.push({ start: f.sentenceStart + f.start, end: f.sentenceStart + f.end, text });
    } else {
      const raw = result.text.slice(f.sentenceStart, f.sentenceEnd);
      const start = f.sentenceStart + raw.length - raw.trimStart().length;
      const end = f.sentenceStart + raw.trimEnd().length;
      const stop = raw.trimEnd().match(/[.!?]+$/)?.[0] ?? "";
      edits.push({ start, end, text: /[.!?]$/.test(text) ? text : text + stop });
    }
  }
  const parts: string[] = [];
  let at = 0;
  for (const edit of edits.sort((a, b) => a.start - b.start)) {
    if (edit.start < at) continue;
    parts.push(result.text.slice(at, edit.start), edit.text);
    at = edit.end;
  }
  return parts.join("") + result.text.slice(at);
}
