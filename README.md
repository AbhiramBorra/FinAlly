# FinAlly

FinAlly is an AI-powered financial companion for immigrants and newcomers
navigating the U.S. financial system. It turns a person's situation into a
structured profile, builds a prioritized financial roadmap, explains each step
in plain language, and updates the plan as the person's circumstances change.

This repository contains the complete hackathon MVP: a Next.js web application,
a FastAPI service for roadmap and remittance logic, SQLite persistence, a
freshness-aware financial knowledge system, and optional live integrations with
Featherless, Currencylayer, and Wise.

> FinAlly provides financial education and planning support. It is not legal,
> immigration, tax, investment, or individualized financial advice.

## What FinAlly does

- Extracts a structured financial profile from a newcomer's story.
- Asks only follow-up questions that can materially change the plan.
- Builds a prerequisite-aware roadmap for identification, banking, emergency
  savings, credit building, and remittances.
- Provides a **Learn** lesson for every roadmap step, including objectives,
  sections, examples, key takeaways, quizzes, and approved external readings.
- Supports English, Mandarin Chinese, Hindi, Spanish, Arabic, French, Bengali,
  Portuguese, Russian, and Urdu. Arabic and Urdu use right-to-left layouts.
- Shows the user's current USD-to-home-currency rate through Currencylayer.
- Compares live money-transfer estimates through the Wise Comparison API,
  including rate, service fee, recipient payout, and delivery estimate.
- Explains one or several uploaded financial documents and identifies how
  related files connect to one another.
- Answers financial questions using reviewed official U.S. sources.
- Detects life changes, updates the user state, and rebuilds the plan.

## Architecture

```text
Browser
  |
  v
Next.js 16 application (port 3000)
  |-- onboarding, dashboard, lessons, document helper, assistant
  |-- SQLite user state and freshness records
  |-- Featherless AI (optional)
  |-- Currencylayer exchange rates (optional)
  |
  +----> FastAPI service (port 8001)
           |-- financial-roadmap state machine
           +-- Wise Comparison API client
```

Main technologies:

- Next.js 16, React 19, TypeScript, and Tailwind CSS 4
- FastAPI, Pydantic, httpx, and Uvicorn
- SQLite through `better-sqlite3` and Python's standard SQLite driver
- Featherless OpenAI-compatible inference using `Qwen/Qwen3.8-27B`
- Currencylayer for dashboard exchange rates
- Wise Comparison API for remittance estimates

## Requirements

- Node.js 20.9 or newer
- npm
- Python 3.11 or newer
- macOS or Linux for the included npm backend scripts
- API keys for the live integrations you want to use

The core onboarding and planning experience can use the deterministic local
reasoning engine when Featherless is unavailable. Currencylayer is required for
the live dashboard exchange-rate card. Remittance comparison requires the local
FastAPI service and access to Wise's comparison endpoint.

## Quick start

Run all commands from the project directory:

```bash
cd /Users/abhi/Desktop/Personal/hackathon
```

### 1. Install the web dependencies

```bash
npm install
```

### 2. Create the Python environment

```bash
python3 -m venv .venv
.venv/bin/python -m pip install --upgrade pip
.venv/bin/python -m pip install -r backend/requirements.txt
```

### 3. Create the local environment file

```bash
cp .env.example .env.local
```

Edit `.env.local` and add the keys you have. Use standard shell syntax with no
spaces around `=` and no unnecessary quotes:

```dotenv
FEATHERLESS_API_KEY=your_featherless_key
FEATHERLESS_MODEL=Qwen/Qwen3.8-27B
FEATHERLESS_BASE_URL=https://api.featherless.ai/v1

CURRENCYLAYER_API_KEY=your_currencylayer_key
CURRENCYLAYER_BASE_URL=https://api.currencylayer.com

WISE_COMPARISON_SERVICE_URL=http://127.0.0.1:8001/api/v1/remittance/comparison
WISE_API_BASE_URL=https://api.wise.com
WISE_API_TOKEN=your_optional_wise_token

DATABASE_PATH=.data/landing.db
```

Correct:

```dotenv
FEATHERLESS_API_KEY=rc_example
```

Incorrect:

```dotenv
FEATHERLESS_API_KEY= "rc_example"
```

Never commit `.env.local`. If a real key is accidentally committed or shared,
revoke it with the provider and create a new one.

### 4. Start the complete application

The Next.js server automatically reads `.env.local`. The Python service reads
environment variables from its process, so export the file before starting both
services:

```bash
set -a
source .env.local
set +a
npm run dev:all
```

Open:

- Web application: <http://localhost:3000>
- FastAPI service index: <http://127.0.0.1:8001>
- Interactive API documentation: <http://127.0.0.1:8001/docs>
- Backend health check: <http://127.0.0.1:8001/health>

Press `Ctrl+C` to stop both services.

## Running the services separately

Use two terminals if you want to inspect each service independently.

Terminal 1:

```bash
set -a
source .env.local
set +a
npm run dev:backend
```

Terminal 2:

```bash
npm run dev
```

`npm run dev:wise` is retained as an alias for `npm run dev:backend`.

Opening port 8001 in a browser shows the backend service index, not the FinAlly
interface. The user interface always runs on port 3000.

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `FEATHERLESS_API_KEY` | Optional | Enables hosted profile extraction, planning, multilingual lessons, document analysis, and agent reasoning. |
| `FEATHERLESS_MODEL` | Optional | Model ID. The hackathon build uses `Qwen/Qwen3.8-27B`. |
| `FEATHERLESS_BASE_URL` | Optional | OpenAI-compatible Featherless API base URL. |
| `CURRENCYLAYER_API_KEY` | For live FX | Enables the live USD-to-home-currency dashboard rate. |
| `CURRENCYLAYER_BASE_URL` | Optional | Currencylayer API base URL. |
| `CURRENCYLAYER_CACHE_TTL_MS` | Optional | Exchange-rate cache lifetime in milliseconds. Defaults to 12 hours. |
| `WISE_COMPARISON_SERVICE_URL` | For remittances | URL the Next.js server uses to call the local FastAPI comparison endpoint. |
| `WISE_API_BASE_URL` | Optional | Wise API base URL. |
| `WISE_API_TOKEN` | Optional | Bearer token for Wise partner deployments. The public comparison endpoint may work without one. |
| `DATABASE_PATH` | Optional | SQLite file used by the web application. Defaults to `.data/landing.db`. |
| `ROADMAP_DATABASE_PATH` | Optional | Separate SQLite file for FastAPI roadmap state. When omitted, it uses `DATABASE_PATH`. |

Restart the relevant service after changing an environment variable. Restart
Next.js after changing Featherless or Currencylayer settings, and restart
FastAPI after changing Wise or roadmap database settings.

## Using FinAlly

### Start a new financial plan

1. Open <http://localhost:3000>.
2. Select a language from the language menu.
3. Choose **Get Started**.
4. Describe your situation in your own words—for example, when you arrived,
   employment, income, identification, banking, credit, and remittance needs.
5. Review and correct the structured facts FinAlly extracted.
6. Answer the small number of follow-up questions.
7. Open the dashboard to view the prioritized roadmap and readiness summary.

### Use the financial journey

Open **Your financial journey** from the sidebar or select **View financial
journey roadmap** on the dashboard. Each recommendation shows why it matters,
what to do next, its current status, and relevant sources.

Select **Learn** on any step to open a lesson with:

- learning objectives;
- ordered sections and subsections;
- realistic examples and key takeaways;
- an interactive quiz with explanations and a score; and
- approved official readings in the selected language when the publisher makes
  them available.

English lessons use the reviewed local curriculum immediately. Other languages
use Featherless for translation and adaptation. If hosted inference is
unavailable, the interface clearly labels the reviewed English fallback.

### Compare remittance providers

1. Open **Remittance optimizer**.
2. Enter the amount to send.
3. Select the destination country and any fee, speed, payout, or
   minimum-recipient constraints.
4. Select **Compare providers**.

FinAlly ranks estimates using the recipient payout and service fee, rather than
the advertised fee alone. Results display the provider, exchange rate, service
fee, estimated delivery, and recipient amount. Quotes are estimates and should
be confirmed with the provider before sending money.

### Analyze documents

Open **Document helper**, then paste text or attach up to six files. Supported
types are PDF, DOCX, XLSX, TXT, Markdown, CSV, JSON, HTML, XML, and RTF.

Limits:

- 5 MB per file;
- 15 MB total per request; and
- 20,000 extracted characters per file.

For one file, FinAlly explains what the document appears to be and how it may
relate to the user's situation. For several files, it also explains connections
between related documents. Unrelated files are explained separately. Scanned
PDFs without selectable text require OCR, which this MVP does not include.

### Report a life change

Use **Ask anything** to report changes such as receiving an SSN, opening a bank
account, starting a job, or changing remittance needs. FinAlly extracts validated
state updates and regenerates the roadmap when new information changes the
recommended order.

### Reset the demo

Use **Reset demo** to clear the current local user state and return to the home
page. The next **Get Started** flow asks for a new situation instead of loading a
prebuilt profile.

## FastAPI usage

The interactive Swagger interface at <http://127.0.0.1:8001/docs> is the easiest
way to inspect and try every backend endpoint.

### Check service health

```bash
curl http://127.0.0.1:8001/health
```

### Request remittance comparisons

```bash
curl --get http://127.0.0.1:8001/api/v1/remittance/comparison \
  --data-urlencode source_currency=USD \
  --data-urlencode target_currency=INR \
  --data-urlencode send_amount=1000
```

The service validates ISO 4217 currency codes, prevents identical source and
target currencies, normalizes the Wise response with Pydantic models, and
returns a clean HTTP error if Wise is unavailable.

### Evaluate a roadmap

```bash
curl -X POST http://127.0.0.1:8001/api/v1/roadmap/evaluate \
  -H 'Content-Type: application/json' \
  -d '{
    "user_id": "demo_user",
    "visa_type": "H-1B",
    "employment_status": "employed",
    "has_ssn": false,
    "has_itin": false,
    "has_foreign_docs": true,
    "monthly_income": 5500.0,
    "current_savings": 3000.0,
    "has_us_bank_account": false,
    "has_us_credit_file": false,
    "sends_remittance": true,
    "target_remittance_country": "India"
  }'
```

The response contains the active milestone, unlocked next milestones, all
evaluated steps, and overall completion state. Copy a `step_id` from that
response when completing a step:

```bash
curl -X POST http://127.0.0.1:8001/api/v1/roadmap/complete-step \
  -H 'Content-Type: application/json' \
  -d '{
    "user_id": "demo_user",
    "step_id": "SSN_APPLICATION"
  }'
```

Invalid transitions return HTTP 409 and list unmet prerequisites.

## AI and retrieval behavior

FinAlly separates state changes from generated prose:

1. Natural-language input is converted to strict structured output.
2. Pydantic or Zod validates the structure before it can affect user state.
3. A rules engine enforces milestone prerequisites and prioritizes next steps.
4. Financial explanations retrieve reviewed summaries tied to an approved
   source registry.
5. Freshness checks affect ranking and are exposed with citations.
6. If a model or external service fails, the application returns a clear
   fallback or error instead of presenting invented live data.

The lesson generator sends only generic curriculum and reviewed public-source
summaries to Featherless; it does not send the user's profile to create a
lesson. Other AI features may send the prompt data needed for their task, so do
not enter sensitive account or identity numbers.

## Testing and validation

Run the full local quality suite:

```bash
npm run lint
npx tsc --noEmit
npm run test:backend
npm run build
```

To run only the Wise comparison tests:

```bash
npm run test:wise
```

## Production-style local run

Build and run the two services in separate terminals.

Backend:

```bash
set -a
source .env.local
set +a
.venv/bin/python -m uvicorn backend.main:app \
  --host 127.0.0.1 \
  --port 8001
```

Web application:

```bash
npm run build
npm start
```

For a hosted deployment, ensure the Next.js server can reach
`WISE_COMPARISON_SERVICE_URL`, provide a persistent writable location for the
SQLite database, and terminate TLS in front of all public traffic.

## Data and privacy

- Local application state is stored in SQLite at `DATABASE_PATH`.
- `.env.local` and `.data/` are excluded from version control.
- The schema does not require complete SSNs, account numbers, card numbers,
  passwords, or API credentials.
- Document text is extracted and analyzed in memory; uploaded files are not
  saved to disk by the document helper.
- Sensitive values detected in document text are redacted before model analysis.
- Avoid uploading or typing information that is not necessary for the task.

## Troubleshooting

### Port 8001 shows JSON instead of the website

That is expected. Port 8001 is the FastAPI service. Open
<http://localhost:3000> for the FinAlly interface.

### "Live rates need setup" appears

1. Confirm `CURRENCYLAYER_API_KEY` is in `.env.local`.
2. Remove spaces around `=` and unnecessary quotes.
3. Restart the Next.js service.
4. Check that the key is active and permitted to use the requested Currencylayer
   endpoint.

### Remittance estimates are unavailable

1. Open <http://127.0.0.1:8001/health> and confirm it returns `{"status":"ok"}`.
2. Confirm `WISE_COMPARISON_SERVICE_URL` points to port 8001.
3. Restart FastAPI after exporting `.env.local`.
4. Check the FastAPI terminal for the upstream error returned by Wise.
5. Confirm the machine has outbound network access and that the selected
   currency pair is supported by Wise.

### FinAlly shows the offline reasoning engine

Confirm `FEATHERLESS_API_KEY`, `FEATHERLESS_MODEL`, and
`FEATHERLESS_BASE_URL`, then restart Next.js. The exact model ID used by this
build is `Qwen/Qwen3.8-27B`.

### A document cannot be read

Confirm that its extension is supported, its real file type matches the
extension, and it is within the size limits. Image-only PDFs are not supported
without OCR.

### A port is already in use

```bash
lsof -i :3000
lsof -i :8001
```

Stop the conflicting development process, then run `npm run dev:all` again.

## Project structure

```text
backend/
  main.py                 FastAPI routes and service lifecycle
  wise_comparison.py      Async Wise client and response normalization
  roadmap/                FSM schemas, engine, and persistent state store
  tests/                  Python endpoint and engine tests

src/
  app/                    Next.js pages and server route handlers
  components/             Homepage, onboarding, dashboard, lessons, and tools
  lib/ai/                 Featherless client and AI workflows
  lib/db/                 SQLite schema and repositories
  lib/document/           File validation and text extraction
  lib/i18n/               Ten-language interface dictionaries
  lib/learning/           Reviewed lesson blueprints and reading resources
  lib/plan/               Personalized planning rules
  lib/rag/                Source registry, retrieval, and freshness logic
  lib/remittance/         Countries, constraints, Wise adapter, and ranking

scripts/dev.py            Starts and supervises both development services
.env.example              Safe environment-variable template
```

## Current MVP limitations

- The app uses anonymous local state and does not include authentication or
  multi-device synchronization.
- SQLite is appropriate for the local MVP; a multi-user deployment should use a
  managed transactional database and authentication.
- Remittance quotes are estimates and may omit provider-specific taxes or
  payment-method costs that Wise does not itemize.
- The retrieval corpus is intentionally small and reviewed; out-of-scope
  questions may receive general guidance without a source.
- Non-English content should receive native-speaker review before production.
- The document helper extracts text but does not perform OCR on scanned images.
