<div align="center">

<picture>
  <img src="docs/hero.svg" alt="CriticAI — Multi-Agent LLM Evaluation System" width="100%" />
</picture>

<br /><br />

[![Live App](https://img.shields.io/badge/LIVE_APP-critic--ai--application.vercel.app-7C3AED?style=for-the-badge&logo=vercel&logoColor=white)](https://critic-ai-application.vercel.app)
[![API Docs](https://img.shields.io/badge/API_DOCS-criticai--backend.onrender.com-10B981?style=for-the-badge&logo=render&logoColor=white)](https://criticai-backend.onrender.com/docs)
[![License](https://img.shields.io/badge/LICENSE-MIT-1E293B?style=for-the-badge)](LICENSE)
[![Python](https://img.shields.io/badge/PYTHON-3.11+-1E293B?style=for-the-badge&logo=python&logoColor=3776AB)](https://www.python.org/)
[![React](https://img.shields.io/badge/REACT-18+-1E293B?style=for-the-badge&logo=react&logoColor=61DAFB)](https://react.dev/)

<p align="center">
  <a href="https://critic-ai-application.vercel.app"><strong>Launch App</strong></a>
  &nbsp;·&nbsp;
  <a href="https://criticai-backend.onrender.com/docs"><strong>API Reference</strong></a>
  &nbsp;·&nbsp;
  <a href="#architecture"><strong>Architecture</strong></a>
  &nbsp;·&nbsp;
  <a href="#quick-start"><strong>Quick Start</strong></a>
  &nbsp;·&nbsp;
  <a href="https://github.com/ITSYOURAHLAWAT/CriticAI/issues"><strong>Issues</strong></a>
</p>

</div>

---

<div align="center">
  <img src="docs/preview.png" alt="CriticAI Dashboard Preview" width="100%" />
  <br />
  <sub>Real-time evaluation dashboard with SSE streaming, pass-rate analytics, red-teaming, and model cards.</sub>
</div>

---

## Why CriticAI?

Most LLM evaluation tools require paid SaaS seats or manual scripts. **CriticAI** gives you an autonomous, multi-agent evaluation studio that runs end-to-end on free-tier infrastructure.

<table>
  <tr>
    <td width="33%" valign="top">
      <h3>🤖 Multi-Agent Graph</h3>
      <p>LangGraph orchestrates specialized agents for test generation, adversarial red-teaming, scoring, benchmarking, and reporting.</p>
    </td>
    <td width="33%" valign="top">
      <h3>⚡ Live SSE Streaming</h3>
      <p>Watch evaluations execute stage-by-stage in real time over Server-Sent Events without polling.</p>
    </td>
    <td width="33%" valign="top">
      <h3>💸 Zero-Cost Stack</h3>
      <p>Built for free-tier LLM providers (Groq, Google Gemini, local Ollama) and hosted free on Vercel + Render.</p>
    </td>
  </tr>
  <tr>
    <td width="33%" valign="top">
      <h3>⚔️ A/B & Regression</h3>
      <p>Compare models head-to-head, detect score regressions automatically, and track historical trends.</p>
    </td>
    <td width="33%" valign="top">
      <h3>🛡️ Red-Team Mode</h3>
      <p>Probe models with adversarial prompts to surface safety, hallucination, and instruction-following gaps.</p>
    </td>
    <td width="33%" valign="top">
      <h3>📊 Model Cards & Costs</h3>
      <p>Generate structured model cards, inspect token usage, and queue batch runs from one command-palette UI.</p>
    </td>
  </tr>
</table>

---

## Recruiter demo

Open `/demo` or choose **Demo Mode** in the top bar. The agent workflow, [RAG Studio](frontend/src/demo/rag.json) and [Prompt Optimizer](frontend/src/demo/optimizer.json) replay saved Groq GPT-OSS 20B responses to fictional inputs. Direct links are `/demo/debate`, `/demo/rag` and `/demo/optimizer`. Playback runs locally in the frontend without backend services or keys. Playback timing is compressed. Per-node latency reflects the original run, including retries. Use **Exit demo** to return to live mode.

## Three-minute demo

Start the backend and frontend using [Quick Start](#quick-start). Install the backend requirements including `pypdf`. Set `GROQ_API_KEY` on the server for both studios and `GEMINI_API_KEY` for the debate.

1. **RAG Evaluation Studio** (`/rag`). Choose **Load example** and **Evaluate document**. Inspect highlighted quotes, then ask a question the handbook cannot answer. PDF, TXT and Markdown uploads support up to 5 MB, 60 PDF pages and roughly 16,000 words. PDFs need selectable text.
2. **Automatic Prompt Optimizer** (`/optimizer`). Load the example and run **Optimize prompt**. Compare answers side by side, inspect each rating and copy the revision. Both variants use the same example. A randomized blind comparison can favor either version.
3. **Debate Panel** (`/debate`). Load a pitch, start the panel and select nodes in the workflow to inspect live progress. Three independent reviews feed a consensus check. Disagreement above 50 triggers cross-debate before the judge.

Gemini starts each debate. On a Gemini quota or rate limit (429), or a high-demand overload (503), the affected node retries on Groq GPT-OSS 20B using `GROQ_API_KEY`. Subsequent steps in that debate use Groq. Previously completed work stays intact. The submission, guidance and relevant debate context can be sent to both providers. Inspect the workflow nodes, telemetry or exported Markdown for per-step attribution. Missing credentials and unrelated errors remain visible.

The studios stream progress over SSE from `POST /api/studio/rag` (multipart document and optional question) and `POST /api/studio/optimize` (JSON prompt and optional example). Retrieval uses cached Chroma MiniLM embeddings when available and local TF-IDF otherwise. Sampled passages, retrieved text, questions, prompts and answers may go to Groq GPT-OSS 20B. Use non-sensitive demo data. The UI shows model estimates. A highlighted quote confirms a text match. Check whether it supports the answer.

## Live Deployment

| Surface | URL | Platform |
|---|---|---|
| **Web Studio** | [critic-ai-application.vercel.app](https://critic-ai-application.vercel.app) | Vercel |
| **Backend API** | [criticai-backend.onrender.com](https://criticai-backend.onrender.com) | Render |
| **OpenAPI Docs** | [criticai-backend.onrender.com/docs](https://criticai-backend.onrender.com/docs) | Render |

> [!NOTE]
> The backend runs on Render's free tier, which spins down after 15 minutes of inactivity. On a cold start, the frontend automatically retries health checks for up to 120 seconds while Render wakes the instance.

---

## Architecture

```mermaid
flowchart LR
    UI["React 18 + Vite Studio<br/>(Vercel)"] <-->|"REST + SSE Stream"| API["FastAPI Server<br/>(api/main.py · Render)"]
    API --> ORCH["CriticAIOrchestrator<br/>(orchestrator/graph.py)"]

    subgraph Agents["LangGraph Agent Pipeline"]
        direction TB
        TG["TestGeneratorAgent"] --> RT["RedTeamAgent"]
        RT --> EV["EvaluatorAgent"]
        EV --> BM["BenchmarkAgent"]
        BM --> DT["DetectorAgent"]
        DT --> RP["ReporterAgent"]
    end

    ORCH --> Agents
    Agents --> LLM["LLM Providers<br/>Groq · Gemini · Ollama"]
    API --> DB[("SQLite<br/>criticai.db")]
    ORCH --> RAG[("ChromaDB<br/>rag/chroma_store.py")]
```

---

## Quick Start

### 1. Clone & Install Backend

```bash
git clone https://github.com/ITSYOURAHLAWAT/CriticAI.git
cd CriticAI

python -m venv .venv
# Windows: .venv\Scripts\activate
# macOS/Linux: source .venv/bin/activate

pip install -r requirements.txt
cp .env.example .env
```

### 2. Configure Free API Keys

Add at least one provider key to `.env`:

| Provider | Where to Get a Key | Cost |
|---|---|---|
| **Groq** | [console.groq.com](https://console.groq.com) | Free tier (no card) |
| **Gemini** | [aistudio.google.com](https://aistudio.google.com) | Free tier (no card) |
| **Ollama** | [ollama.com](https://ollama.com) | Free local runtime |

### Admin access and request limits

Set `ADMIN_TOKEN` to a long random secret in the backend environment or local backend `.env`, then restart the API. Never use a Vite variable for this secret. Enter it under **Settings → Admin token → Use token**. Refresh or clear it to remove it from memory. Use HTTPS in production and configure your proxy to forward the literal `ADMIN_TOKEN` header including the underscore.

Provider and alert changes and tests, all deletes, rubric and custom template creation, regeneration and batch cancellation require this header. Missing server configuration disables these actions (503). Missing or incorrect credentials return 403. Evaluation, studio, chat, dataset upload, template usage tracking and batch creation/start remain public. Demo playback runs locally.

Each backend process allows 12 model requests per client IP per rolling minute across routes, including streams and summary lookups. A 429 includes `Retry-After` in seconds. A batch counts as one request regardless of model calls. On Render (`RENDER=true`), use the public Cloudflare ingress only. The blueprint disables Uvicorn proxy rewriting. The limiter uses the edge-provided CF-Connecting-IP, ignores X-Forwarded-For and shares one fallback bucket for absent or invalid IPs. Direct access bypassing the edge must be restricted to trusted services. Elsewhere it uses the ASGI client address. Use a shared gateway limit for multiple workers. CORS allows the linked production app and local development origins listed in `api/main.py`. Replace the production origin for your own deployment.

### 3. Run Backend & Frontend

```bash
# Start FastAPI backend
uvicorn api.main:app --reload
```

```bash
# In a second terminal, install and start the React studio
cd frontend
npm install
npm run dev
```

<details>
<summary><strong>📁 Project Structure</strong></summary>

```text
CriticAI/
├── api/main.py                 # FastAPI routes, CORS, SSE streaming endpoints
├── orchestrator/graph.py       # LangGraph multi-agent orchestration pipeline
├── agents/                     # Test generator, red-team, evaluator, detector, reporter
├── rag/                        # ChromaDB vector store & retriever
├── frontend/
│   ├── src/pages/              # Dashboard, RunEvaluation, Playground, ABTest, Regression, etc.
│   ├── src/components/         # Sidebar, TopBar, CommandPalette (Ctrl+K), UI primitives
│   └── src/config.js           # Dynamic VITE_API_URL configuration
├── ab_tester.py                # Head-to-head A/B evaluation engine
├── batch_queue.py              # Background batch evaluation queue
├── regression.py               # Regression detection & alerting
├── model_card.py               # Automated model card generator
├── usage_tracker.py            # Token & provider usage analytics
├── cli.py                      # CLI runner
├── render.yaml                 # Render deployment blueprint
└── DEPLOYMENT.md               # Step-by-step cloud deployment guide
```

</details>

<details>
<summary><strong>⌨️ CLI Reference</strong></summary>

| Command | Description |
|---|---|
| `python cli.py test` | Run the evaluation suite and generate a report |
| `python cli.py report --format html` | Export an HTML evaluation report |
| `python cli.py serve` | Launch the FastAPI backend |
| `python cli.py --help` | Display all CLI flags and options |

</details>

---

## Deploy Your Own

See the [deployment and rollback checklist](DEPLOYMENT.md) for environment variables, release order and free-tier data loss.

Deploy a personal instance in minutes using the included [render.yaml](render.yaml) and [DEPLOYMENT.md](DEPLOYMENT.md):

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/ITSYOURAHLAWAT/CriticAI)
&nbsp;
[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FITSYOURAHLAWAT%2FCriticAI&root-directory=frontend)

> [!TIP]
> Set `VITE_API_URL` in your Vercel project environment variables to your Render service URL so the frontend connects directly to your backend.

---

## Roadmap

- [x] **v1.0** — Multi-agent LangGraph pipeline, SSE streaming, dark-mode studio, Render + Vercel deployment
- [ ] **v1.1** — Custom rubric builder, scheduled regression runs, expanded dataset connectors
- [ ] **v2.0** — Team workspaces, multi-cloud runner support, automated CI/CD evaluation gates

---

## Contributing & License

Contributions are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md) to get started.  
Licensed under the [MIT License](LICENSE).
