# Contributing to CriticAI

Thanks for your interest in contributing to **CriticAI**!

## Development Workflow

1. **Fork & Clone** the repository:
   ```bash
   git clone https://github.com/ITSYOURAHLAWAT/CriticAI.git
   cd CriticAI
   ```
2. **Create a feature branch**:
   ```bash
   git checkout -b feat/your-feature-name
   ```
3. **Backend setup**:
   ```bash
   python -m venv .venv
   # Activate .venv, then:
   pip install -r requirements.txt
   ```
4. **Frontend setup**:
   ```bash
   cd frontend
   npm install
   ```
5. **Verify before opening a PR**:
   - Backend imports cleanly: `python -c "import api.main"`
   - Frontend production build passes: `cd frontend && npm run build`
   - Ensure no `.env`, `*.db`, or API keys are staged.

## Pull Requests

- Keep PRs focused and well-scoped.
- Use clear commit messages (e.g., `feat: ...`, `fix: ...`, `docs: ...`).
- Fill out the PR template checklist.
