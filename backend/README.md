# KhetRakshak AI — Backend

Python risk engine, Open-Meteo forecast client, and local API server. No AWS credentials or external Python packages are required (standard library only).

## Start the local backend server

From the repository root:

```powershell
python backend/local_server.py
```

It listens on **http://localhost:8000** and forwards `POST` and `OPTIONS` requests to `lambda_handler` in `backend/frost_plan/handler.py`.

## Run a quick CLI test (no server needed)

```powershell
python backend/run_local.py --lat 18.52 --lon 73.86 --crop wheat --stage flowering
```

## Run all backend tests

```powershell
python -m unittest discover -s backend/tests -v
```

## Deploy to Lambda

Build the deployment package from the repository root:

```powershell
python backend/build_lambda.py
```

- **Zip file**: `dist/frost_plan_lambda.zip` (contains `frost_plan/` and `data/crop_thresholds.json`, with no tests or `__pycache__`)
- **Handler**: `frost_plan.handler.lambda_handler`
- **Runtime**: `Python 3.12`
- **Timeout**: `15 seconds` (Open-Meteo HTTP timeout is `8 seconds`)
- **Memory**: `256 MB`
- **Environment variables**:
  - `ALLOWED_ORIGIN`: your website origin (for example your Amplify URL) when the handler sets CORS headers
  - `HANDLER_ADDS_CORS`: `"true"` (default) so the handler adds CORS headers; set to `"false"` if you enable CORS on the Lambda Function URL itself (avoid duplicate `Access-Control-Allow-Origin` headers)
  - `CROP_DATA_PATH`: optional override path; leave unset to use `data/crop_thresholds.json` inside the zip
  - `BEDROCK_MODEL_ID`: Amazon Bedrock model ID (for example `apac.amazon.nova-lite-v1:0`). If unset, the handler returns a code template explanation (`"ai": false`)
  - `AWS_REGION`: AWS region for Bedrock Runtime (defaults to `ap-south-1`; automatically provided inside Lambda)
