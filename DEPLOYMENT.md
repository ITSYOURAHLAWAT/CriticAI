# CriticAI deployment checklist

## Prepare the release

- [ ] Record the current production Git SHA, Render deploy ID, Vercel deployment URL and environment variable names. Keep secret values in a secret manager.
- [ ] Pause automatic production deploys or use a release branch while integrating. Review in ancestry order, starting with `phase-1-security`, then `phase-2-agent-arena`, `phase-3-visual-polish` and `phase-4-performance`. Each branch includes the previous one. A single merge of the reviewed Phase 4 tip into `main` includes all four. Avoid independently squashing and replaying the same commits.
- [ ] From the repository root run `pytest tests`. In `frontend/` run `npm ci`, `npm run build` and `npm run lint`. Verify the preview against a staging backend with an explicitly allowed origin.
- [ ] Back up required data outside the service **before** restarting or changing environment variables. Verify that the backup restores in staging.

## Storage and data loss

[Render free web services](https://render.com/docs/free) use temporary local storage. Redeploying, restarting or spinning down loses runtime changes. A new instance starts with files included in the release, including any checked-in example reports and Chroma files.

| Location | What can disappear |
| --- | --- |
| `criticai.db` | Evaluation history, individual test results, model registry, cached AI summaries and model cards, rubrics, playground history, A/B runs, custom templates, API usage and batch sessions. Dashboard and regression history depend on these records. |
| `reports/` | Generated HTML reports and JSON results. A missing HTML file can leave the summary available if the database survived independently. |
| `chroma_data/` or local `CHROMA_PERSIST_DIR` | New local vector collections, documents and embeddings. |
| Runtime `.env` | Provider keys, Ollama URL, webhook URLs and alert threshold saved through Settings. Put durable settings in Render's environment. |
| Process memory | Temporary uploaded dataset sessions, active streams, running jobs and rate-limit counters. |

Browser storage and bundled demo recordings are independent of Render. For durable production history, move the database and reports to persistent storage and configure persistent vector storage. This version uses a repository-relative SQLite path and report directory. A database URL alone does not migrate them. Free instances cannot attach a persistent disk. Export needed reports and results while the instance is available. There is no full database backup endpoint.

## Render backend

- [ ] Use the repository root, Python 3.11, `pip install -r requirements.txt`, and the start command in `render.yaml` below.

```sh
uvicorn api.main:app --host 0.0.0.0 --port $PORT --no-proxy-headers
```

- [ ] Set `ENVIRONMENT=production`, `CRITICAI_SIMULATION=false`, `GROQ_API_KEY` for the studios and fallback, and `GEMINI_API_KEY` for debate. Avoid conflicting `GOOGLE_API_KEY` values. Set a random backend-only `ADMIN_TOKEN`. If omitted, administrative actions return 503.
- [ ] Optional settings include `DEFAULT_PROVIDER`, `CRITICAI_MODEL`, `CRITICAI_GEMINI_MODEL`, `OLLAMA_BASE_URL` for a reachable Ollama service, `SLACK_WEBHOOK_URL`, `DISCORD_WEBHOOK_URL` and `ALERT_THRESHOLD`. For external Chroma verify connectivity and set `CHROMA_USE_HTTP=true`, `CHROMA_HOST` and `CHROMA_PORT`.
- [ ] Leave platform-provided `PORT` and `RENDER` intact. Verify public ingress overwrites `CF-Connecting-IP`, forwards the literal `ADMIN_TOKEN` header and prevents direct untrusted traffic. Test two distinct client IPs and a spoofed X-Forwarded-For. Limits are per process.
- [ ] Confirm the exact Vercel origin in `api/main.py` matches production. The current allowlist includes `https://critic-ai-application.vercel.app`. Add only specific approved custom or staging origins.
- [ ] Release the backend first. Verify `/health`, `/stats`, CORS preflight, missing-token rejection and a valid authenticated provider test. Confirm SSE reaches the judge without proxy buffering.

## Vercel frontend

- [ ] Select `frontend/` as the root and Vite as the framework. Use `npm ci`, `npm run build` and output directory `dist`. Keep `frontend/vercel.json` for direct navigation to SPA routes.
- [ ] Set `VITE_API_URL` to the backend HTTPS origin, e.g. `https://criticai-backend.onrender.com`, without an `/api` suffix. Set preview and production separately and rebuild after changes. Never expose admin tokens, provider keys or webhook secrets in Vite variables.
- [ ] Promote the frontend after backend checks pass. Hard-refresh `/reports` and `/demo/debate`. Verify the missing-report state, a known report, dashboard, mobile drawer, both studios and live debate. Check that initial dashboard requests exclude chart and Arena chunks. Verify demos with the API blocked.

## Rollback

1. Pause promotions. Record the failure and preserve recoverable data before any restart.
2. Use [Vercel Instant Rollback](https://vercel.com/docs/instant-rollback) to restore the previous compatible production frontend. Check the API origin embedded in that build.
3. If the backend is affected, select a known-good compatible deployment in [Render deploy history](https://render.com/docs/rollbacks). Keep admin protection in place. Restrict traffic before restoring any version that predates authentication. Verify environment settings separately.
4. A code rollback does not recover deleted local data. Restore compatible external backups if available. Recheck health, authorization, CORS, report availability, history and SSE.
5. Revert or fix the offending change in Git through review. Re-enable automatic deploys only when the release branch and production are aligned.
