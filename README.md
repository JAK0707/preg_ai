# PREG AI

PREG AI is a multimodal electrohysterography (EHG) research platform for exploring uterine signal monitoring and pregnancy risk assessment. It combines a web dashboard for signal review and session analysis with a FastAPI service for signal processing and prediction workflows.

## Features

- **Monitoring dashboard** for reviewing signal activity and session status.
- **EHG signal analysis** with waveform views, signal quality information, and extracted features.
- **Risk assessment views** for examining prediction outputs and the information associated with them.
- **Research tools** for signal exploration, session comparison, and model information.
- **Reports and patient views** to organize session-level information.
- **Responsive interface** with role-based navigation and light and dark themes.
- **REST API** for health status, latest signal data, and prediction results, with interactive API documentation.

## Technology

| Component | Stack |
|---|---|
| Web application | React 18, TypeScript, Vite, React Router |
| Visualization | Recharts, Three.js |
| API | Python, FastAPI, Pydantic |
| Signal processing | NumPy, SciPy, scikit-learn |
| Shared simulation state | Redis (optional for local, single-process development) |

## Project structure

```text
preg_ai/
├── backend/          # FastAPI application, API routes, services, and signal processing
├── frontend/         # React dashboard and visualization components
└── ml/               # Machine-learning workspace
```

## Getting started

### Prerequisites

- Node.js and npm
- Python 3.10 or newer and pip
- Redis for shared simulation state across backend processes (optional for local development)

### Start the API

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
uvicorn app.main:app --reload
```

The API runs at `http://localhost:8000`. Open `http://localhost:8000/docs` for interactive API documentation.

### Start the web application

In a second terminal:

```powershell
cd frontend
npm install
npm run dev
```

Open the local URL printed by Vite, usually `http://localhost:5173`.

The frontend is configured to use its local data service by default. To point it at the API, copy `frontend/.env.example` to `frontend/.env`, set the API URL and disable the local data service:

```dotenv
VITE_API_BASE_URL=http://localhost:8000/api
VITE_ENABLE_MOCK_API=false
```

Restart Vite after changing environment variables.

## API endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/` | API service status |
| `GET` | `/api/health` | Health check |
| `GET` | `/api/signals/latest` | Retrieve the latest EHG signal |
| `GET` | `/api/predictions/latest` | Retrieve a prediction and its extracted features |
| `POST` | `/api/demo/auth/login` | Authenticate with the remote simulation service |
| `GET` | `/api/demo/session` | Retrieve the current simulation session |
| `POST` | `/api/demo/session` | Initialize a simulation session |
| `POST` | `/api/demo/start` | Start signal generation |
| `POST` | `/api/demo/stop` | Stop signal generation |
| `WS` | `/api/demo/stream` | Receive simulation updates over WebSocket |

## Development

From `frontend/`:

```powershell
npm run dev      # Start the development server
npm run build    # Type-check and build the production bundle
npm run preview  # Preview the production bundle
npm run lint     # Run ESLint
```

The backend can be run with `uvicorn app.main:app --reload` from `backend/`. Configure `REDIS_URL` to use Redis-backed shared simulation state. In production-like environments, configure the required Redis connection and a private `DEMO_TOKEN_SECRET` in the deployment environment.

## Scope

PREG AI is a research and software development platform. Prediction outputs and signal data should be interpreted within the context of the configured data source and model. This project does not provide a clinical diagnosis or replace professional medical judgment.
