# Winter Hacks Submission — KhetRakshak AI

## Project Description (~150 words)

KhetRakshak AI is a mobile-first frost-protection advisor for Indian farmers in English, Hindi, and Marathi. Instead of giving only a minimum temperature, it turns 24-hour Open-Meteo forecasts into stage-specific risk levels (**Red**, **Yellow**, **Green**, or **Grey**) using sourced thresholds for wheat, apple, potato, citrus, and sugarcane.

**Deterministic Python code decides the risk color; AI only explains.** When data is missing, unreviewed, stale, or offline, the app shows **Grey** ("Can't assess right now") and displays an always-visible *"This is a forecast, not a guarantee"* notice. Farmers can scrub an interactive 24-hour SVG **Night Dial**, review rough editable prevention costs on Red/Yellow nights, and learn in **Kisan Pathshala** (7 sourced lessons, 21 scenario quizzes, and a 26-term stage glossary whose danger temperatures are read directly from crop data) in Demo mode or via a local AWS SAM Lambda backend.

---

## Honest Attribution: Existed Before Dec 17 vs. Built During Winter Hacks

- **Prepared at initial repo upload (`9fe4ac6`, Dec 17, 2026 morning)**: Repository skeleton/README placeholders, `docs/PROJECT_PLAN.md`, `docs/sources.md`, and the initial `data/crop_thresholds.json` dataset.
- **Built during the event (Dec 17–18, 2026)**:
  - Python risk engine (`risk_engine.py`) across Wheat, Apple, Potato, unlocked Citrus plant parts, and Sugarcane severity ladder.
  - Open-Meteo hourly forecast client (`forecast.py`), AWS Lambda handler (`handler.py`) for API Gateway v1 and Function URL v2.0, local stdlib HTTP server (`local_server.py`), and zip builder (`build_lambda.py`).
  - Amazon Bedrock Converse grounded explainer with deterministic Standard fallback (`explain.py`) and mocked client tests (`test_explain.py`).
  - AWS SAM CLI setup (`template.yaml`, `LOCAL_AWS_RUN.md`) tested locally with Windows Docker.
  - Complete React + Vite mobile-first UI (`NightDial`, 3-step `CropSetup` with `"?"` glossary help, `FrostPlan` with `"This is a forecast, not a guarantee"` note, `DemoSheet`, `CostEstimateBox`, and `Learn` Kisan Pathshala with 7 sourced lessons, 21 scenario quizzes, and 26 plain-language glossary terms reading runtime thresholds from `crop_thresholds.json`, all in `en`/`hi`/`mr`).
  - Automated test suites: **60 Python `unittest` tests** + **16 Node test cases**.

---

## Known Limitations

- **Thresholds need Indian agriculture expert review**: Most numeric cutoffs (especially for **wheat**, **citrus**, and **sugarcane**) are reference values pending review and field validation by an Indian agriculture expert; `citrus.flowers` stays locked (`needs_expert_review: true` -> Grey), and `mango` plus 8 coming-soon crops stay Grey. Mango is locked. Only non-Indian reference guidance exists and it has not been validated for Indian varieties.
- **Lessons and glossary unreviewed (`reviewed_by_expert: false`)**: All 7 Kisan Pathshala lessons carry `"reviewed_by_expert": false`, and both lessons and glossary descriptions await expert KVK review.
- **Non-India sources marked**: Several glossary crop/stage entries are explicitly tagged `"source_region": "non-India"` where Indian stage-wise frost trial numbers were unavailable.
- **Hindi/Marathi translation review pending**: Hindi and Marathi strings across `hi.json`, `mr.json`, and `pathshala_content.json` need review by a native speaker before field use.
- **Demo mode uses sample data; AWS not live**: Demo mode displays static sample JSON (`frontend/src/data/sample_results.json`), prevention cost defaults are marked example values, and Amazon Bedrock Converse runs via mocks in tests while local AWS SAM runs return the deterministic **Standard explanation** (`"ai": false`) because no live AWS credentials were used.
- **Shared-phone device storage**: Optional profiles are stored only on the device so several farmers can share one phone; this is not an account system. Real sign-in (for example Amazon Cognito) for use across devices is future work.
- **Forecast resolution & place search**: Forecast resolution is limited (a weather grid, not the exact field), and place search uses Open-Meteo geocoding.

---

## Demo Video Script (2 minutes 50 seconds)

- **`0:00 – 0:25` | The Problem**: Explain why Indian farmers lose standing wheat, apple blossoms, potato, and citrus to frost while ordinary weather apps show a single temperature without growth-stage limits or safe evening actions.
- **`0:25 – 0:55` | Demo Mode**: Open the phone-width UI in **Demo** mode. Show the Home screen, switch demo scenarios (`Demo: Red`, `Yellow`, `Green`), point out the `"This is a forecast, not a guarantee"` banner, scrub the 24-hour SVG **Night Dial**, inspect `"Why this result?"` sources, and show the rough editable **Prevention Cost Estimate** appearing only on Red/Yellow.
- **`0:55 – 1:35` | Live Mode via AWS SAM CLI**: Show Terminal 1 running `sam local start-api` (`template.yaml`). Switch to **Live** mode, pick **Shimla -> Wheat -> Flowering**, tap **See tonight's frost plan**, and show live Open-Meteo temperatures coming back from the local Lambda Docker container.
- **`1:35 – 1:55` | Grey State When SAM Is Stopped**: Press `Ctrl+C` in Terminal 1 to stop `sam local start-api`. Run another Live check and show the calm **Grey `"Can't reach the server"`** state with Retry—proving it never guesses Green on failure.
- **`1:55 – 2:30` | Hindi/Marathi Switch, `"?"` Glossary Help & Explanation Fallback**: Toggle **हिन्दी** and **मराठी** in the top bar. In **Crop Setup**, tap **`?`** beside a stage chip to open its plain glossary card reading the danger temperature directly from crop data (`crop_thresholds.json`), open **Kisan Pathshala** for a scenario quiz, and point out the **Standard explanation** badge (`"ai": false`) fallback when `BEDROCK_MODEL_ID` is unset.
- **`2:30 – 2:50` | AWS Architecture Slide & Honest Wrap-up**: Show the Mermaid architecture (`Frontend -> API Gateway -> Lambda Handler -> Risk Engine -> Optional Bedrock`): summarize that Python code decides the risk color, Bedrock Converse is coded and tested via mocks (not live), SAM runs Lambda locally, and **60 backend + 16 frontend tests** pass.
