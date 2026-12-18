# Winter Hacks Submission — KhetRakshak AI

## Project Description (~150 words)

KhetRakshak AI is a mobile-first frost-protection advisor for Indian farmers, available in English, Hindi, and Marathi. Instead of showing only a generic minimum temperature, it turns 24-hour Open-Meteo forecasts into crop- and growth-stage-specific risk levels (**Red**, **Yellow**, **Green**, or **Grey**) using sourced thresholds for wheat, apple, potato, citrus, and sugarcane.

The core rule is strict separation of safety and language: **deterministic Python code decides the risk color; AI only explains**. When crop data is unreviewed, stale, missing, or unreachable, the app safely returns **Grey** ("Can't assess right now") rather than guessing Green. Farmers can scrub an interactive 24-hour SVG **Night Dial**, inspect exact danger hours and source links, compare rough farmer-editable prevention costs for Red/Yellow nights, and learn through **Kisan Pathshala** (7 sourced lessons, 3-question quizzes, and a 26-term stage glossary) in Demo Mode or against a local AWS SAM Lambda backend.

---

## Honest Attribution: Existed Before Dec 17 vs. Built During Winter Hacks

- **Prepared at initial repo upload (`9fe4ac6`, Dec 17, 2026 morning)**: Repository skeleton/README placeholders, `docs/PROJECT_PLAN.md`, `docs/sources.md`, and the initial `data/crop_thresholds.json` dataset.
- **Built during the event (Dec 17–18, 2026)**:
  - Python risk engine (`risk_engine.py`) across Wheat, Apple, Potato, Citrus (unlocked part-by-part), and Sugarcane.
  - Open-Meteo hourly forecast client (`forecast.py`), AWS Lambda handler (`handler.py`) supporting API Gateway v1 and Function URL v2.0, local stdlib HTTP server (`local_server.py`), and zip builder (`build_lambda.py`).
  - Amazon Bedrock Converse grounded explainer with deterministic fallback (`explain.py`) and mocked tests (`test_explain.py`).
  - AWS SAM CLI setup (`template.yaml`, `LOCAL_AWS_RUN.md`) tested locally on Windows Docker.
  - Complete React + Vite mobile-first UI (`NightDial`, 3-step `CropSetup`, `FrostPlan`, `DemoSheet`, `CostEstimateBox`, `Learn` Kisan Pathshala with 7 lessons/21 quiz questions/26 glossary terms, and `en`/`hi`/`mr` localization).
  - Automated test suites: 60 Python `unittest` tests + 15 Node test cases.

---

## Known Limitations

- **Regional crop validation needed**: Most numeric cutoffs are international extension reference values pending Indian field validation; `citrus.flowers` stays locked (`needs_expert_review: true` -> Grey), and `mango` plus 8 coming-soon crops stay Grey.
- **Lesson & translation review pending**: All 7 Kisan Pathshala lessons carry `"reviewed_by_expert": false`, and Hindi/Marathi copy in `hi.json`, `mr.json`, and `pathshala_content.json` awaits native-speaker and KVK expert review.
- **No live AWS cloud account used**: The backend is verified locally via AWS SAM CLI (`sam local start-api`), and Amazon Bedrock calls are verified with a mocked client; live runs default `BEDROCK_MODEL_ID` to `""` and return the code-generated **Standard explanation** (`"ai": false`).
- **Area forecasts & example prices**: Open-Meteo forecasts represent area grids rather than cold low-lying field pockets, and prevention cost defaults are marked example numbers (never live local market prices).

---

## 3-Minute Demo Video Script

- **`0:00 – 0:25` | The Problem**: Explain why Indian farmers lose wheat, orchard blossoms, potato, and citrus to night frost while regular weather apps show only a single temperature without stage-level risk or safe evening actions.
- **`0:25 – 0:55` | Demo Mode & Night Dial**: Open the app at phone width in English. Show the Home frost animation, switch Demo scenarios (`Demo: Red`, `Yellow`, `Green`), scrub the 24-hour SVG **Night Dial**, point out `"Why this result?"` sources/timestamps, and show the rough **Prevention Cost Estimate** appearing only on Red/Yellow with editable farmer inputs.
- **`0:55 – 1:40` | Live Mode via AWS SAM CLI**: Show Terminal 1 running `sam local start-api` (`template.yaml`). Switch the app pill to **Live**, go through the 3-step **Crop Setup** (`Shimla` -> `Wheat` -> `Flowering`), submit, and show live Open-Meteo readings coming back from the local Lambda Docker container.
- **`1:40 – 2:05` | Safety & Grey-on-Failure**: Point out Citrus `Flowers` locked (`needs_expert_review`) returning Grey instead of guessing. Then press `Ctrl+C` in Terminal 1 to stop `sam local start-api`, retry in Live mode, and show the calm **Grey `"Can't reach the server"`** state with Retry.
- **`2:05 – 2:35` | Hindi / Marathi Switch & Kisan Pathshala**: Switch to **हिन्दी** and **मराठी** in the top bar. Tap `"?"` beside a stage chip to open the glossary card, then open **Kisan Pathshala** to show a sourced lesson, its 3-question quiz score, and the searchable stage glossary.
- **`2:35 – 3:00` | AWS Architecture & Honest Wrap-up**: Show the architecture slide (`Frontend -> API Gateway -> Lambda Handler -> Risk Engine -> Optional Bedrock`): explain cleanly that code always decides the risk color, Bedrock `converse` is tested via mocks with a code fallback (`"ai": false`) since no AWS account was accessible, and highlight `60` backend + `15` frontend passing tests.
