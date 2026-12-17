# KhetRakshak AI - Project Plan

**Tagline:** Tonight's frost plan, in your language, for your crop.

## Must-have
1. Language picker (English / Hindi / Marathi)
2. Crop and stage setup (location via GPS or district list)
3. Risk engine in code using sourced thresholds, with tests
4. Frost Plan page with Red / Yellow / Green and "Why this result?"
5. Grey "Can't assess" state for missing or failed data
6. Bedrock explanation in the chosen language (facts come from the engine)
7. Deployed public link on AWS

## Should-have
- Kisan Pathshala (3-4 short lessons with sources)
- Prevention cost estimate from the farmer's own inputs
- README and project report

## If time allows
- Photo stage suggestion (farmer must confirm)
- Voice (Hindi/English; check Marathi support first)
- SMS alerts (EventBridge + SNS)
- Guide video, Ask Pathshala

Cut in this order if time runs short: Ask Pathshala, guide video, SMS alerts, voice, photo.

## Risk logic
- Red: forecast meets or goes below the crop rule for the required duration
- Yellow: within 2 C of the rule, or below it for too short a time
- Green: comfortably above
- Grey: missing crop, stage, location, or forecast (never force a color)

## Backend flow
Website (Amplify) -> API Gateway -> Lambda -> weather API forecast -> threshold check (code) -> Bedrock explanation -> result.

## Trust rules
- Risk comes from sourced data and code, never from the AI
- Show the source and forecast time on every result
- Forecast is for the area, not the exact field
- Missing data gives Grey
- Savings shown only when defensible
- Native speaker checks Hindi and Marathi key phrases
- Label thresholds "reference values, pending local validation"

## Demo
Public link, Demo Mode with clearly labeled sample cold-night scenarios, backup video and screenshots.
Show the same night giving different results by stage, location and duration, plus the Grey state.
