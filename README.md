# KhetRakshak AI

**Tonight's frost plan, in your language, for your crop.**

Built for **Winter Hacks 2026** (AWS track).

---

## The Problem

Winter cold waves and sudden night temperature drops damage standing wheat, orchards, potato foliage, and young shoots across India. Ordinary weather apps tell a farmer `"3°C tonight"`, which does not say whether that crop at its **current growth stage** is safe, for how many consecutive hours freezing temperatures last, or what physical steps to take before sunset.

## Who It Helps

- **Indian smallholder and orchard farmers** checking tonight's frost risk before evening in **English**, **हिन्दी (Hindi)**, or **मराठी (Marathi)**.
- **KVK / extension workers and beginners** needing transparent crop thresholds, source links, and simple night-protection lessons without guesswork.

---

## How It Works

**Code decides the risk color. AI only explains.**

1. **Risk engine decides first**: Python code checks the 24-hour Open-Meteo hourly temperature forecast against published thresholds in `data/crop_thresholds.json` and returns **Red**, **Yellow**, **Green**, or **Grey**.
2. **AI only explains computed facts**: When configured with Amazon Bedrock (`backend/frost_plan/explain.py`), the model turns the engine's exact numbers into plain-language guidance under 80 words. It never chooses or changes the risk color. When Bedrock is unconfigured or unavailable, code returns a safe **Standard explanation** (`"ai": false`).
3. **Grey means "not enough data"**: If the crop/stage is missing or marked `needs_expert_review`, location is missing, the forecast is over 12 hours old, or the backend/Open-Meteo fails, the app returns **Grey** (`Can't assess right now`) and never guesses Green.

---

## Architecture

```mermaid
flowchart LR
    FE["Frontend (React + Vite, en / hi / mr)"] --> APIGW["API Gateway Event (local SAM API / HTTP POST)"]
    APIGW --> LH["AWS Lambda Handler (frost_plan.handler.lambda_handler)"]
    LH --> RE["Deterministic Risk Engine (risk_engine.py + crop_thresholds.json)"]
    RE -->|"Red / Yellow / Green facts"| BR["Optional Amazon Bedrock Converse (explain.py, fallback ai=false)"]
    RE -->|"Grey (skips AI)"| RESP["JSON Response (status, readings, sources, explanation)"]
    BR --> RESP
    RESP --> FE
```

---

## AWS Usage (Honest Status)

- **What runs with AWS tooling locally**: The backend (`backend/frost_plan/handler.py`) uses the standard AWS Lambda event/response format (API Gateway v1 proxy and Lambda Function URL v2.0), packages cleanly via `backend/build_lambda.py` into `dist/frost_plan_lambda.zip`, and runs locally inside a Python 3.13 Lambda Docker container using **AWS SAM CLI** (`template.yaml` + `LOCAL_AWS_RUN.md`).
- **Amazon Bedrock status**: `backend/frost_plan/explain.py` implements the Bedrock `converse` API path (`boto3`) with strict grounding, 80-word cap, response caching, and deterministic code fallback. It is **tested with a mocked Bedrock client** (`backend/tests/test_explain.py`) and is **not running live against AWS** because no live AWS credentials were used during development (`BEDROCK_MODEL_ID` defaults to `""`, returning `"ai": false`).
- **Deployment status**: **Not deployed to the AWS cloud.** Frontend and backend run locally (via Vite, `sam local start-api`, or `backend/local_server.py`).

---

## Implemented Features (Verified in Repo)

- **3 Languages (`en` / `hi` / `mr`)**: Language picker and persistent top-bar toggle across UI screens, Night Dial labels, explanations, prevention cost estimator, and Kisan Pathshala (`frontend/src/i18n/en.json`, `hi.json`, `mr.json`).
- **3-Step Crop Setup (`frontend/src/pages/CropSetup.jsx`)**: District tiles (Pune, Nashik, Nagpur, Shimla, Ludhiana, Lucknow), browser GPS (`Use my location`), Live-only village/town/area search powered by Open-Meteo geocoding (note: forecast resolution is limited to a weather grid rather than the exact field), crop search + picker, growth-stage/plant-part selector (`Potato` and `Sugarcane` skip the stage step), and `"?"` help buttons beside every stage chip (including locked stages).
- **Crops & Confidence Levels (`data/crop_thresholds.json`)**:
  - **Wheat** (`A`, stage threshold with 2-hour duration)
  - **Apple** (`A`, 10% / 90% bud-kill thresholds + `severe` flag)
  - **Citrus** (`A-`, duration by plant part; `new_flush`, `fruit_round_orange`, and `tree_wood` enabled, while `flowers` stays locked with `needs_expert_review: true` -> Grey)
  - **Sugarcane** (`A-`, temperature severity ladder)
  - **Potato** (`B+`, ICAR duration rule, no stage needed)
  - **Grey / Not engine-enabled**: **Mango** (`B` category guidance) and 8 coming-soon crops (`tomato`, `banana`, `mustard`, `chickpea`, `rice`, `jowar`, `pea`, `barley`) return Grey (`not enough validated data yet`). Mango is locked. Only non-Indian reference guidance exists and it has not been validated for Indian varieties.
- **Profiles on this device (`frontend/src/profileStore.js`, `ProfileSheet.jsx`)**: Optional profiles are stored only on the device so several farmers can share one phone; this is not an account system. Real sign-in (for example Amazon Cognito) for use across devices is future work. Each profile on this device keeps separate language, Pathshala lesson progress, recent fields (last 5), and saved favourites (up to 3), while Guest preserves pre-existing Pathshala progress.
- **Frost Plan & Interactive Night Dial (`frontend/src/pages/FrostPlan.jsx`, `NightDial.jsx`)**: 24-hour circular SVG temperature chart with touch/keyboard scrubbing, accessible collapsed hour-by-hour table, risk stamp (word + icon + color + `navigator.vibrate` guard), and **"Why this result?"** box showing minimum temperature, danger hours, threshold, source links, and forecast timestamp.
- **Always-Visible Forecast Note (`FrostPlan.jsx`, `Learn.jsx`)**: Displays *"This is a forecast, not a guarantee. Grey means not enough data, not safe. Check with your local KVK or IMD advisory."* (`en`/`hi`/`mr`) at the top of both Kisan Pathshala and the Frost Plan screen without touching risk colors.
- **Demo Mode & Live Mode (`frontend/src/components/DemoSheet.jsx`, `api.js`)**: Instant offline Demo Mode using sample results (`red`, `yellow`, `green`, `grey`), or Live Mode calling the local Python server / SAM API (`10s` client timeout -> Grey `"Can't reach the server"` screen with Retry on error).
- **Explanation Box (`FrostPlan.jsx`, `explain.py`)**: Displays `AI-written explanation of the facts above` (`"ai": true`), `Standard explanation` fallback (`"ai": false`), or `Sample explanation` in Demo mode.
- **Rough Prevention Cost Estimate (`CostEstimateBox.jsx`, `costEstimate.js`)**: Shown **only** on Red/Yellow results; lets farmers edit acres and per-acre prices (example defaults marked `"example value, not a real price"`) for light evening irrigation, crop cover, and smoke/smudge fires; never changes risk color.
- **Kisan Pathshala (`Learn.jsx`, `pathshala_content.json`, `pathshalaStore.js`)**:
  - **7 sourced lessons** (`what_is_frost`, `radiation_frost`, `reading_colors`, `tonight_actions`, `sensitive_stages`, `after_frost`, `forecast_vs_field`; `reviewed_by_expert: false`) with links from Lesson 5 to matching glossary terms, plus `"Learn more"` links from Red/Yellow results.
  - **21 scenario-style quiz questions** (3 per lesson, 3 options, 1-line explanation) with offline `localStorage` / in-memory progress saving.
  - **26-term searchable Glossary** (`en`/`hi`/`mr`, `GlossaryCardBody.jsx`) covering every active crop and stage/part/category in `crop_thresholds.json` with plain descriptions (`What it means`, `What you see in the field`, `Why cold matters now` when sourced, verified `Local name`, `"non-India"` source indicator) and **"Danger temperature used by this app (from the crop data)"** read directly from `crop_thresholds.json` at display time.

---

## Repository Layout

```text
backend/        Python risk engine, Open-Meteo client, Lambda handler, Bedrock helper, SAM/local tests
frontend/       React + Vite mobile-first app, Night Dial SVG, Demo/Live API client, Pathshala, Node tests
data/           Sourced crop thresholds (crop_thresholds.json) and Kisan Pathshala lessons/glossary
docs/           PROJECT_PLAN.md, sources.md, and screenshots placeholder README
demo/           Notes on Demo Mode scenarios (sample JSON stored in frontend/src/data/sample_results.json)
template.yaml   AWS SAM template for running Lambda + API Gateway locally
LOCAL_AWS_RUN.md / DEPLOY_NOTES.md   Guides for Windows SAM run and manual Lambda deployment
```

---

## How to Run Locally & Test

- **With AWS SAM CLI (Docker Lambda emulator, no AWS account needed)**: see [LOCAL_AWS_RUN.md](LOCAL_AWS_RUN.md).
- **Without Docker (lightweight Python stdlib server)**: see [backend/README.md](backend/README.md) (`python backend/local_server.py` on port `8000` + `npm run dev` in `frontend/`).
- **Run tests**:
  ```powershell
  python -m unittest discover -s backend/tests -v
  cd frontend
  node --test src/api.test.mjs src/costEstimate.test.mjs src/cropSearch.test.mjs src/dialTime.test.mjs src/geocode.test.mjs src/pathshala.test.mjs src/profileStore.test.mjs
  ```
  Verified counts: **60 backend tests** passing, **16 frontend tests** passing.
