# preg_ai

## Remote demo simulation deployment

The dedicated account is `demo@pregai.demo`, with password `demo1234` unless `DEMO_ACCOUNT_PASSWORD` is set. It uses an isolated empty dashboard and demo-only session endpoints. Hardware endpoints and other account sessions remain separate.

### Render FastAPI service

Create a Redis service and a web service. Set the web service root directory to `backend`.

Build command:

```sh
pip install -r requirements.txt
```

Start command:

```sh
uvicorn app.main:app --host 0.0.0.0 --port $PORT
```

Set these Render environment variables:

| Variable | Value |
| --- | --- |
| `REDIS_URL` | Render Redis **internal** connection URL; use the same Redis instance for every backend instance |
| `DEMO_TOKEN_SECRET` | At least 32 random characters, identical across backend instances |
| `DEMO_ACCOUNT_PASSWORD` | Optional; defaults to `demo1234` |
| `ENVIRONMENT` | `production` |

`PORT` is supplied by Render. If Redis is missing or unavailable, demo endpoints return 503 or the WebSocket closes with retryable code 1013; the FastAPI process and existing hardware endpoints remain available. The generator retries Redis failures with backoff. In local development without `REDIS_URL`, state is in memory and supports one backend process only.

### Vercel frontend

Set the Vercel project root directory to `frontend`. Build command: `npm run build`. Output directory: `dist`. `frontend/vercel.json` routes client-side paths back to the Vite entry page.

Set these Vercel environment variables for Preview and Production, then redeploy because Vite embeds them at build time:

| Variable | Value |
| --- | --- |
| `VITE_API_BASE_URL` | `https://<your-render-service>.onrender.com/api` |
| `VITE_ENABLE_MOCK_API` | `true` (other existing demo accounts continue to use the mock service; the dedicated account uses FastAPI) |
| `VITE_ENABLE_REALTIME` | `true` |

The evaluator initializes from Monitoring with **Start session**, which creates an idle session and no readings. Any authorized demo device can press the red **START SIMULATION** navbar button to start the shared backend generator; the button stops it while active. Clients subscribe to the same Redis pub/sub stream and recover recent readings from Redis after reconnecting. The code path is designed for that shared behavior, but cross-device delivery still needs to be verified against a live Redis deployment with two independent clients.
