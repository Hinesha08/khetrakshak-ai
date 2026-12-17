# KhetRakshak AI

**Tonight's frost plan, in your language, for your crop.**

Built for **Winter Hacks 2026** on **AWS**.

## Problem
Farmers lose crops to frost, cold waves and sudden temperature drops. A normal weather app says "3°C tonight" but does not explain what that means for a specific crop at a specific growth stage, or what to do about it.

## Solution
KhetRakshak AI turns the hourly forecast into a crop-specific, stage-specific action plan in English, Hindi and Marathi.

**Code decides the risk. AI only explains.** Risk (Red / Yellow / Green) comes from sourced crop thresholds, not from an AI guess. If data is missing, the app shows Grey ("Can't assess") instead of guessing.

## Crops and data confidence

| Crop | Level | Rule type |
|---|---|---|
| Wheat | A | Stage thresholds, about 2-hour duration |
| Apple | A | Stage thresholds (10% / 90% bud kill) |
| Citrus | A- | Duration by plant part |
| Sugarcane | A- | Severity ladder |
| Potato | B+ | ICAR duration rule |
| Mango | B | General guidance (optional) |

Coming soon (shown as Grey): tomato, banana, mustard, chickpea, rice, jowar, pea, barley.

> All threshold values are **reference values** from published research and extension sources, mostly from outside India. They are **pending validation** for Indian varieties. Every number is stored with its source in `data/crop_thresholds.json`.

## Features
- Language picker: English, Hindi, Marathi
- Crop and growth-stage setup (manual, simple questions, optional photo suggestion the farmer confirms)
- Tonight's Frost Plan: Red / Yellow / Green badge, danger hours, action timeline
- "Why this result?" box: forecast minimum, danger hours, stage, threshold used, source, forecast time
- Grey "insufficient data" state
- Prevention cost estimate from the farmer's own inputs (savings shown only as uncertain)
- Kisan Pathshala: short learning lessons

## Architecture (AWS)
- **AWS Amplify**: hosts the website
- **API Gateway / Lambda**: backend and risk engine
- **Amazon Bedrock**: explains the result in the chosen language (facts come from the risk engine)
- **S3 / DynamoDB**: crop data and lessons
- **EventBridge + SNS** (optional): evening SMS alerts

Flow: farmer picks crop, stage and location -> Lambda fetches hourly forecast -> code checks crop thresholds -> Bedrock explains -> result shown.

## Repository layout
```
frontend/   website pages, components, language files (en / hi / mr)
backend/    Lambda code, risk engine, tests
data/       crop thresholds (with sources), lessons
docs/       plan, sources, architecture, report, screenshots
demo/       sample cold-night scenarios for Demo Mode
```

## Limitations (honest)
- Thresholds are reference values, mostly non-Indian, pending local validation
- Forecast is for the area, not the exact field
- Photo-based stage suggestions (if enabled) are estimates and must be confirmed by the farmer
- Guidance only. For serious crop problems contact your local Krishi Vigyan Kendra

## Live demo
_Link to be added after deployment._

## How to run locally
_To be added._

## Team
_Add team names here._
