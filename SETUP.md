# Putting Proof Coach online

Proof Coach runs on Cloudflare (free). It asks Claude with your Anthropic API key, which stays hidden on Cloudflare.
Testers just open a link and type the access code. No accounts needed.

## What's in this folder

| File | What it is |
|---|---|
| `public/index.html` | The app (version 2.0) |
| `src/worker.js` | The small server: checks the access code, enforces the daily limits, asks Claude |
| `src/prompts.js` | The teaching instructions Claude follows. This repository has a simple placeholder; write your own here |
| `wrangler.jsonc` | Cloudflare settings, including the daily limits |

## Step 1: Anthropic credits and key (about 5 minutes)

1. Go to **console.anthropic.com** and sign up.
2. **Billing:** buy $5 to $10 of credits. Leave **auto-reload off**, so you can never be charged more than you put in.
3. **Limits:** set a monthly spend limit, for example $20, as a second safety net.
4. **API keys:** create a key named `proof-coach`. Copy it somewhere safe for Step 3. Never paste it into a chat, a post, or a file.

## Step 2: Cloudflare account (about 3 minutes)

Go to **dash.cloudflare.com** and sign up for the free plan. You don't need a credit card or your own domain.

## Step 3: Deploy (about 5 minutes, in the Terminal)

Run these one at a time from this folder:

```bash
npx wrangler login
```
A browser window opens. Click **Allow**.

```bash
npx wrangler deploy
```
It prints your app's link, like `https://proof-coach.yourname.workers.dev`.

```bash
npx wrangler secret put ANTHROPIC_API_KEY
```
Paste your Anthropic key when it asks, and press Enter. Nothing shows while you paste; that's normal.

```bash
npx wrangler secret put ACCESS_CODE
```
Type the code testers will use, for example `BU2026`. Capitals don't matter.

Open your link, click **Explain this problem**, type your code, and check that an explanation appears.

## Changing things later

- **New access code:** run `npx wrangler secret put ACCESS_CODE` again. Testers are asked for the new code automatically.
- **Daily limits:** edit `DAILY_CAP_USD` (dollars per day for the whole app, default 2) and `PER_TESTER_DAILY` (AI requests per tester per day, default 60) in `wrangler.jsonc`, then run `npx wrangler deploy`.
- **Check spending:** console.anthropic.com → Usage.
- **Turn the app off:** delete the API key in the Anthropic console. The page stays up, but the AI stops answering.

## Which model does what

| Job | Model |
|---|---|
| Writing the full solution, reading screenshots, grading a rebuilt proof | Claude Sonnet 5.5 |
| ? re-explanations, 🤔 tutor chats, the quiz, warm-up problems | Claude Haiku 5.5 |

On Sonnet, if a safety check wrongly declines a math question, Anthropic automatically retries it on another model (the "fallbacks" setting in `src/worker.js`).

## What the server accepts

The app never sends Claude a free-form prompt. It sends one of ten request types (explain a problem, read a screenshot, ?, 🤔 chat, quiz, warm-ups, grading, and so on) plus the data it needs, and `src/prompts.js` builds the instructions. Anything else is refused, so someone who finds your link can't use your key as a general chatbot.

