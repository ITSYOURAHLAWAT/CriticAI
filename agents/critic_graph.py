"""
Multi-Agent Debate Panel built with LangGraph, Google Gemini and Groq.

Runs three domain-specific persona critiques in parallel, computes a
disagreement score (0-100), triggers a sharper cross-debate round when
disagreement exceeds 50, and synthesizes a structured Scorecard via a Judge
agent.
"""

from __future__ import annotations

import json
import re
import logging
import os
import time

import httpx
from typing import Annotated, Any, Callable, Literal, Optional, TypedDict

from groq import Groq, APIError, RateLimitError
from langchain_core.messages import HumanMessage, SystemMessage
from langchain_google_genai import ChatGoogleGenerativeAI
from langgraph.graph import END, START, StateGraph
from pydantic import BaseModel, Field

logger = logging.getLogger("criticai.critic_graph")


# ─── Environment & Gemini API Key Resolution (mirrors utils/llm_provider.py) ──

def _load_env() -> None:
    """Load .env from the project root if present without overwriting existing env vars."""
    env_path = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), ".env")
    if os.path.exists(env_path):
        try:
            with open(env_path, "r", encoding="utf-8") as f:
                for line in f:
                    line = line.strip()
                    if line and not line.startswith("#") and "=" in line:
                        k, v = line.split("=", 1)
                        os.environ.setdefault(k.strip(), v.strip())
        except Exception:
            pass


def _get_gemini_api_key() -> str:
    """Read Gemini API key using the same env-var lookup as utils/llm_provider.py."""
    _load_env()
    return os.environ.get("GEMINI_API_KEY", "") or os.environ.get("GOOGLE_API_KEY", "")


DEFAULT_GEMINI_MODEL = os.environ.get("CRITICAI_GEMINI_MODEL", "gemini-3.8-flash")


# ─── Dynamic Persona Presets ──────────────────────────────────────────────────

BoardMode = Literal["startup", "code", "system_design"]

PERSONA_PRESETS: dict[str, list[str]] = {
    "startup": ["VC Investor", "Market Analyst", "Growth Hacker"],
    "code": ["Senior Architect", "Security Engineer", "QA Lead"],
    "system_design": ["DevOps/SRE", "Cost Optimizer", "Tech Lead"],
}

PERSONA_PROFILES: dict[str, str] = {
    # startup
    "VC Investor": (
        "You evaluate startups through a venture capital lens: market size, defensible moat, "
        "unit economics, capital efficiency, founder-market fit, and 10x return potential."
    ),
    "Market Analyst": (
        "You evaluate market timing, competitive landscape, buyer personas, pricing power, "
        "adoption friction, and macro/industry tailwinds or headwinds."
    ),
    "Growth Hacker": (
        "You evaluate distribution channels, viral loops, activation/retention mechanics, "
        "CAC payback, PLG hooks, and rapid experimentation leverage."
    ),
    # code
    "Senior Architect": (
        "You evaluate modularity, separation of concerns, API contracts, maintainability, "
        "dependency coupling, scalability bottlenecks, and technical debt."
    ),
    "Security Engineer": (
        "You evaluate threat surfaces, authn/authz boundaries, injection/SSRF/XSS vectors, "
        "secrets handling, data exposure, and compliance/supply-chain risks."
    ),
    "QA Lead": (
        "You evaluate testability, edge-case coverage, failure modes, error handling, "
        "observability, regression risk, and production readiness."
    ),
    # system_design
    "DevOps/SRE": (
        "You evaluate reliability, SLAs/SLOs, single points of failure, observability, "
        "deployment safety, disaster recovery, and operational toil."
    ),
    "Cost Optimizer": (
        "You evaluate infrastructure TCO, cloud egress/compute efficiency, caching leverage, "
        "over-provisioning waste, and cost scaling curves under load."
    ),
    "Tech Lead": (
        "You evaluate end-to-end architectural trade-offs, team velocity, build-vs-buy choices, "
        "migration complexity, and alignment with business constraints."
    ),
}


# ─── State Reducers & TypedDict ───────────────────────────────────────────────

def _merge_dicts(left: Optional[dict[str, Any]], right: Optional[dict[str, Any]]) -> dict[str, Any]:
    merged = dict(left or {})
    if right:
        merged.update(right)
    return merged


def _append_log(left: Optional[str], right: Optional[str]) -> str:
    if not left:
        return right or ""
    if not right:
        return left
    return f"{left}\n\n{right}"


class CriticState(TypedDict):
    submission: str
    board_mode: str
    persona_outputs: Annotated[dict[str, Any], _merge_dicts]
    disagreement_score: int
    debate_log: Annotated[str, _append_log]
    user_feedback: Optional[str]
    final_scorecard: dict[str, Any]
    providers: Annotated[dict[str, str], _merge_dicts]
    telemetry: Annotated[dict[str, float], _merge_dicts]


# ─── Structured Output Schemas ────────────────────────────────────────────────

class PersonaCritique(BaseModel):
    score: float = Field(ge=0.0, le=10.0, description="Score from 0 to 10")
    stance: str = Field(description="Concise 1-sentence verdict/stance")
    strengths: list[str] = Field(default_factory=list, description="Top strengths identified")
    concerns: list[str] = Field(default_factory=list, description="Key concerns or risks")
    recommendation: str = Field(description="Primary actionable recommendation")
    critique: str = Field(description="Detailed critique paragraph")


class DisagreementAnalysis(BaseModel):
    disagreement_score: int = Field(
        ge=0,
        le=100,
        description="0 = complete consensus, 100 = severe irreconcilable disagreement",
    )
    points_of_tension: list[str] = Field(
        default_factory=list,
        description="Specific trade-offs or claims where personas disagree",
    )
    consensus_areas: list[str] = Field(
        default_factory=list,
        description="Points where the panel agrees",
    )
    rationale: str = Field(description="Explanation of why disagreement is at this level")


class CrossDebateRebuttal(BaseModel):
    persona: str = Field(description="Name of the persona speaking")
    challenges: list[str] = Field(
        default_factory=list,
        description="Direct challenges to other panel members' positions or assumptions",
    )
    rebuttal: str = Field(description="Direct defense/refinement of own position")
    revised_score: float = Field(ge=0.0, le=10.0, description="Updated score /10 after debate")


class CrossDebateRound(BaseModel):
    rebuttals: list[CrossDebateRebuttal] = Field(default_factory=list)
    debate_summary: str = Field(description="Synthesis of how positions shifted during cross-debate")


class Scorecard(BaseModel):
    scores: dict[str, float] = Field(description="Mapping of persona name to score out of 10")
    overall_score: float = Field(ge=0.0, le=10.0, description="Overall weighted score out of 10")
    verdict: Literal["GO", "ITERATE", "NO-GO"] = Field(description="Final panel decision")
    disagreement_score: int = Field(ge=0, le=100, description="Panel disagreement score (0-100)")
    key_strengths: list[str] = Field(default_factory=list)
    critical_risks: list[str] = Field(default_factory=list)
    action_items: list[str] = Field(default_factory=list)
    summary: str = Field(description="Executive summary of the panel verdict")


class _PersonaScoreEntry(BaseModel):
    persona: str = Field(description="Exact persona name")
    score: float = Field(ge=0.0, le=10.0, description="Score out of 10")


class _JudgeScorecardWire(BaseModel):
    """Gemini-schema-friendly wire representation converted into Scorecard."""

    persona_scores: list[_PersonaScoreEntry] = Field(
        description="Score out of 10 for each of the three personas"
    )
    overall_score: float = Field(ge=0.0, le=10.0)
    verdict: Literal["GO", "ITERATE", "NO-GO"]
    disagreement_score: int = Field(ge=0, le=100)
    key_strengths: list[str] = Field(default_factory=list)
    critical_risks: list[str] = Field(default_factory=list)
    action_items: list[str] = Field(default_factory=list)
    summary: str


# ─── LLM Factory & Helpers ────────────────────────────────────────────────────

def create_gemini_llm(
    model_name: Optional[str] = None,
    temperature: float = 0.3,
    api_key: Optional[str] = None,
) -> ChatGoogleGenerativeAI:
    """Create a ChatGoogleGenerativeAI instance configured from .env / environment."""
    resolved_key = api_key or _get_gemini_api_key()
    if not resolved_key:
        raise ValueError(
            "GEMINI_API_KEY (or GOOGLE_API_KEY) is not set. "
            "Configure it in your .env file or environment."
        )
    resolved_model = model_name or DEFAULT_GEMINI_MODEL
    return ChatGoogleGenerativeAI(
        model=resolved_model,
        google_api_key=resolved_key,
        temperature=temperature,
        timeout=45,
        max_retries=1,
    )


def get_personas_for_mode(board_mode: str) -> list[str]:
    """Return the 3 persona names for the requested board_mode."""
    normalized = (board_mode or "startup").strip().lower()
    if normalized not in PERSONA_PRESETS:
        raise ValueError(
            f"Invalid board_mode '{board_mode}'. Must be one of: {', '.join(PERSONA_PRESETS.keys())}"
        )
    return PERSONA_PRESETS[normalized]


def _format_persona_outputs(persona_outputs: dict[str, Any]) -> str:
    lines: list[str] = []
    for persona, out in persona_outputs.items():
        if isinstance(out, BaseModel):
            data = out.model_dump()
        elif isinstance(out, dict):
            data = out
        else:
            data = {"critique": str(out)}
        lines.append(
            f"### {persona} (Score: {data.get('score', 'N/A')}/10)\n"
            f"- Stance: {data.get('stance', '')}\n"
            f"- Strengths: {', '.join(data.get('strengths', []))}\n"
            f"- Concerns: {', '.join(data.get('concerns', []))}\n"
            f"- Recommendation: {data.get('recommendation', '')}\n"
            f"- Critique: {data.get('critique', '')}"
        )
    return "\n\n".join(lines)


def _invoke_structured(llm: Any, schema: type[BaseModel], messages: list[Any]) -> BaseModel:
    """Invoke an LLM with structured output, supporting both real and mocked runnables."""
    structured = llm.with_structured_output(schema)
    result = structured.invoke(messages)
    if isinstance(result, schema):
        return result
    if isinstance(result, dict):
        return schema.model_validate(result)
    return result


def _gemini_capacity_error(exc: Exception) -> bool:
    """Handle Gemini SDK status codes and LangChain-wrapped quota failures."""
    while exc is not None:
        if isinstance(exc, (TimeoutError, httpx.TimeoutException)):
            return True
        code = getattr(exc, "code", None)
        if getattr(exc, "status_code", None) in (429, 504) or code in (429, 504):
            return True
        if re.search(r"\b503\b.*(?:high demand|overloaded)", str(exc), re.I | re.S):
            return True
        if re.search(r"DEADLINE_EXCEEDED|RESOURCE_EXHAUSTED|quota (?:exceeded|exhausted)|\b429\b.{0,30}(?:too many requests|quota|rate limit)", str(exc), re.I):
            return True
        exc = exc.__cause__
    return False


def _groq_structured(schema: type[BaseModel], messages: list[Any], temperature: float) -> BaseModel:
    """Use the same prompts and validate against the same wire schema as Gemini."""
    key = os.getenv("GROQ_API_KEY")
    if not key:
        raise RuntimeError("Gemini capacity unavailable. Configure GROQ_API_KEY to enable fallback.")
    system = (
        messages[0].content + "\nBe concise. Use the exact persona names. Return only a JSON "
        "object containing all fields, including lists, matching this JSON schema:\n"
        + json.dumps(schema.model_json_schema())
    )
    try:
        with Groq(api_key=key, timeout=75, max_retries=1) as client:
            options = dict(
                model="openai/gpt-oss-20b",
                temperature=temperature,
                reasoning_effort="low",
                response_format={"type": "json_object"},
                messages=[{"role": "system", "content": system},
                          {"role": "user", "content": messages[1].content}],
            )
            def generate():
                result = client.chat.completions.create(**options)
                content = (result.choices[0].message.content or "").strip()
                return schema.model_validate_json(content.removeprefix("```json").removesuffix("```"))

            try:
                return generate()
            except APIError as exc:
                body = exc.body if isinstance(exc.body, dict) else {}
                error = body.get("error", body)
                if not isinstance(error, dict) or error.get("code") != "json_validate_failed":
                    raise
                options.pop("response_format")
            except (ValueError, IndexError):
                # Syntactically valid JSON can still fail the node schema.
                options["messages"][0]["content"] += "\nCheck required fields, types and numeric bounds."
            options["temperature"] = 0
            return generate()
    except RateLimitError:
        raise RuntimeError("Gemini unavailable and Groq rate limited. Retry later.") from None
    except APIError as exc:
        status = getattr(exc, "status_code", None)
        logger.warning("Groq debate request failed with status %s", status)
        reason = f"HTTP {status}" if status else "connection error"
        raise RuntimeError(f"Groq fallback failed ({reason}). Check Groq access and retry.") from None
    except (ValueError, IndexError, TypeError):
        raise RuntimeError("Groq returned an invalid debate response. Retry the panel.") from None


# ─── Graph Builder ────────────────────────────────────────────────────────────

def build_critic_graph(
    model_name: Optional[str] = None,
    llm_factory: Optional[Callable[[float], Any]] = None,
):
    """
    Build and compile the Multi-Agent Debate Panel LangGraph.

    Args:
        model_name: Optional Gemini model name override.
        llm_factory: Optional callable ``(temperature) -> chat_model`` for testing
            or custom model injection.
    """

    def review(state, schema, messages, temperature):
        if llm_factory is not None:
            return _invoke_structured(llm_factory(temperature), schema, messages), "Custom"
        # Parallel branches merge their providers before the next graph stage.
        # This keeps fallback scoped to this run, even if the graph is reused.
        if "Groq" not in state.get("providers", {}).values():
            try:
                llm = create_gemini_llm(model_name=model_name, temperature=temperature)
                return _invoke_structured(llm, schema, messages), "Gemini"
            except Exception as exc:
                if not _gemini_capacity_error(exc):
                    raise
                logger.info("Gemini capacity unavailable for %s. Retrying on Groq.", schema.__name__)
        return _groq_structured(schema, messages, temperature), "Groq"

    def _make_persona_node(slot_index: int):
        node_name = f"persona_{slot_index + 1}"

        def persona_node(state: CriticState) -> dict[str, Any]:
            t0 = time.perf_counter()
            personas = get_personas_for_mode(state.get("board_mode", "startup"))
            persona_name = personas[slot_index]
            profile = PERSONA_PROFILES.get(persona_name, f"You are {persona_name}.")
            feedback_block = ""
            if state.get("user_feedback"):
                feedback_block = f"\n\nAdditional User Guidance / Focus:\n{state['user_feedback']}"

            messages = [
                SystemMessage(
                    content=(
                        f"You are '{persona_name}' on a high-stakes CriticAI review panel "
                        f"(board mode: {state.get('board_mode', 'startup')}).\n"
                        f"{profile}\n"
                        "Be incisive, specific, and unafraid to highlight flaws or trade-offs. "
                        "Score strictly from 0 to 10."
                    )
                ),
                HumanMessage(
                    content=f"Submission to evaluate:\n{state['submission']}{feedback_block}"
                ),
            ]

            critique, provider = review(state, PersonaCritique, messages, 0.4)
            critique_dict = critique.model_dump()
            critique_dict["persona"] = persona_name

            latency_ms = round((time.perf_counter() - t0) * 1000.0, 2)
            log_entry = (
                f"[{persona_name}] Initial Score: {critique.score}/10 — {critique.stance}\n"
                f"Critique: {critique.critique}"
            )

            return {
                "persona_outputs": {persona_name: critique_dict},
                "debate_log": log_entry,
                "providers": {node_name: provider},
                "telemetry": {node_name: latency_ms},
            }

        return persona_node

    def consensus_check_node(state: CriticState) -> dict[str, Any]:
        t0 = time.perf_counter()
        persona_outputs = state.get("persona_outputs", {})
        formatted = _format_persona_outputs(persona_outputs)

        messages = [
            SystemMessage(
                content=(
                    "You are the Moderator of a multi-agent debate panel. Compare the three "
                    "initial critiques carefully and quantify their disagreement_score from 0 to 100 "
                    "(0 = full agreement on score and trade-offs, 100 = sharp conflict in scores, "
                    "risks, or go/no-go direction)."
                )
            ),
            HumanMessage(
                content=(
                    f"Board mode: {state.get('board_mode', 'startup')}\n\n"
                    f"Initial Panel Critiques:\n{formatted}"
                )
            ),
        ]

        analysis, provider = review(state, DisagreementAnalysis, messages, 0.1)

        # Ensure numeric score spread reinforces semantic disagreement assessment
        raw_scores = [
            float(v.get("score", 5.0))
            for v in persona_outputs.values()
            if isinstance(v, dict) and "score" in v
        ]
        if len(raw_scores) >= 2:
            spread = max(raw_scores) - min(raw_scores)
            spread_floor = min(100, int(round((spread / 10.0) * 80)))
            disagreement_score = max(0, min(100, max(analysis.disagreement_score, spread_floor)))
        else:
            disagreement_score = max(0, min(100, analysis.disagreement_score))

        latency_ms = round((time.perf_counter() - t0) * 1000.0, 2)
        tensions = "; ".join(analysis.points_of_tension) or "None identified"
        log_entry = (
            f"[Consensus Check] Disagreement Score: {disagreement_score}/100\n"
            f"Points of Tension: {tensions}\n"
            f"Rationale: {analysis.rationale}"
        )

        return {
            "disagreement_score": disagreement_score,
            "debate_log": log_entry,
            "providers": {"consensus_check": provider},
            "telemetry": {"consensus_check": latency_ms},
        }

    def route_after_consensus(state: CriticState) -> Literal["cross_debate", "judge"]:
        if state.get("disagreement_score", 0) > 50:
            return "cross_debate"
        return "judge"

    def cross_debate_node(state: CriticState) -> dict[str, Any]:
        t0 = time.perf_counter()
        personas = get_personas_for_mode(state.get("board_mode", "startup"))
        formatted = _format_persona_outputs(state.get("persona_outputs", {}))
        feedback_block = ""
        if state.get("user_feedback"):
            feedback_block = f"\nUser Focus / Feedback:\n{state['user_feedback']}\n"

        messages = [
            SystemMessage(
                content=(
                    "Disagreement across the CriticAI panel is high (>50). Conduct a sharp, "
                    "adversarial cross-debate round where each of the 3 personas "
                    f"({', '.join(personas)}) directly challenges the others' assumptions, "
                    "blind spots, and trade-offs, defends or updates their position, and emits "
                    "a revised score."
                )
            ),
            HumanMessage(
                content=(
                    f"Submission:\n{state['submission']}\n"
                    f"{feedback_block}\n"
                    f"Initial Critiques:\n{formatted}\n\n"
                    f"Disagreement Score: {state.get('disagreement_score', 0)}/100"
                )
            ),
        ]

        debate, provider = review(state, CrossDebateRound, messages, 0.5)

        updated_outputs = dict(state.get("persona_outputs", {}))
        rebuttal_lines: list[str] = []
        for reb in debate.rebuttals:
            existing = dict(updated_outputs.get(reb.persona, {}))
            existing["revised_score"] = reb.revised_score
            existing["rebuttal"] = reb.rebuttal
            existing["challenges"] = reb.challenges
            updated_outputs[reb.persona] = existing
            rebuttal_lines.append(
                f"[{reb.persona} Rebuttal -> Revised Score: {reb.revised_score}/10]\n"
                f"Challenges: {'; '.join(reb.challenges)}\n"
                f"Rebuttal: {reb.rebuttal}"
            )

        latency_ms = round((time.perf_counter() - t0) * 1000.0, 2)
        log_entry = (
            "[Cross-Debate Round]\n"
            + "\n\n".join(rebuttal_lines)
            + f"\n\nDebate Synthesis: {debate.debate_summary}"
        )

        return {
            "persona_outputs": updated_outputs,
            "debate_log": log_entry,
            "providers": {"cross_debate": provider},
            "telemetry": {"cross_debate": latency_ms},
        }

    def judge_node(state: CriticState) -> dict[str, Any]:
        t0 = time.perf_counter()
        personas = get_personas_for_mode(state.get("board_mode", "startup"))
        persona_outputs = state.get("persona_outputs", {})
        disagreement_score = int(state.get("disagreement_score", 0))
        feedback_block = ""
        if state.get("user_feedback"):
            feedback_block = f"\nUser Feedback / Constraints:\n{state['user_feedback']}\n"

        messages = [
            SystemMessage(
                content=(
                    "You are the Chief Judge of the CriticAI Multi-Agent Debate Panel. "
                    "Synthesize all persona critiques, any cross-debate rebuttals, and the "
                    "disagreement score into an objective final Scorecard. "
                    f"Use these exact persona names in persona_scores: {', '.join(personas)}. "
                    "Set verdict to 'GO' (>=7.5 and manageable risk), 'ITERATE' (5.0-7.4 or "
                    "solvable critical gaps), or 'NO-GO' (<5.0 or fatal flaw)."
                )
            ),
            HumanMessage(
                content=(
                    f"Board Mode: {state.get('board_mode', 'startup')}\n"
                    f"Submission:\n{state['submission']}\n"
                    f"{feedback_block}\n"
                    f"Disagreement Score: {disagreement_score}/100\n\n"
                    f"Debate Transcript:\n{state.get('debate_log', '')}\n\n"
                    f"Structured Persona Outputs:\n{_format_persona_outputs(persona_outputs)}"
                )
            ),
        ]

        raw_result, provider = review(state, _JudgeScorecardWire, messages, 0.1)

        if isinstance(raw_result, Scorecard):
            scorecard = raw_result
        else:
            scores_map = {entry.persona: round(float(entry.score), 2) for entry in raw_result.persona_scores}
            # Ensure all 3 expected personas are populated
            for p in personas:
                if p not in scores_map:
                    p_data = persona_outputs.get(p, {})
                    fallback_score = p_data.get("revised_score", p_data.get("score", raw_result.overall_score))
                    scores_map[p] = round(float(fallback_score), 2)

            scorecard = Scorecard(
                scores=scores_map,
                overall_score=round(float(raw_result.overall_score), 2),
                verdict=raw_result.verdict,
                disagreement_score=disagreement_score,
                key_strengths=raw_result.key_strengths,
                critical_risks=raw_result.critical_risks,
                action_items=raw_result.action_items,
                summary=raw_result.summary,
            )

        latency_ms = round((time.perf_counter() - t0) * 1000.0, 2)
        scorecard_dict = scorecard.model_dump()

        return {
            "final_scorecard": scorecard_dict,
            "debate_log": f"[Judge Verdict: {scorecard.verdict} ({scorecard.overall_score}/10)] {scorecard.summary}",
            "providers": {"judge": provider},
            "telemetry": {"judge": latency_ms},
        }

    builder = StateGraph(CriticState)
    builder.add_node("persona_1", _make_persona_node(0))
    builder.add_node("persona_2", _make_persona_node(1))
    builder.add_node("persona_3", _make_persona_node(2))
    builder.add_node("consensus_check", consensus_check_node)
    builder.add_node("cross_debate", cross_debate_node)
    builder.add_node("judge", judge_node)

    builder.add_edge(START, "persona_1")
    builder.add_edge(START, "persona_2")
    builder.add_edge(START, "persona_3")
    builder.add_edge(["persona_1", "persona_2", "persona_3"], "consensus_check")

    builder.add_conditional_edges(
        "consensus_check",
        route_after_consensus,
        {"cross_debate": "cross_debate", "judge": "judge"},
    )
    builder.add_edge("cross_debate", "judge")
    builder.add_edge("judge", END)

    return builder.compile()


def _build_initial_state(
    submission: str,
    board_mode: str = "startup",
    user_feedback: Optional[str] = None,
) -> CriticState:
    get_personas_for_mode(board_mode)
    return {
        "submission": submission,
        "board_mode": board_mode.strip().lower(),
        "persona_outputs": {},
        "disagreement_score": 0,
        "debate_log": "",
        "user_feedback": user_feedback,
        "final_scorecard": {},
        "telemetry": {},
        "providers": {},
    }


def run_critic_panel(
    submission: str,
    board_mode: str = "startup",
    user_feedback: Optional[str] = None,
    model_name: Optional[str] = None,
    llm_factory: Optional[Callable[[float], Any]] = None,
) -> CriticState:
    """Synchronously execute the full Multi-Agent Debate Panel and return the final state."""
    graph = build_critic_graph(model_name=model_name, llm_factory=llm_factory)
    initial_state = _build_initial_state(submission, board_mode, user_feedback)
    return graph.invoke(initial_state)


async def stream_critic_panel(
    submission: str,
    board_mode: str = "startup",
    user_feedback: Optional[str] = None,
    model_name: Optional[str] = None,
    llm_factory: Optional[Callable[[float], Any]] = None,
):
    """
    Async generator yielding real-time node completion dicts for SSE streaming:
        {"node_name": str, "status": str, "data": dict, "latency_ms": float}
    ending with the final_scorecard event.
    """
    graph = build_critic_graph(model_name=model_name, llm_factory=llm_factory)
    initial_state = _build_initial_state(submission, board_mode, user_feedback)

    final_scorecard: dict[str, Any] = {}
    all_telemetry: dict[str, float] = {}
    providers = {}

    async for chunk in graph.astream(initial_state, stream_mode="updates"):
        if not isinstance(chunk, dict):
            continue
        for node_name, update in chunk.items():
            if not isinstance(update, dict):
                continue
            providers.update(update.get("providers", {}))
            telemetry = update.get("telemetry", {})
            latency_ms = float(telemetry.get(node_name, 0.0))
            if telemetry:
                all_telemetry.update(telemetry)

            node_data: dict[str, Any] = {}
            if node_name.startswith("persona_"):
                node_data = {"persona_outputs": update.get("persona_outputs", {})}
            elif node_name == "consensus_check":
                node_data = {
                    "disagreement_score": update.get("disagreement_score", 0),
                    "debate_log": update.get("debate_log", ""),
                }
            elif node_name == "cross_debate":
                node_data = {
                    "persona_outputs": update.get("persona_outputs", {}),
                    "debate_log": update.get("debate_log", ""),
                }
            elif node_name == "judge":
                final_scorecard = update.get("final_scorecard", {})
                node_data = {"final_scorecard": final_scorecard}

            yield {
                "node_name": node_name,
                "provider": providers.get(node_name),
                "status": "completed",
                "data": node_data,
                "latency_ms": latency_ms,
            }

    total_latency_ms = round(sum(all_telemetry.values()), 2)
    yield {
        "node_name": "final_scorecard",
        "status": "completed",
        "data": final_scorecard,
        "final_scorecard": final_scorecard,
        "latency_ms": total_latency_ms,
        "telemetry": all_telemetry,
        "providers": providers,
    }
