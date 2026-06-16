# WindexTech HubSpot AI Readiness Audit

Live tool: audit.windextech.co.uk

## Test locally first — don't deploy to iterate

`npm run dev` runs the exact same code that runs on Vercel, on your own
machine. Every fix/change can be checked on `localhost:3000` before it ever
touches GitHub or Vercel. Only deploy once it's working — that's for getting
a public URL to share with clients, not for testing.

### Option A — instant demo (zero setup, zero API keys)
```bash
npm install
cp .env.example .env.local
# edit .env.local: set DEMO_MODE=true and NEXT_PUBLIC_SKIP_GATE=true
npm run dev
# open http://localhost:3000, type anything in the token field, submit
```
This returns realistic canned report data instantly — lets you check the
free view, full view, all tabs, and PDF download without a HubSpot token or
Anthropic key. Good for UI/PDF tweaks.

### Option B — real pipeline, real portal
```bash
npm install
cp .env.example .env.local
# edit .env.local: set ANTHROPIC_API_KEY=sk-ant-..., leave DEMO_MODE=false
npm run dev
# open http://localhost:3000, paste a real HubSpot Private App token
```
This is the real end-to-end flow — HubSpot → Claude → report → PDF — running
locally. If something breaks, the error and stack trace show up right in
your terminal (`npm run dev` output), so you can fix and refresh without
redeploying.

---

## Deploy in 4 steps (15 minutes) — once local testing looks good

### 1. Push to GitHub
```bash
cd windextech-audit
git init
git add .
git commit -m "initial build"
git remote add origin https://github.com/YOUR_USERNAME/windextech-audit.git
git push -u origin main
```

### 2. Deploy to Vercel
1. Go to vercel.com → Add New Project
2. Import your GitHub repo
3. Framework: Next.js (auto-detected)
4. Click Deploy

### 3. Add environment variables
In Vercel → Project → Settings → Environment Variables:
```
ANTHROPIC_API_KEY=sk-ant-api03-...
NEXT_PUBLIC_SKIP_GATE=true     (optional, for client pilots — see below)
DEMO_MODE=false                (or leave unset — NEVER true in production)
```
Then: Deployments → Redeploy

### 4. Add custom domain (optional)
In Vercel → Project → Settings → Domains:
Add: audit.windextech.co.uk

In your domain registrar DNS, add:
CNAME  audit  cname.vercel-dns.com

After the first deploy, every `git push` auto-deploys in ~30-60 seconds —
no manual re-upload needed.

---

## Architecture

```
Browser (form)
    ↓ POST /api/audit  { hubspot_token, client_name }
    
pages/api/audit.js  (server-side, secure)
    ↓ 15x parallel HubSpot API calls
    ↓ Build prompt with real metrics
    ↓ Call Anthropic claude-sonnet-4-6
    ↓ Parse JSON response
    ↓ Return { metrics, report }
    
Browser (renders report + PDF)
```

## Key facts
- Anthropic key: server-side only, never in browser
- Claude prompt: server-side only, never visible to users  
- HubSpot token: sent to server, used for API calls, never stored
- No database, no auth, no sessions — pure serverless
- Claude response is parsed server-side as a JS object — no encoding, no base64, no JSON-in-JSON, no Make.com

## Testing with a few clients (no paywall)
The £149 "unlock" is currently a UI-only state change — there's no real
payment processing wired up yet. For early client testing, set:
```
NEXT_PUBLIC_SKIP_GATE=true
```
in Vercel env vars (and redeploy). This sends every audit straight to the
full report view, so testers see everything without the upsell flow getting
in the way. Set it back to `false` (or remove it) once you wire up real
payments and want the paywall live.

## Known limitations (fine for piloting, revisit before wider launch)
- No rate limiting on /api/audit — anyone with the URL can run audits,
  which consumes your Anthropic credits. Fine for a handful of trusted
  clients; add rate limiting (e.g. Vercel's built-in or Upstash) before a
  public launch.
- The £149 unlock has no real payment gate (see above).
- `npm audit` flags some moderate/high advisories in Next.js 14 and jsPDF's
  dompurify sub-dependency related to features this app doesn't use
  (next/image, middleware, SVG export). Worth a Next 15/16 + jsPDF 4
  migration eventually, but not urgent for a small pilot.

## To update the Claude prompt
Edit pages/api/audit.js → buildPrompt() function
Test with `npm run dev` (Option B above), then push to GitHub when happy.

## To update the UI
Edit pages/index.js
Test with `npm run dev` (Option A or B above), then push to GitHub when happy.
