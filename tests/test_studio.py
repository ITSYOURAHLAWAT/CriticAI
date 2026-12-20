import json
from unittest.mock import AsyncMock

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from api import studio


def client(monkeypatch, replies):
    app = FastAPI()
    app.include_router(studio.studio_router(lambda *args: None))
    monkeypatch.setattr(studio, "local_encoder", lambda: None)
    monkeypatch.setattr(studio, "ask", AsyncMock(side_effect=replies))
    return TestClient(app)


def events(response):
    assert response.headers["content-type"].startswith("text/event-stream")
    return [json.loads(line[5:]) for line in response.text.splitlines() if line.startswith("data:")]


@pytest.mark.parametrize("quote, citation", [("twelve dollars", 1), ("free rides", 0)])
def test_document_quotes(monkeypatch, quote, citation):
    api = client(monkeypatch, [
        studio.Questions(questions=["What is the fee?"]),
        studio.AnswerBatch(answers=[studio.GroundedAnswer(answer="Twelve dollars.", quote=quote, source=1)]),
        studio.GradeBatch(grades=[studio.Assessment(relevance=9, faithfulness=8, reason="Correct amount.")]),
    ])
    frames = events(api.post("/api/studio/rag", files={
        "document": ("policy.txt", b"The monthly membership fee is twelve dollars per rider.")
    }))
    assert [f["stage"] for f in frames] == ["extract", "questions", "retrieve", "evaluate", "grade", "result", "complete"]
    assert frames[-2]["citation"] == citation
    assert frames[-2]["quote"] == (quote if citation else "")


def test_custom_question_and_abstention(monkeypatch):
    api = client(monkeypatch, [
        studio.AnswerBatch(answers=[studio.GroundedAnswer(answer="Not specified.", quote="", source=0)]),
        studio.GradeBatch(grades=[studio.Assessment(relevance=10, faithfulness=10, reason="Correct abstention.")]),
    ])
    frames = events(api.post("/api/studio/rag", data={"question": "How old is the club?"},
                             files={"document": ("policy.md", b"Club hours are 8am to 6pm on Monday through Friday.")}))
    assert frames[-2]["question"] == "How old is the club?"
    assert frames[-2]["citation"] == 0


def test_retrieval(monkeypatch):
    monkeypatch.setattr(studio, "local_encoder", lambda: None)
    chunks = [{"text": "orchard apples"}, {"text": "canoe paddle"}, {"text": "train ticket"}, {"text": "road bike"}]
    _, matches = studio.retrieve(chunks, ["bike", "canoe"])
    assert matches[0][0] == chunks[3]
    assert matches[1][0] == chunks[1]
    assert len(matches[1]) == 3


def test_invalid_file(monkeypatch):
    api = client(monkeypatch, [])
    frames = events(api.post("/api/studio/rag", files={"document": ("broken.pdf", b"broken")}))
    assert frames[-1]["stage"] == "error"
    studio.ask.assert_not_called()


def test_blind_scores_are_mapped_back(monkeypatch):
    monkeypatch.setattr(studio.secrets.SystemRandom, "sample", lambda *_: ["revision", "original"])
    def score(n):
        return studio.Rating(relevance=n, accuracy=n, clarity=n, reason="Test")
    api = client(monkeypatch, [
        studio.Revision(prompt="Write a concise summary", changes=["Be concise"]),
        studio.Answer(answer="First"), studio.Answer(answer="Second"),
        studio.Comparison(a=score(4), b=score(8)),
    ])
    frames = events(api.post("/api/studio/optimize", json={"prompt": "Summarize", "example": "Example"}))
    assert [f["stage"] for f in frames] == ["rewrite", "compare", "answer", "answer", "judge", "complete"]
    assert frames[-1]["ratings"]["revision"]["accuracy"] == 4
    assert frames[-1]["ratings"]["original"]["accuracy"] == 8
    assert studio.ask.call_args.args[-1]["a"] == "Second"


def test_prompt_validation_and_error(monkeypatch):
    api = client(monkeypatch, [studio.StudioError("Quota reached")])
    assert api.post("/api/studio/optimize", json={"prompt": " "}).status_code == 422
    frames = events(api.post("/api/studio/optimize", json={"prompt": "Summarize"}))
    assert frames[-1] == {"stage": "error", "message": "Quota reached"}
