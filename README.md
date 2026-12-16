<div align="center">
  <h1>AgentWriter-AI</h1>
  <p><strong>Turn a technical topic into a researched, illustrated article—and watch the agents write it.</strong></p>
  <p>
    <img src="https://img.shields.io/badge/Python-3.11%2B-3776AB?logo=python&logoColor=white" alt="Python 3.11+">
    <img src="https://img.shields.io/badge/LangGraph-multi--agent-1C3C3C" alt="LangGraph">
    <img src="https://img.shields.io/badge/FastAPI-SSE-009688?logo=fastapi&logoColor=white" alt="FastAPI">
    <img src="https://img.shields.io/badge/PostgreSQL-checkpointing-4169E1?logo=postgresql&logoColor=white" alt="PostgreSQL">
  </p>
  <p>
    <a href="#quick-start">Quick start</a> ·
    <a href="#how-it-works">How it works</a> ·
    <a href="#api">API</a>
  </p>
</div>

AgentWriter-AI is a technical writing studio built with **LangGraph** and **FastAPI**. Enter a topic and the workflow routes it to research when needed, plans an article, writes its sections with worker agents, and assembles the result as clean Markdown. A live studio streams the plan and agent progress while the story is being written.

## What you can do

- **Write with a visible process.** Follow routing, research, planning, parallel section writing, and article assembly in the studio.
- **Research when it matters.** The router selects closed-book, hybrid, or open-book mode; research-enabled runs gather sources with Tavily.
- **Build structured articles.** The orchestrator creates a section plan, then LangGraph `Send` dispatches writing tasks to workers (up to two run concurrently).
- **Add visuals, optionally.** Gemini can generate article images. If image generation is unavailable or fails, the article still completes without broken image placeholders.
- **Keep the result.** Read the finished article in the browser, copy its Markdown, or download it for editing and publishing.

## Quick start

### Prerequisites

- Python 3.11+
- A reachable PostgreSQL database
- A Groq API key
- A Tavily API key for research-enabled runs
- A Google API key for generated images (optional)

### 1. Get the code and install dependencies

```bash
git clone https://github.com/Raj110123/AgentWriter-AI.git
cd AgentWriter-AI

conda create -n agentwriter python=3.11 -y
conda activate agentwriter
python -m pip install -r requirements.txt
```

### 2. Add configuration

Create a `.env` file in the project root:

```dotenv
DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/DATABASE
GROQ_API_KEY=your_groq_api_key
TAVILY_API_KEY=your_tavily_api_key
GOOGLE_API_KEY=your_google_api_key
```

`DATABASE_URL` and `GROQ_API_KEY` are required to start the current workflow. Set `TAVILY_API_KEY` for runs that use web research. `GOOGLE_API_KEY` is optional; without it, image generation is skipped gracefully. The app adds `sslmode=require` to the database URL when needed. Keep `.env` private; it is ignored by Git.

> **Model configuration:** The backend currently uses Groq's `openai/gpt-oss-20b` through `ChatGroq`. The `langchain-ollama` package is installed, but an Ollama provider is not wired into the workflow.

### 3. Run the app

```bash
python app.py
```

Then open **[http://127.0.0.1:8000](http://127.0.0.1:8000)**.

Alternatively:

```bash
python -m uvicorn app:app --reload --host 127.0.0.1 --port 8000
```

## How it works

```mermaid
flowchart TD
    TOPIC["Topic"] --> API["FastAPI<br/>POST /api/run"]
    API --> ROUTER["Router"]
    ROUTER --> DECISION{"Research needed?"}
    DECISION -->|Yes| RESEARCH["Tavily research"]
    DECISION -->|No| PLAN["Orchestrator creates article plan"]
    RESEARCH --> PLAN
    PLAN --> FANOUT["LangGraph Send fan-out"]
    FANOUT --> WORKERS["Section-writing workers"]
    WORKERS --> MERGE["Merge sections"]
    MERGE --> IMAGES["Plan and generate optional images"]
    IMAGES --> FINAL["Clean final Markdown"]
    FINAL --> SAVE["Save outputs/<run_id>/blog.md"]
    FINAL --> STREAM["Stream final result to the UI"]
    ROUTER -. progress .-> STREAM
    RESEARCH -. sources .-> STREAM
    PLAN -. outline .-> STREAM
    WORKERS -. completed sections .-> STREAM
    STREAM --> UI["Editorial studio"]
    API -. "thread_id = run_id" .-> DB["PostgreSQL<br/>PostgresSaver"]
```

1. **Route:** The router inspects the topic and chooses a research mode.
2. **Research (when selected):** Tavily search results are collected into deduplicated evidence.
3. **Plan:** The orchestrator produces the title, audience, tone, and ordered section tasks.
4. **Write:** Worker agents write the planned sections; the UI displays each completed section as it arrives.
5. **Assemble:** The reducer merges the sections, plans useful images, and generates them when configured.
6. **Publish:** FastAPI streams progress over SSE, checkpoints the run in PostgreSQL, and saves the final Markdown for download.

Each run receives a unique ID used as its LangGraph checkpoint `thread_id` and as the directory name for its Markdown export.

## Configuration and technology

| Purpose | Implementation |
|---|---|
| Agent workflow | LangGraph `StateGraph`, conditional routing, `Send` workers, and a reducer subgraph |
| Writing model | `ChatGroq` with `openai/gpt-oss-20b` |
| Web research | LangChain `TavilySearchResults` |
| Image generation | `google-genai` with `gemini-2.5-flash-image` |
| Checkpoints | PostgreSQL with LangGraph `PostgresSaver` and `psycopg` |
| Server and UI | FastAPI, Uvicorn, SSE, Jinja2, and a responsive HTML/CSS/JavaScript studio |
| Markdown display | CDN-loaded `marked.js`, DOMPurify, and `highlight.js` |

Pydantic v2 validates the structured plans, tasks, routing decisions, evidence, and image plans. Image failures and leftover image placeholders are cleaned from the Markdown before it is sent to the browser or saved.

## API

| Method | Route | Description |
|---|---|---|
| `GET` | `/` | Opens the writing studio. |
| `POST` | `/api/run` | Starts a run and returns an SSE stream. Send JSON such as `{"topic":"How database indexes work"}`. |
| `GET` | `/api/runs/{run_id}/download` | Downloads the run's Markdown file. |
| `GET` | `/api/health` | Reports whether the app and workflow are loaded. |
| `GET` | `/images/{filename}` | Serves generated article images. |

The SSE stream includes events for routing, research, the plan, completed sections, image generation, the final Markdown, and errors.

## Project layout

```text
AgentWriter-AI/
├── app.py                  # FastAPI app, SSE stream, downloads
├── backend.py              # LangGraph workflow and agent nodes
├── requirements.txt
├── templates/
│   └── index.html
├── static/
│   ├── css/style.css
│   └── js/app.js
├── images/                 # Generated images served by the app
└── outputs/
    └── <run_id>/blog.md    # Final Markdown export
```

The backend also writes a title-named Markdown copy to its working directory. Generated output is runtime data; review it before committing or publishing.
