# BRD Buddy

AI-assisted BRD review. Upload a BRD, get an evaluation, answer a short interview to fill the gaps, then download an improved BRD as a PDF.

```
Browser (public/index.html)  ──►  server.js (/api/claude)  ──►  Anthropic API
        access code only            holds your API key
```

Your Anthropic key lives **only on the server**. Users enter a team **access code**, not a key.

## Repo layout

| Path | What it is |
|---|---|
| `public/index.html` | The whole frontend (single file) |
| `server.js` | Express server: serves the page and proxies AI calls |
| `skills/` | The evaluator and writer prompts in readable form (the live copies are inside `public/index.html`) |
| `.env.example` | The settings the server needs |

## Run locally

```bash
npm install
cp .env.example .env      # then edit the values
export $(grep -v '^#' .env | xargs)   # load them (macOS/Linux)
npm start                 # → http://localhost:3000
```

## Settings

| Name | Required | Purpose |
|---|---|---|
| `ANTHROPIC_API_KEY` | yes | Your key from console.anthropic.com |
| `ACCESS_CODE` | yes | Passcode your team enters once in the app |
| `ANTHROPIC_MODEL` | no | Defaults to `claude-sonnet-5-5`. Change it here if you want a different model |
| `RATE_LIMIT_MAX` | no | AI requests per IP per window (default 40) |
| `RATE_LIMIT_WINDOW_MIN` | no | Window in minutes (default 15) |
| `MAX_TOKENS_CAP` | no | Upper limit on output tokens per request (default 8000) |

The server refuses to start if `ANTHROPIC_API_KEY` or `ACCESS_CODE` is missing.

## Put it on GitHub

1. On github.com: **+ → New repository** → name it `brd-buddy` → **Create**.
2. Unzip this project. Upload everything inside it (drag the files and folders onto the repo page → **Commit changes**).
   - Files starting with a dot (`.gitignore`, `.env.example`) are hidden in Finder/Explorer. Make sure they get uploaded: show hidden files, or use GitHub Desktop or the command line instead.
3. **Never commit a real `.env` file or an API key.** `.gitignore` is set up to prevent it.

Command line alternative:
```bash
git init && git add . && git commit -m "BRD Buddy"
git branch -M main
git remote add origin https://github.com/<you>/brd-buddy.git
git push -u origin main
```

## Run it on Replit

1. In Replit: **Create App → Import from GitHub** → select the repo.
2. Open the **Secrets** panel and add `ANTHROPIC_API_KEY` and `ACCESS_CODE`.
3. Click **Run**. If asked for a run command, use `npm start`.
4. When it works in the preview, **Deploy** it to get a public URL. Check that the two secrets are available to the deployment.
5. Share the URL and the access code with your team.

## Keep costs and abuse under control

- Set a **monthly spend limit** in the Anthropic console.
- Pick a hard-to-guess `ACCESS_CODE`, and change it (in Secrets, then redeploy) if it leaks.
- The server fixes the model, caps tokens, rate-limits per IP, and locks out an IP after repeated wrong codes.
- The rate limiter is in memory, so it resets when the server restarts. For a larger rollout, use proper user logins.

## Good to know

- Uploads: PDFs and Word files up to about 20 MB. Larger files return a "too large" message.
- The evaluator and interview prompts are written for fintech BRDs and score against nine fixed sections. Edit the prompt constants near the top of the script in `public/index.html` to change that.
- Documents users upload are sent to Anthropic for processing. Tell your users, and don't upload anything you aren't allowed to share with your Anthropic account.
