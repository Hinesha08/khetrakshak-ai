# KhetRakshak AI — Backend

Python risk engine, Open-Meteo forecast client, and local API server. No AWS credentials or external Python packages are required to run locally.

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
