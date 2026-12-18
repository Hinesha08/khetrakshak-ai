# Running KhetRakshak AI Locally with AWS SAM CLI (Windows)

Follow these steps to run the Python backend inside a local AWS Lambda Docker container using **AWS SAM CLI** and connect the website to it. **No AWS account or AWS credentials are needed.**

## Before you start

Make sure these are installed and ready on your Windows machine:
1. **Docker Desktop** — open it and wait until it says **Engine running**.
2. **AWS SAM CLI** (`sam --version`).
3. **Node.js** (`node --version`) and frontend packages installed (`cd frontend` then `npm install` once).

> **Note on Bedrock / AI explanations:** By default in `template.yaml`, `BEDROCK_MODEL_ID` is empty (`""`). With no model ID or AWS credentials, the Lambda handler returns the safe **Standard explanation** (`"ai": false`) and never crashes or changes the risk color.

---

## Terminal 1 — Build and start the local SAM API

From the repository root (`khetrakshak-ai`), run:

```powershell
sam build
```

Once `Build Succeeded` appears, start the local API Gateway + Lambda emulator:

```powershell
sam local start-api
```

Wait until SAM prints:

```text
Running on http://127.0.0.1:3000 (Press CTRL+C to quit)
```

Keep this terminal window open. The route your frontend calls is:

- `http://127.0.0.1:3000/frost-plan` (`POST`, with CORS enabled for `http://localhost:5173`)

> **Tip:** The very first request after starting SAM pulls/starts the Python 3.13 Lambda Docker container, so that first call can take 10–30 seconds. Later calls are faster.

---

## Terminal 2 — Configure and start the website

1. Copy `frontend/.env.example` to `frontend/.env` (both `.env` and `.env.local` are ignored by git — never commit real `.env` files). Note that `frontend/.env.example` points to `http://localhost:8000` (used by `python backend/local_server.py`); update `frontend/.env` to match `LocalApiEndpoint` in `template.yaml`:

   ```env
   VITE_API_URL=http://127.0.0.1:3000/frost-plan
   ```

   *(If `frontend/.env.local` already exists on your laptop, remember `.env.local` overrides `.env` in Vite—either remove `.env.local` or put `VITE_API_URL=http://127.0.0.1:3000/frost-plan` there instead.)*

2. Start the frontend dev server from the repo root:

   ```powershell
   cd frontend
   npm run dev
   ```

3. Open the URL Vite prints, normally **`http://localhost:5173`**.

---

## Check that Live mode works end to end

1. In the website, switch from **Demo** to **Live** mode using the floating mode pill.
2. Tap **Check my crop**, pick a district (for example **Shimla**), pick **Wheat**, pick **Flowering**, and tap **See tonight's frost plan**.
3. Confirm you see:
   - A real risk color (**Red**, **Yellow**, or **Green**) computed by `frost_plan/handler.py` inside the SAM Lambda container from live Open-Meteo temperatures.
   - The 24-hour **Night Dial**, source links, and forecast updated time in **"Why this result?"**.
   - In the **Explanation** box, the **Standard explanation** label (`"ai": false` when `BEDROCK_MODEL_ID` is unset).
4. Optional offline/error check: press `Ctrl+C` in Terminal 1 to stop `sam local start-api`, then run another check in Live mode. The website must show the calm Grey **"Can't reach the server"** screen with a **Retry** button (never a guessed Green result).

To stop everything when finished, press `Ctrl+C` in both terminals.
