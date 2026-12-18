# Deploying KhetRakshak AI Backend to AWS Lambda

This guide explains how to deploy the backend zip (`dist/frost_plan_lambda.zip`) to AWS Lambda and connect Amazon Bedrock for plain-language farmer explanations.

> **Important:** `boto3` is already built into the AWS Lambda Python 3.12 runtime, so it is **not** included inside `dist/frost_plan_lambda.zip`. Never put AWS keys in code or environment variables.

---

## 1. Create and configure the Lambda function

1. Open the **AWS Lambda** console in **Mumbai (`ap-south-1`)**.
2. Choose **Create function** -> **Author from scratch**:
   - **Runtime**: `Python 3.12`
   - **Handler** (under **Runtime settings**): `frost_plan.handler.lambda_handler`
3. Upload `dist/frost_plan_lambda.zip` (built locally with `python backend/build_lambda.py`).
4. Go to **Configuration** -> **General configuration** -> **Edit**:
   - **Memory**: `256 MB`
   - **Timeout**: `15 seconds` (gives room for the 8-second Open-Meteo timeout plus Bedrock)

---

## 2. Set Environment Variables in Lambda

1. In your Lambda function, open the **Configuration** tab.
2. In the left menu, click **Environment variables** -> **Edit** -> **Add environment variable**.
3. Add **`BEDROCK_MODEL_ID`** with your chosen Bedrock model or inference profile ID (for example `apac.amazon.nova-lite-v1:0`).
4. Optional CORS variables (pick **one** place for CORS so you never get duplicate `Access-Control-Allow-Origin` headers):
   - If the Lambda **Function URL** handles CORS, set `HANDLER_ADDS_CORS` = `false`.
   - If the Python handler adds CORS, leave `HANDLER_ADDS_CORS` = `true` (default) and set `ALLOWED_ORIGIN` = your Amplify website URL.
5. Click **Save**.

> **Do NOT add `AWS_REGION` as an environment variable:** AWS Lambda reserves `AWS_REGION` and sets it automatically from the function's deployment region (such as `ap-south-1`). Attempting to add `AWS_REGION` manually in Lambda Environment variables is rejected by AWS. Our code reads `AWS_REGION` automatically and defaults to `ap-south-1`.

---

## 3. Attach a minimal IAM policy to the Lambda role

Do **not** use `"Resource": "*"`. Restrict the Lambda execution role to only `bedrock:InvokeModel` and `bedrock:Converse` on the exact model or inference profile ARN in `ap-south-1`:

1. Go to **Configuration** -> **Permissions** and click the **Role name** to open IAM.
2. Click **Add permissions** -> **Create inline policy** -> **JSON**, and paste (replacing `<ACCOUNT_ID>` and the model/profile ID with yours):

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "AllowBedrockConverseForFrostPlan",
      "Effect": "Allow",
      "Action": [
        "bedrock:InvokeModel",
        "bedrock:Converse"
      ],
      "Resource": [
        "arn:aws:bedrock:ap-south-1:<ACCOUNT_ID>:inference-profile/apac.amazon.nova-lite-v1:0",
        "arn:aws:bedrock:*::foundation-model/amazon.nova-lite-v1:0"
      ]
    }
  ]
}
```

> If you use a single foundation model directly in `ap-south-1` instead of an APAC cross-region inference profile, keep only that model's ARN:
> `arn:aws:bedrock:ap-south-1::foundation-model/<model-id>`.

---

## 4. Verify the model ID / inference profile in `ap-south-1`

- **In the AWS Console**: Switch the top-right region to **Asia Pacific (Mumbai) `ap-south-1`**, open **Amazon Bedrock**, and check **Cross-region inference** / **Model catalog** to confirm the exact ID (`apac.amazon.nova-lite-v1:0` or your chosen model) is available in `ap-south-1`.
- **With AWS CLI** (optional, using your local profile):
  ```powershell
  aws bedrock list-inference-profiles --region ap-south-1 --query "inferenceProfileSummaries[].inferenceProfileId"
  aws bedrock list-foundation-models --region ap-south-1 --query "modelSummaries[].modelId"
  ```

---

## 5. Troubleshooting CloudWatch Logs if `"ai"` is `false`

Open **Monitor** -> **View CloudWatch logs** in Lambda and check the latest log stream for `[WARNING]` lines from `frost_plan.explain`:

- **`BEDROCK_MODEL_ID` is empty**: The handler intentionally falls back to the code template without calling Bedrock.
- **`AccessDeniedException`**: The Lambda execution role is missing `bedrock:Converse` / `bedrock:InvokeModel` on the exact inference profile or foundation-model ARN.
- **`ValidationException` ("model identifier is invalid" / "on-demand throughput isn't supported")**: You used a foundation model ID that requires an inference profile ID (`apac.amazon...`), or the model is not available in `ap-south-1`.
- **`ReadTimeoutError` or `ThrottlingException`**: Bedrock took longer than 8 seconds or was throttled; the code safely returned the template instead of crashing.
- **No Bedrock log at all when `status` is `"grey"`**: Expected—Grey results skip Bedrock by design.
