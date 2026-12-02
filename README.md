# Proof Coach

**An AI tutor for beginners learning Real Analysis, explained in plain words.**

<img width="1670" height="941" alt="image" src="https://github.com/user-attachments/assets/205decf8-8b9b-45ad-a19f-dda82798bc17" />


**Try it:** [proof-coach.proofcoach.workers.dev](https://proof-coach.proofcoach.workers.dev)
The app is in testing and asks for an access code. You can find it in my LinkedIn post, or message me for one.

---

## Why I made this

I'm a graduate student in the Master of Science in Statistical Practice (MSSP) program at Boston University, and I'm teaching myself Real Analysis. I'm not a math major and not a software engineer.

Real Analysis has a reputation as the course that "breaks" math students. While working through proofs, I kept wishing someone would explain each step in plain words first, and then show me the formal version. So I designed a tutor that does that, and built it with a lot of help from AI (Claude).

It helped me understand my own assignments better. I'm sharing it in case it helps other beginners too.

## What it does

1. **Give it a problem.** Type it (LaTeX optional) or upload a screenshot.
2. **Understand it.** It explains what the problem asks in words a 12-year-old could follow, with an everyday story, a quick calculator check and the math words decoded.
3. **See how to reason.** It names the kind of proof that fits (direct, contradiction, contrapositive, induction, or quantifiers) and the clue in the wording that gives it away.
4. **Follow the proof step by step.** Each step shows **the math** side by side with **what it means**. Every definition, axiom, theorem and lemma used is listed too.
   - **?** explains a step again in a different way.
   - **🤔** lets you explain the step in your own words. The tutor says whether you're right, partly right or not there yet, and helps you fix it.
5. **Adaptive quiz.** Examples appear in either math or plain words, and you pick which concept each one shows. Wrong answers come with an explanation and come back later until you get every concept right.
6. **Warm-up problems.** Easier problems that use the same ideas, with hints and feedback.
7. **Rebuild the proof.** Write the original proof yourself. It's checked against the solution, and you retry until it's fully correct.

## How it works

```
Browser (public/index.html)
   │  sends what kind of help it needs + the problem data
   ▼
Cloudflare Worker (src/worker.js)
   │  checks the access code and daily limits,
   │  adds the teaching instructions (src/prompts.js)
   ▼
Claude API (Anthropic)
   │  streams the answer back
   ▼
Browser shows it as it arrives
```

- **The app** is a single HTML page (HTML, CSS, JavaScript, MathJax for the math). Students' progress is saved in their own browser.
- **The server** is a small Cloudflare Worker. The Anthropic API key is stored as a Cloudflare secret and never reaches the browser.
- **Two models:** Claude Sonnet 5.5 writes full solutions, reads screenshots and grades rebuilt proofs. Claude Haiku 5.5, which is faster and cheaper, handles re-explanations, tutor chats, the quiz and warm-ups.
- **Only Proof Coach requests are accepted.** The browser sends one of ten request types, never a free-form prompt, so the key can't be used as a general chatbot.

## Running it on a student budget

The app is free for testers, so I pay for the AI myself. It has these cost controls:

| Control | What it does |
|---|---|
| Prepaid credits, auto-reload off | It can never spend more than I put in |
| Daily cap for the whole app | Stops at $2 a day, then asks testers to come back tomorrow |
| Daily cap per tester | 60 AI requests per person per day |
| Access code | Stops random visitors and bots |
| Cheaper model for light jobs | Re-explanations and chats run on Haiku |
| Nudge after 5 "?" clicks | Suggests 🤔 instead, which usually helps more than another re-explanation |

## Feedback and research

I want to improve the app based on evidence, not guesses. Testers can opt in to a 1-minute anonymous survey (a Google Form) after a problem. It comes pre-filled with an anonymous summary of how they used the app, such as how many times they clicked ?, their 🤔 results and how far they got. There are no names or emails, and nothing they type into the app is included. Testers under 18 are asked to check with a parent, guardian or teacher.

## Teaching instructions

The instructions that tell Claude how to teach (the plain-words rule, the side-by-side steps, the quiz design) are what make Proof Coach work the way it does. I keep them private, so this repository has a placeholder `src/prompts.js`. To run your own copy, write your own instructions there.

## Run your own copy

You need Node.js, a free Cloudflare account and an Anthropic API key.

```bash
npm install
npx wrangler login
npx wrangler deploy
npx wrangler secret put ANTHROPIC_API_KEY
npx wrangler secret put ACCESS_CODE
```

To test locally without spending money, create a `.dev.vars` file with `MOCK_AI=1` and `ACCESS_CODE=test123`, then run `npx wrangler dev`. The server returns canned answers instead of calling Claude.

The daily limits are in `wrangler.jsonc`. [SETUP.md](SETUP.md) has step-by-step instructions.

## Limitations

- The AI can make mistakes. Proof Coach is a learning aid, not a replacement for a teacher or textbook.
- It works best on beginner topics: sequences, limits, sup and inf, continuity and basic proofs.
- This is an early test version, built and tested by one person.

## Credits

Designed and directed by Trang ([LinkedIn](https://www.linkedin.com/in/khangtrangjamieson/)). Code written with Claude (Anthropic).

Built with [Claude](https://www.anthropic.com/claude), [Cloudflare Workers](https://workers.cloudflare.com/) and [MathJax](https://www.mathjax.org/).
