import json
import os
import sys
from typing import Any
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from agents.critic_graph import (  # noqa: E402
    PERSONA_PRESETS,
    CrossDebateRebuttal,
    CrossDebateRound,
    DisagreementAnalysis,
    PersonaCritique,
    Scorecard,
    _JudgeScorecardWire,
    _PersonaScoreEntry,
    _get_gemini_api_key,
    get_personas_for_mode,
    run_critic_panel,
    stream_critic_panel,
)


class _FakeStructuredRunnable:
    def __init__(self, schema: type, disagreement_score: int, board_mode: str):
        self.schema = schema
        self.disagreement_score = disagreement_score
        self.board_mode = board_mode

    def invoke(self, messages: list[Any]):
        system_text = messages[0].content if messages else ""

        if self.schema is PersonaCritique:
            personas = PERSONA_PRESETS[self.board_mode]
            idx = 0
            for i, name in enumerate(personas):
                if f"'{name}'" in system_text:
                    idx = i
                    break
            # Spread scores widely when testing high disagreement
            if self.disagreement_score > 50:
                score = [9.0, 3.0, 6.5][idx]
            else:
                score = [7.5, 7.2, 7.8][idx]
            return PersonaCritique(
                score=score,
                stance=f"Persona {idx + 1} stance",
                strengths=["Strong core concept"],
                concerns=["Needs clearer execution metrics"],
                recommendation="Validate with pilot users",
                critique=f"Detailed critique from persona slot {idx + 1}.",
            )

        if self.schema is DisagreementAnalysis:
            return DisagreementAnalysis(
                disagreement_score=self.disagreement_score,
                points_of_tension=["Unit economics vs security hardening"] if self.disagreement_score > 50 else [],
                consensus_areas=["Clear problem statement"],
                rationale="Synthetic disagreement score for test.",
            )

        if self.schema is CrossDebateRound:
            personas = PERSONA_PRESETS[self.board_mode]
            return CrossDebateRound(
                rebuttals=[
                    CrossDebateRebuttal(
                        persona=personas[0],
                        challenges=[f"Challenging {personas[1]} on downside bias"],
                        rebuttal="Upside outweighs initial friction if phased.",
                        revised_score=8.0,
                    ),
                    CrossDebateRebuttal(
                        persona=personas[1],
                        challenges=[f"Challenging {personas[0]} on risk exposure"],
                        rebuttal="Risk remains material without guardrails.",
                        revised_score=4.5,
                    ),
                    CrossDebateRebuttal(
                        persona=personas[2],
                        challenges=["Both sides overlook onboarding cost"],
                        rebuttal="Balanced phased rollout bridges the gap.",
                        revised_score=6.8,
                    ),
                ],
                debate_summary="Panel converged on conditional execution with guardrails.",
            )

        if self.schema is _JudgeScorecardWire:
            personas = PERSONA_PRESETS[self.board_mode]
            if self.disagreement_score > 50:
                entries = [
                    _PersonaScoreEntry(persona=personas[0], score=8.0),
                    _PersonaScoreEntry(persona=personas[1], score=4.5),
                    _PersonaScoreEntry(persona=personas[2], score=6.8),
                ]
                overall = 6.4
                verdict = "ITERATE"
            else:
                entries = [
                    _PersonaScoreEntry(persona=personas[0], score=7.5),
                    _PersonaScoreEntry(persona=personas[1], score=7.2),
                    _PersonaScoreEntry(persona=personas[2], score=7.8),
                ]
                overall = 7.5
                verdict = "GO"

            return _JudgeScorecardWire(
                persona_scores=entries,
                overall_score=overall,
                verdict=verdict,
                disagreement_score=self.disagreement_score,
                key_strengths=["Clear problem-solution fit"],
                critical_risks=["Operational readiness gaps"],
                action_items=["Add automated integration tests", "Define rollout milestones"],
                summary=f"Judge synthesized {verdict} verdict.",
            )

        raise AssertionError(f"Unexpected schema: {self.schema}")


class _FakeGeminiLLM:
    def __init__(self, disagreement_score: int, board_mode: str):
        self.disagreement_score = disagreement_score
        self.board_mode = board_mode

    def with_structured_output(self, schema: type):
        return _FakeStructuredRunnable(schema, self.disagreement_score, self.board_mode)


class TestCriticGraph:
    def test_persona_presets_and_validation(self):
        assert get_personas_for_mode("startup") == ["VC Investor", "Market Analyst", "Growth Hacker"]
        assert get_personas_for_mode("code") == ["Senior Architect", "Security Engineer", "QA Lead"]
        assert get_personas_for_mode("system_design") == ["DevOps/SRE", "Cost Optimizer", "Tech Lead"]
        with pytest.raises(ValueError):
            get_personas_for_mode("invalid_mode")

    def test_gemini_api_key_resolution_matches_provider_pattern(self, monkeypatch):
        with patch("agents.critic_graph._load_env"):
            monkeypatch.delenv("GEMINI_API_KEY", raising=False)
            monkeypatch.delenv("GOOGLE_API_KEY", raising=False)
            monkeypatch.setenv("GOOGLE_API_KEY", "google-fallback-key")
            assert _get_gemini_api_key() == "google-fallback-key"

            monkeypatch.setenv("GEMINI_API_KEY", "primary-gemini-key")
            assert _get_gemini_api_key() == "primary-gemini-key"

    def test_consensus_path_skips_cross_debate(self):
        result = run_critic_panel(
            submission="B2B AI compliance copilot for mid-market fintech teams.",
            board_mode="startup",
            user_feedback="Focus on distribution moat.",
            llm_factory=lambda _temp: _FakeGeminiLLM(disagreement_score=20, board_mode="startup"),
        )

        assert set(result["persona_outputs"].keys()) == {"VC Investor", "Market Analyst", "Growth Hacker"}
        assert result["disagreement_score"] <= 50
        assert "cross_debate" not in result["telemetry"]
        assert {"persona_1", "persona_2", "persona_3", "consensus_check", "judge"}.issubset(
            set(result["telemetry"].keys())
        )

        scorecard = Scorecard.model_validate(result["final_scorecard"])
        assert scorecard.verdict == "GO"
        assert scorecard.overall_score == 7.5
        assert set(scorecard.scores.keys()) == {"VC Investor", "Market Analyst", "Growth Hacker"}

    def test_high_disagreement_triggers_cross_debate(self):
        result = run_critic_panel(
            submission="Microservices rewrite using custom event bus without schema registry.",
            board_mode="system_design",
            llm_factory=lambda _temp: _FakeGeminiLLM(disagreement_score=78, board_mode="system_design"),
        )

        assert result["disagreement_score"] > 50
        assert "cross_debate" in result["telemetry"]
        assert "[Cross-Debate Round]" in result["debate_log"]

        scorecard = Scorecard.model_validate(result["final_scorecard"])
        assert scorecard.verdict == "ITERATE"
        assert scorecard.disagreement_score == result["disagreement_score"]
        assert set(scorecard.scores.keys()) == {"DevOps/SRE", "Cost Optimizer", "Tech Lead"}

    @pytest.mark.asyncio
    async def test_stream_critic_panel_emits_expected_events(self):
        events = []
        async for evt in stream_critic_panel(
            submission="FastAPI auth middleware using raw SQL string formatting.",
            board_mode="code",
            llm_factory=lambda _temp: _FakeGeminiLLM(disagreement_score=80, board_mode="code"),
        ):
            events.append(evt)

        node_names = [e["node_name"] for e in events]
        assert "persona_1" in node_names
        assert "persona_2" in node_names
        assert "persona_3" in node_names
        assert "consensus_check" in node_names
        assert "cross_debate" in node_names
        assert "judge" in node_names
        assert node_names[-1] == "final_scorecard"

        for evt in events:
            assert {"node_name", "status", "data", "latency_ms"}.issubset(evt.keys())
            assert evt["status"] == "completed"
            assert isinstance(evt["latency_ms"], float)

        assert events[-1]["final_scorecard"]["verdict"] == "ITERATE"


class TestCritiqueStreamEndpoint:
    def test_post_api_critique_stream_sse_and_cors(self):
        from api.main import app

        async def _mock_stream(**kwargs):
            yield {
                "node_name": "persona_1",
                "status": "completed",
                "data": {"persona_outputs": {"VC Investor": {"score": 8.0}}},
                "latency_ms": 12.5,
            }
            yield {
                "node_name": "final_scorecard",
                "status": "completed",
                "data": {"verdict": "GO", "overall_score": 8.0},
                "final_scorecard": {"verdict": "GO", "overall_score": 8.0},
                "latency_ms": 45.0,
            }

        with patch("api.main.stream_critic_panel", side_effect=_mock_stream):
            with TestClient(app) as client:
                # Verify CORS preflight for React frontend
                preflight = client.options(
                    "/api/critique/stream",
                    headers={
                        "Origin": "http://localhost:5173",
                        "Access-Control-Request-Method": "POST",
                    },
                )
                assert preflight.status_code == 200
                assert preflight.headers.get("access-control-allow-origin") == "http://localhost:5173"

                # Verify SSE response
                with client.stream(
                    "POST",
                    "/api/critique/stream",
                    json={"submission": "AI code reviewer", "board_mode": "startup"},
                    headers={"Origin": "http://localhost:5173"},
                ) as resp:
                    assert resp.status_code == 200
                    assert "text/event-stream" in resp.headers.get("content-type", "")
                    assert resp.headers.get("access-control-allow-origin") == "http://localhost:5173"

                    payloads = []
                    for line in resp.iter_lines():
                        if line.startswith("data: "):
                            payloads.append(json.loads(line[len("data: "):]))

                assert len(payloads) == 2
                assert payloads[0]["node_name"] == "persona_1"
                assert payloads[-1]["node_name"] == "final_scorecard"
                assert payloads[-1]["final_scorecard"]["verdict"] == "GO"

class TestQuotaFallback:
    @pytest.mark.parametrize("failure_at", [PersonaCritique, DisagreementAnalysis, CrossDebateRound, _JudgeScorecardWire])
    def test_quota_switches_only_remaining_nodes(self, monkeypatch, failure_at):
        from agents import critic_graph as graph
        original = graph._invoke_structured
        gemini = _FakeGeminiLLM(80, "startup")
        def invoke(model, schema, messages):
            if schema is failure_at:
                raise RuntimeError("Gemini RESOURCE_EXHAUSTED")
            return original(model, schema, messages)
        monkeypatch.setattr(graph, "create_gemini_llm", lambda **kw: gemini)
        monkeypatch.setattr(graph, "_invoke_structured", invoke)
        monkeypatch.setattr(graph, "_groq_structured", lambda schema, messages, temp: original(gemini, schema, messages))
        state = run_critic_panel("Test submission")
        order = [PersonaCritique, DisagreementAnalysis, CrossDebateRound, _JudgeScorecardWire]
        nodes = ["persona_1", "consensus_check", "cross_debate", "judge"]
        for i, node in enumerate(nodes):
            assert state["providers"][node] == ("Groq" if i >= order.index(failure_at) else "Gemini")
        assert state["final_scorecard"]["verdict"] == "ITERATE"

    def test_capacity_errors(self):
        from agents.critic_graph import _gemini_capacity_error
        import httpx
        assert _gemini_capacity_error(RuntimeError("504 DEADLINE_EXCEEDED"))
        assert _gemini_capacity_error(httpx.ReadTimeout("provider stalled"))
        assert _gemini_capacity_error(RuntimeError("503 UNAVAILABLE: high demand"))
        assert not _gemini_capacity_error(RuntimeError("503 unrelated proxy failure"))
        error = RuntimeError("Quota")
        error.status_code = 429
        assert _gemini_capacity_error(error)

    def test_other_errors_do_not_trigger_fallback(self):
        with patch("agents.critic_graph.create_gemini_llm", side_effect=ValueError("Invalid credential")), \
                patch("agents.critic_graph._groq_structured") as groq:
            with pytest.raises(ValueError, match="Invalid credential"):
                run_critic_panel("Test submission")
            groq.assert_not_called()

    @pytest.mark.parametrize("malformed", [False, True])
    def test_recover_rejected_json(self, monkeypatch, malformed):
        import httpx
        from types import SimpleNamespace
        from agents import critic_graph as graph
        monkeypatch.setenv("GROQ_API_KEY", "test-only")
        rejected = graph.APIError("invalid JSON", httpx.Request("POST", "https://example.org"),
                                  body={"code": "json_validate_failed"})
        reply = SimpleNamespace(content='{"score":7,"stance":"ok","recommendation":"test","critique":"ok"}')
        with patch.object(graph, "Groq") as client:
            create = client.return_value.__enter__.return_value.chat.completions.create
            if malformed:
                rejected = SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content="{}"))])
            create.side_effect = [rejected, SimpleNamespace(choices=[SimpleNamespace(message=reply)])]
            assert graph._groq_structured(PersonaCritique, [reply, reply], 0.3).score == 7
            assert ("response_format" in create.call_args.kwargs) == malformed

    def test_missing_fallback_key(self, monkeypatch):
        from agents.critic_graph import _groq_structured
        monkeypatch.delenv("GROQ_API_KEY", raising=False)
        with pytest.raises(RuntimeError, match="GROQ_API_KEY"):
            _groq_structured(PersonaCritique, [], 0.4)
