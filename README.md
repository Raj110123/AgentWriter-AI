<div align="center">
  <h1>AgentWriter-AI</h1>
  <p><strong>A multi-agent technical blog-writing and publishing studio powered by LangGraph and FastAPI.</strong></p>
  <p>
    <img src="https://img.shields.io/badge/Python-3.11%2B-3776AB?logo=python&logoColor=white" alt="Python 3.11 or newer">
    <img src="https://img.shields.io/badge/LangGraph-agents-1C3C3C" alt="LangGraph">
    <img src="https://img.shields.io/badge/LangChain-1.x-1C3C3C" alt="LangChain">
    <img src="https://img.shields.io/badge/FastAPI-streaming-009688?logo=fastapi&logoColor=white" alt="FastAPI">
    <img src="https://img.shields.io/badge/Pydantic-v2-E92063?logo=pydantic&logoColor=white" alt="Pydantic v2">
    <img src="https://img.shields.io/badge/PostgreSQL-checkpoints-4169E1?logo=postgresql&logoColor=white" alt="PostgreSQL">
    <img src="https://img.shields.io/badge/LLM-Groq%20active-F55036" alt="Groq active">
    <img src="https://img.shields.io/badge/Ollama-adapter%20installed-black?logo=ollama&logoColor=white" alt="Ollama adapter installed, not active">
    <img src="https://img.shields.io/badge/Tavily-web%20research-5B4BDB" alt="Tavily Search">
    <img src="https://img.shields.io/badge/Gemini-image%20generation-4285F4?logo=google&logoColor=white" alt="Gemini image generation">
  </p>
</div>

AgentWriter-AI turns a technical topic into a researched, structured article, streams the writing process live, and exports the finished Markdown.

### Why AgentWriter-AI?

- Routes topics through **closed-book, hybrid, or open-book** workflows, researching when current sources are useful.
- Plans an article and fans its sections out to parallel LangGraph workers with `Send`, then merges them into one draft.
- Streams research, planning, worker, and visual-generation updates over **Server-Sent Events (SSE)** to an editorial publishing studio.

> **Current provider note:** Groq is the LLM provider configured by `backend.py`. The Ollama integration package is present in `requirements.txt`, but `ChatOllama` is not currently wired into the workflow.

## Architecture

```mermaid
flowchart TD
    USER["User topic"] --> API["FastAPI<br/>POST /api/run<br/>create run_id"]
    API --> ROUTER["Router Agent<br/>router_node"]
    ROUTER --> ROUTE{"route_next<br/>needs_research?"}
    ROUTE -->|Yes| RESEARCH["Research Agent<br/>TavilySearchResults"]
    ROUTE -->|No| ORCH["Orchestrator Agent<br/>orchestrator_node"]
    RESEARCH --> EVIDENCE["EvidencePack<br/>deduplicated by URL"]
    EVIDENCE --> ORCH
    ORCH --> FANOUT["fanout<br/>Send(worker, task)"]
    FANOUT --> WORKERS["Parallel Section Workers<br/>worker_node #1..N"]

    subgraph REDUCER["reducer_subgraph"]
        MERGE["merge_content<br/>order and merge sections"]
        DECIDE["decide_images<br/>ImagePlacementPlan"]
        GENERATE["generate_and_place_images<br/>Gemini 2.5 Flash Image"]
        MERGE --> DECIDE --> GENERATE
    end

    WORKERS --> MERGE
    GENERATE --> FINAL["State.final<br/>clean final Markdown"]
    FINAL --> SAVE["outputs/&lt;run_id&gt;/blog.md<br/>downloadable Markdown"]
    FINAL --> SSE["FastAPI SSE<br/>final event + download_url"]
    API -. "thread_id = run_id" .-> CHECKPOINT["PostgresSaver<br/>PostgreSQL checkpoint"]
    ROUTER -. "routing and stage updates" .-> SSE
    RESEARCH -. "sources and stage updates" .-> SSE
    ORCH -. "plan and stage updates" .-> SSE
    WORKERS -. "section_complete updates" .-> SSE
    GENERATE -. "substage updates" .-> SSE
    SSE --> BROWSER["Editorial Studio"]

    classDef agent fill:#FAFAFA,stroke:#E6E6E6,color:#242424
    classDef output fill:#EAF5E9,stroke:#1A8917,color:#242424
    class ROUTER,RESEARCH,ORCH,WORKERS,MERGE,DECIDE,GENERATE agent
    class FINAL,SAVE,SSE output
```

### Stage-by-stage execution

| Stage | Reads from `State` | Writes to `State` / stream |
|---|---|---|
| **Router — `router_node`** | User `topic` | Chooses `mode`, `needs_research`, and search `queries`. |
| **Conditional routing — `route_next`** | `needs_research` | Sends research-required topics to the research node; otherwise goes directly to the orchestrator. |
| **Research — `research_node`** | Search queries and topic | Runs Tavily search, normalizes results, deduplicates evidence by URL, and writes `evidence` as an `EvidencePack`. |
| **Orchestrator — `orchestrator_node`** | Topic, selected mode, and available evidence | Writes the article `plan`, including title, audience, tone, and ordered writing tasks. |
| **Section workers — `fanout` / `worker_node`** | One planned task plus shared topic, mode, and evidence context | LangGraph `Send` dispatches a worker for each task; each writes its completed section. Runtime concurrency is capped at two tasks per run. |
| **Reducer — `reducer_subgraph`** | Planned sections and image requirements | `merge_content` orders and combines the sections; `decide_images` creates an `ImagePlacementPlan`; `generate_and_place_images` inserts generated image references and writes the final Markdown. |
| **FastAPI run stream** | Graph updates and the final state | Emits typed SSE events as work progresses, saves `outputs/<run_id>/blog.md`, then emits the `final` and `done` events. The graph checkpoint is keyed by the same run ID. |

## Technology stack

| Layer | Libraries and models | Role |
|---|---|---|
| Orchestration & agents | LangGraph, LangChain | Stateful graph, conditional routing, structured model output, `Send`-based worker fan-out, and reducer subgraph. |
| LLM provider | `ChatGroq` (`langchain-groq`), `openai/gpt-oss-20b` | Active chat model for routing, planning, and section writing. |
| Optional local-model adapter | `langchain-ollama` | Dependency is installed, but no `ChatOllama` client is currently configured in `backend.py`. |
| Web research | `TavilySearchResults` (`langchain-community`) | Searches the web when the router selects a research-enabled path. |
| Visual generation | `google-genai`, `gemini-2.5-flash-image` | Generates planned article images. |
| State & persistence | PostgreSQL, `psycopg`, `PostgresSaver` | Persists LangGraph checkpoints per run using `thread_id=run_id`. |
| Backend & streaming | FastAPI, Uvicorn, `StreamingResponse`, SSE, Jinja2 | Serves the UI and API, streams progress, and renders the HTML template. |
| Frontend studio | `marked.js`, `highlight.js`, DOMPurify, Lora, Inter, JetBrains Mono | Renders and sanitizes Markdown, highlights code, and provides editorial and agent-studio styling. These browser assets/fonts are loaded from CDNs in the template. |
| Data validation | Pydantic v2 | Validates router, evidence, article-plan, task, and image-planning data. |

## Resilience and output handling

- **Structured output:** Pydantic schemas validate model responses. `mode="before"` validators normalize selected fields in `Task`, `Plan`, `RouterDecision`, `EvidencePack`, and `ImagePlacementPlan`; task IDs in the `tN` form are normalized to integers. `ImageSpec` uses explicit `Literal` constraints for image size and quality rather than a before-validator.
- **Non-blocking image fallback:** Missing Google credentials or image API/quota failures are logged on the server. Failed or unmatched image placeholders are stripped, and excess blank lines are collapsed so an image failure does not add traceback or error text to the article.
- **Per-run checkpointing:** Each API run gets a unique `run_id`, reused as LangGraph's `thread_id` with `PostgresSaver`. The backend adds `sslmode=require` to `DATABASE_URL` when it is not already specified.
- **Predictable Markdown download:** The FastAPI app writes the sanitized result to `outputs/<run_id>/blog.md`, served by the run-specific download route. The workflow also writes a title-named Markdown copy in its working directory.

## Quickstart

### 1. Clone the repository and create an environment

```bash
git clone https://github.com/Raj110123/AgentWriter-AI.git
cd AgentWriter-AI

conda create -n agentwriter python=3.11 -y
conda activate agentwriter
```

Alternatively, create and activate a Python 3.11 virtual environment using your platform's standard `venv` commands.

### 2. Install dependencies

```bash
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
```

### 3. Configure local environment variables

Create a `.env` file in the project root. There is currently no committed `.env.example`.

```dotenv
DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/DATABASE
GROQ_API_KEY=your_groq_api_key
TAVILY_API_KEY=your_tavily_api_key
GOOGLE_API_KEY=your_google_api_key
```

- `DATABASE_URL` and `GROQ_API_KEY` are required for the current app configuration and must be available when the backend starts.
- `TAVILY_API_KEY` is needed for runs routed to web research.
- `GOOGLE_API_KEY` is optional; image generation can fail gracefully and the article will still be returned without the failed images.
- Keep `.env` local. It is ignored by `.gitignore`; do not commit credentials.
- Although the Ollama adapter package is installed, local Ollama is not a selectable provider in the current workflow. The app presently initializes `ChatGroq` and requires `GROQ_API_KEY`.

Make sure the PostgreSQL database is reachable before starting the server; the graph checkpointer is initialized during app startup.

### 4. Start the server

Either command starts the app on `http://127.0.0.1:8000`:

```bash
python app.py
```

Or:

```bash
python -m uvicorn app:app --reload --host 127.0.0.1 --port 8000
```

Open [http://127.0.0.1:8000](http://127.0.0.1:8000) in your browser.

## HTTP API

| Method | Route | Description |
|---|---|---|
| `GET` | `/` | Serves the editorial studio. |
| `POST` | `/api/run` | Starts a generation run and returns an SSE stream. Request JSON: `{"topic":"How database indexes work"}`. |
| `GET` | `/api/runs/{run_id}/download` | Downloads the run's `blog.md` Markdown export. |
| `GET` | `/api/health` | Returns service/workflow health status. |
| `GET` | `/images/{filename}` | Serves generated image assets used by the article. |

The SSE stream carries JSON `data:` events, including `run_started`, `stage`, `routing`, `research_complete`, `plan`, `section_complete`, `images_planned`, `substage`, `final`, `done`, and `error`.

## Repository layout

```text
AgentWriter-AI/
├── README.md
├── app.py
├── backend.py
├── requirements.txt
├── templates/
│   └── index.html
├── static/
│   ├── css/
│   │   └── style.css
│   └── js/
│       └── app.js
├── images/                  # Generated images served at /images/...
└── outputs/                 # Per-run exports: <run_id>/blog.md
```

`images/` and `outputs/` are runtime data directories. Generated Markdown may also be written to the backend's working directory. Keep generated content and credentials out of source control unless you intend to publish them.
