// Proof Coach server: serves the app and passes its questions to Claude.
// Your Anthropic API key never leaves this server, and every call is checked against
// the access code and the daily limits before any money is spent.
import Anthropic from "@anthropic-ai/sdk";
import { DurableObject } from "cloudflare:workers";
import { buildPrompt } from "./prompts.js";

// Which Claude model answers each kind of question, and what it costs (US$ per million tokens).
const MODELS = {
  // heavy jobs: writing the full solution, reading screenshots, grading a rebuilt proof
  default: { model: "claude-sonnet-5-5", effort: "medium", maxTokens: 32000, inPrice: 2, outPrice: 10, fallback: true },
  complex: { model: "claude-sonnet-5-5", effort: "high", maxTokens: 32000, inPrice: 2, outPrice: 10, fallback: true },
  // light jobs: re-explaining a step (?), tutor chats, quizzes, warm-up problems
  quick: { model: "claude-haiku-5-5", effort: "medium", maxTokens: 16000, inPrice: 0.1, outPrice: 0.5, fallback: false },
};

const MAX_IMAGES = 3;
const MAX_IMAGE_B64 = 6_800_000;   // about 5 MB of image
const MAX_TEXT = 262_144;

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === "/api/ask" && request.method === "POST") return ask(request, env, ctx);
    if (url.pathname === "/api/check" && request.method === "POST") return check(request, env);
    return env.ASSETS.fetch(request);   // the app itself (public/index.html)
  },
};

function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function codeOk(request, env) {
  const want = String(env.ACCESS_CODE || "").trim().toLowerCase();
  const got = String(request.headers.get("x-access-code") || "").trim().toLowerCase();
  return want !== "" && got === want;
}

function counter(env) {
  return env.COUNTER.get(env.COUNTER.idFromName("global"));
}

// The app calls this when someone types the access code, so they learn right away if it's wrong.
async function check(request, env) {
  return codeOk(request, env) ? json({ ok: true }) : json({ code: "bad_code" }, 401);
}

async function ask(request, env, ctx) {
  if (!codeOk(request, env)) return json({ code: "bad_code" }, 401);

  let body;
  try { body = await request.json(); } catch { return json({ code: "invalid_request" }, 400); }
  // Only Proof Coach's own kinds of request are accepted, so the key can't be used as a general chatbot.
  if (JSON.stringify(body.input || null).length > MAX_TEXT) return json({ code: "prompt_too_large" }, 400);
  let built;
  try { built = buildPrompt(body.input); } catch { return json({ code: "invalid_request" }, 400); }
  const tier = built.tier;
  const cfg = MODELS[tier];
  const clientId = String(request.headers.get("x-client-id") || "unknown").slice(0, 40);

  // Build the message for Claude: the page's prompt (or short chat), plus any screenshots.
  const images = built.images && Array.isArray(body.images) ? body.images.slice(0, MAX_IMAGES) : [];
  for (const im of images) {
    if (!im || !/^image\/(png|jpeg|gif|webp)$/.test(im.media_type) || typeof im.data !== "string" || im.data.length > MAX_IMAGE_B64) {
      return json({ code: "image_rejected" }, 400);
    }
  }
  const imageBlocks = images.map(im => ({ type: "image", source: { type: "base64", media_type: im.media_type, data: im.data } }));
  if (built.images && !imageBlocks.length) return json({ code: "invalid_request" }, 400);
  const messages = [{ role: "user", content: [...imageBlocks, { type: "text", text: built.prompt }] }];

  // Spending limits: the whole app per day, and each tester per day.
  const gate = await counter(env).admit(clientId, Number(env.DAILY_CAP_USD || 2), Number(env.PER_TESTER_DAILY || 60));
  if (!gate.ok) return json({ code: gate.code }, 429);

  // Stream Claude's answer back to the page as lines of JSON: {"d": "...text..."} then {"done": true}.
  const enc = new TextEncoder();
  const { readable, writable } = new TransformStream();
  const writer = writable.getWriter();
  const send = obj => writer.write(enc.encode(JSON.stringify(obj) + "\n"));

  const work = (async () => {
    let usage = null, model = cfg.model;
    try {
      if (env.MOCK_AI === "1") {
        usage = await mockAnswer(built.prompt, send);
      } else {
        const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
        const params = {
          model: cfg.model,
          max_tokens: cfg.maxTokens,
          output_config: { effort: cfg.effort },
          messages,
        };
        // On Sonnet, if a safety check wrongly declines a math question, let Anthropic retry it on another model.
        if (cfg.fallback) { params.betas = ["server-side-fallback-2026-07-01"]; params.fallbacks = "default"; }
        const stream = client.beta.messages.stream(params, { signal: request.signal });
        for await (const event of stream) {
          if (event.type === "content_block_delta" && event.delta.type === "text_delta") await send({ d: event.delta.text });
        }
        const msg = await stream.finalMessage();
        usage = msg.usage;
        model = msg.model || model;
        if (msg.stop_reason === "refusal") { await send({ code: "refused" }); return; }
        if (msg.stop_reason === "max_tokens") { await send({ done: true, truncated: true }); return; }
      }
      await send({ done: true });
    } catch (e) {
      const status = e && e.status;
      const code = status === 429 || status === 529 ? "busy" : status === 401 || status === 403 ? "server_key" : status === 400 ? "invalid_request" : "server_error";
      console.error("Claude call failed", status, e && e.message);
      try { await send({ code }); } catch {}
    } finally {
      if (usage) {
        const cost = ((usage.input_tokens || 0) + (usage.cache_creation_input_tokens || 0)) * cfg.inPrice / 1e6
          + (usage.cache_read_input_tokens || 0) * cfg.inPrice * 0.1 / 1e6
          + (usage.output_tokens || 0) * cfg.outPrice / 1e6;
        ctx.waitUntil(counter(env).spend(cost, tier));
      }
      try { await writer.close(); } catch {}
    }
  })();
  ctx.waitUntil(work);

  return new Response(readable, { headers: { "content-type": "application/x-ndjson", "cache-control": "no-store" } });
}

// Local testing only (MOCK_AI=1 in .dev.vars): a canned answer so no money is spent.
async function mockAnswer(prompt, send) {
  let text;
  if (prompt.includes('"steps"') && prompt.includes('"concepts"')) {
    text = JSON.stringify({
      title: "Mock: 1/n goes to 0", story: "A pizza shared by more and more friends.", plain: "Show the slices get as small as you like.",
      try_it: "- n = 10: 0.1\n- n = 100: 0.01", words: [{ word: "converges", meaning: "settles down to one number" }],
      strategy: { techniques: ["Direct proof"], plain: "We build N directly.", clue: "'for every' then 'there exists'" },
      steps: [{ title: "Pick N", math: "Let $N > 1/\\epsilon$.", plain: "Choose a big party.", uses: ["c1"], technique: "Direct proof", technique_why: "We just build it." }],
      concepts: [{ id: "c1", kind: "property", name: "Archimedean Property", statement: "For every $x$ there is $n > x$.", plain: "Numbers never run out.", why: "To find N." }],
      related: [],
    });
  } else if (prompt.includes('"verdict"')) text = JSON.stringify({ kind: "check", verdict: "partly", reply: "Mock tutor reply." });
  else if (prompt.includes('"items"')) text = JSON.stringify({ items: [{ concept: "c1", math: "For every $x$ there is $n > x$.", plain: "You can always count past any number.", why: "Mock." }] });
  else text = "Mock answer from the test server.";
  for (let i = 0; i < text.length; i += 40) { await send({ d: text.slice(i, i + 40) }); await new Promise(r => setTimeout(r, 30)); }
  return { input_tokens: 1000, output_tokens: 2000 };
}

// One small counter shared by everyone: today's spending and how many questions each tester asked today.
export class Counter extends DurableObject {
  today() { return new Date().toISOString().slice(0, 10); }

  async load() {
    const day = this.today();
    let s = await this.ctx.storage.get("state");
    if (!s || s.day !== day) {
      // keep a short history of past days so you can see spending in the logs
      const hist = (await this.ctx.storage.get("history")) || [];
      if (s) { hist.push({ day: s.day, spent: +s.spent.toFixed(4), calls: s.calls, testers: Object.keys(s.testers).length }); await this.ctx.storage.put("history", hist.slice(-60)); }
      s = { day, spent: 0, calls: 0, testers: {} };
    }
    return s;
  }

  async admit(clientId, capUsd, perTester) {
    const s = await this.load();
    if (s.spent >= capUsd) return { ok: false, code: "daily_cap" };
    const n = s.testers[clientId] || 0;
    if (n >= perTester) return { ok: false, code: "tester_cap" };
    s.testers[clientId] = n + 1;
    s.calls += 1;
    await this.ctx.storage.put("state", s);
    return { ok: true };
  }

  async spend(cost) {
    const s = await this.load();
    s.spent += cost;
    await this.ctx.storage.put("state", s);
  }
}
