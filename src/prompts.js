// PLACEHOLDER teaching instructions.
// The real instructions that make Proof Coach teach the way it does are kept private.
// These minimal versions return the JSON shapes the app expects, so a copy of this
// project runs end to end. Replace them with your own to make it teach well.
//
// The app sends {kind, args, S}. S is a trimmed copy of the current problem:
//   { problem, analysis: { story, plain, steps: [{title, math, plain}], concepts: [{id, name, statement}] } }

const JSON_ONLY = "Reply with ONLY the JSON object, no code fences. Write math in LaTeX inside $...$, and double every backslash inside JSON strings.";
const TECH = '"Direct proof", "Proof by contradiction", "Proof by contrapositive", "Induction", "Proof using quantifiers"';

function analyze(S, problem) {
  return `Explain and solve this Real Analysis problem for a beginner:
${problem}

Return {"title": "", "story": "", "plain": "", "try_it": "", "words": [{"word": "", "meaning": ""}],
"strategy": {"techniques": [one or more of ${TECH}], "plain": "", "clue": ""},
"steps": [{"title": "", "math": "", "plain": "", "uses": ["c1"], "technique": "", "technique_why": ""}],
"concepts": [{"id": "c1", "kind": "definition", "name": "", "statement": "", "plain": "", "why": ""}],
"related": [{"id": "r1", "name": "", "plain": ""}]}
${JSON_ONLY}`;
}

const TRANSCRIBE = "Write out the math problem in this image as text, with math in $...$. If there is no math problem, reply exactly: NO_PROBLEM_FOUND";

function clarify(S, confusion) {
  return `Explain this problem again more simply.\nProblem: ${S.problem}\n${confusion ? `The student says: ${confusion}` : ""}`;
}

function quiz(S) {
  return `Concepts: ${JSON.stringify(S.analysis.concepts)}
For each concept, write 3 examples that show it without naming it.
Return {"items": [{"concept": "c1", "math": "", "plain": "", "why": ""}]}
${JSON_ONLY}`;
}

function practice(S) {
  return `Problem: ${S.problem}\nConcepts: ${JSON.stringify(S.analysis.concepts)}
Write 3 simpler practice problems using these concepts.
Return {"problems": [{"problem": "", "uses": ["c1"], "hint": "", "solution": ""}]}
${JSON_ONLY}`;
}

function grade(S, problem, reference, answer, strict) {
  return `Grade this student's proof${strict ? " strictly" : ""}.
Problem: ${problem}\nReference: ${reference}\nStudent: ${answer}
Return {"score": 0, "complete": false, "summary": "", "right": [], "wrong": [], "missing": [], "next": ""}
${JSON_ONLY}`;
}

function chat(S, i, side, st, message) {
  const s = S.analysis.steps[i];
  return `A student is asking about step ${i + 1} of a proof (${s.math}).
Their message: ${message}
Return {"kind": "check" or "answer", "verdict": "right", "partly", "wrong" or "", "reply": ""}
${JSON_ONLY}`;
}

function more(S, i, side) {
  const s = S.analysis.steps[i];
  return `Explain this proof step another way.\nStep: ${s.math}\nPlain version: ${s.plain}`;
}

function adaptive(S, targets, lv, recent) {
  return `Write one practice problem on: ${targets.map(t => t.name).join(", ")}.
Return {"problem": "", "uses": [], "hints": ["", ""], "solution": ""}
${JSON_ONLY}`;
}

function lesson(S, m) {
  return `Write a short lesson on ${m.name}.
Return {"math": "", "plain": "", "example": "", "check": {"question": "", "choices": ["", "", "", ""], "answer": 0, "why": ""}}
${JSON_ONLY}`;
}

// kind -> [prompt builder, which model tier answers it]
const KINDS = {
  analyze: [analyze, () => "default"],
  transcribe: [() => TRANSCRIBE, () => "default"],
  clarify: [clarify, () => "quick"],
  quiz: [quiz, () => "quick"],
  practice: [practice, () => "quick"],
  grade: [grade, (S, problem, reference, answer, strict) => (strict ? "complex" : "default")],
  chat: [chat, () => "quick"],
  more: [more, () => "quick"],
  adaptive: [adaptive, () => "quick"],
  lesson: [lesson, () => "quick"],
};

// Returns {prompt, tier, images} for a request from the app, or throws if it isn't a Proof Coach request.
export function buildPrompt(req) {
  const k = req && KINDS[req.kind];
  if (!k) throw new Error("unknown kind");
  const args = Array.isArray(req.args) ? req.args : [];
  const S = req.S || null;
  const prompt = k[0](S, ...args);
  if (typeof prompt !== "string" || !prompt.trim()) throw new Error("empty prompt");
  return { prompt, tier: k[1](S, ...args), images: req.kind === "transcribe" };
}
