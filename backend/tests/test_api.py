from __future__ import annotations

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from mongomock_motor import AsyncMongoMockClient

from app.database import create_indexes, set_db
from app.main import app


@pytest_asyncio.fixture
async def client():
    mock_client = AsyncMongoMockClient()
    db = mock_client["lifeos_2027_test"]
    await create_indexes(db)
    set_db(db)
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac
    mock_client.close()


@pytest_asyncio.fixture
async def auth_headers(client: AsyncClient):
    res = await client.post(
        "/api/auth/register",
        json={"name": "Test User", "email": "test@lifeos2027.app", "password": "securepassword123"},
    )
    assert res.status_code == 201, res.text
    token = res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


@pytest.mark.asyncio
async def test_health(client: AsyncClient):
    res = await client.get("/api/health")
    assert res.status_code == 200
    assert res.json()["app"] == "LifeOS 2027"
    assert res.json()["timezone"] == "Asia/Kolkata"


@pytest.mark.asyncio
async def test_auth_flow(client: AsyncClient):
    res = await client.post(
        "/api/auth/register",
        json={"name": "Pandu", "email": "pandu@example.com", "password": "password123"},
    )
    assert res.status_code == 201
    # Duplicate registration fails
    dup = await client.post(
        "/api/auth/register",
        json={"name": "Pandu", "email": "pandu@example.com", "password": "password123"},
    )
    assert dup.status_code == 400
    # Login works
    login = await client.post(
        "/api/auth/login",
        json={"email": "pandu@example.com", "password": "password123"},
    )
    assert login.status_code == 200
    token = login.json()["access_token"]
    # Protected route requires token
    unauth = await client.get("/api/dashboard")
    assert unauth.status_code == 401
    me = await client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json()["email"] == "pandu@example.com"


@pytest.mark.asyncio
async def test_xp_idempotency_and_max_170(client: AsyncClient, auth_headers: dict):
    dash = await client.get("/api/dashboard?date=2027-01-01", headers=auth_headers)
    assert dash.status_code == 200
    data = dash.json()
    assert data["max_daily_xp"] == 170
    tasks = data["tasks"]
    assert len(tasks) == 13

    # Complete every task twice to ensure no duplicate XP awards
    for t in tasks:
        r1 = await client.patch(
            f"/api/tasks/{t['id']}/toggle",
            json={"completed": True},
            headers=auth_headers,
        )
        assert r1.status_code == 200
        r2 = await client.patch(
            f"/api/tasks/{t['id']}/toggle",
            json={"completed": True},
            headers=auth_headers,
        )
        assert r2.status_code == 200

    dash_after = await client.get("/api/dashboard?date=2027-01-01", headers=auth_headers)
    d2 = dash_after.json()
    assert d2["today_xp"] == 170
    assert d2["completion_pct"] == 100.0
    assert d2["level_info"]["total_xp"] == 170
    assert d2["level_info"]["level"] == 1

    # Uncheck one task and verify XP revoked cleanly
    wake_task = next(t for t in tasks if t["activity_key"] == "wake_up")
    await client.patch(f"/api/tasks/{wake_task['id']}/toggle", json={"completed": False}, headers=auth_headers)
    dash_revoked = await client.get("/api/dashboard?date=2027-01-01", headers=auth_headers)
    assert dash_revoked.json()["today_xp"] == 160


@pytest.mark.asyncio
async def test_heatmap_real_data_only(client: AsyncClient, auth_headers: dict):
    # Initially 0 active days (no fake data)
    hm0 = await client.get("/api/heatmap?year=2027&category=all", headers=auth_headers)
    assert hm0.status_code == 200
    assert len(hm0.json()["days"]) == 365
    assert hm0.json()["stats"]["total_active_days"] == 0

    # Complete a task on 2027-01-05
    tasks_res = await client.get("/api/tasks?date=2027-01-05", headers=auth_headers)
    t0 = tasks_res.json()["tasks"][0]
    await client.patch(f"/api/tasks/{t0['id']}/toggle", json={"completed": True}, headers=auth_headers)

    hm1 = await client.get("/api/heatmap?year=2027&category=all", headers=auth_headers)
    assert hm1.json()["stats"]["total_active_days"] == 1
    day_entry = next(d for d in hm1.json()["days"] if d["date"] == "2027-01-05")
    assert day_entry["completion_pct"] > 0
    assert day_entry["intensity"] >= 1


@pytest.mark.asyncio
async def test_movie_picker_empty_lock_skip_and_watch(client: AsyncClient, auth_headers: dict):
    # Empty collection handling
    status_res = await client.get("/api/movies/picker/current", headers=auth_headers)
    assert status_res.status_code == 200
    assert "Your movie collection is empty" in status_res.json()["empty_message"]

    sel_empty = await client.post("/api/movies/picker/select", headers=auth_headers)
    assert sel_empty.status_code == 404

    # Add two movies
    m1 = await client.post(
        "/api/movies",
        json={"title": "Interstellar", "language": "English", "genre": "Sci-Fi", "release_year": 2014},
        headers=auth_headers,
    )
    m2 = await client.post(
        "/api/movies",
        json={"title": "Inception", "language": "English", "genre": "Sci-Fi", "release_year": 2010},
        headers=auth_headers,
    )
    assert m1.status_code == 201 and m2.status_code == 201

    # Select one movie
    sel1 = await client.post("/api/movies/picker/select", headers=auth_headers)
    assert sel1.status_code == 200
    selection = sel1.json()["selection"]
    assert selection["status"] == "selected"

    # Second selection same weekend must be blocked (409)
    sel_dup = await client.post("/api/movies/picker/select", headers=auth_headers)
    assert sel_dup.status_code == 409

    # Skip with reason
    skip = await client.post(
        f"/api/movies/picker/{selection['id']}/skip",
        json={"reason": "Not in the mood"},
        headers=auth_headers,
    )
    assert skip.status_code == 200
    assert skip.json()["selection"]["status"] == "skipped"

    # Pick again & mark watched
    sel2 = await client.post("/api/movies/picker/select", headers=auth_headers)
    assert sel2.status_code == 200
    s2_id = sel2.json()["selection"]["id"]
    watch = await client.post(
        f"/api/movies/picker/{s2_id}/watch",
        json={"personal_rating": 9.5},
        headers=auth_headers,
    )
    assert watch.status_code == 200
    assert watch.json()["selection"]["status"] == "watched"


@pytest.mark.asyncio
async def test_study_dsa_genai_gate_flashcards_journal_gaming_career(client: AsyncClient, auth_headers: dict):
    # DSA
    d = await client.post(
        "/api/study/dsa",
        json={"date": "2027-01-02", "problem_name": "Two Sum", "platform": "LeetCode", "topic": "Arrays", "difficulty": "Easy", "solved": True},
        headers=auth_headers,
    )
    assert d.status_code == 201

    # GenAI
    g = await client.post(
        "/api/study/genai",
        json={"topic": "RAGAS Faithfulness", "category": "RAGAS evaluation", "confidence_level": 4},
        headers=auth_headers,
    )
    assert g.status_code == 201

    # GATE
    gt = await client.post(
        "/api/study/gate",
        json={"subject": "Operating System", "topic": "Paging", "pyq_attempted": 10, "correct_answers": 8, "incorrect_answers": 2},
        headers=auth_headers,
    )
    assert gt.status_code == 201

    # Manual study session
    ss = await client.post(
        "/api/study/sessions",
        json={"date": "2027-01-02", "category": "dsa", "session_slot": "dsa_session", "duration_minutes": 60, "completed": True},
        headers=auth_headers,
    )
    assert ss.status_code == 201

    # Flashcard
    fc = await client.post(
        "/api/flashcards",
        json={"subject": "GenAI Testing", "topic": "Hallucination metrics", "count": 12},
        headers=auth_headers,
    )
    assert fc.status_code == 201

    # Journal with mandatory checkbox sync
    j = await client.put(
        "/api/journal",
        json={
            "date": "2027-01-02",
            "concepts_learned": "RAGAS evaluation metrics",
            "physical_notebook_updated": True,
        },
        headers=auth_headers,
    )
    assert j.status_code == 200
    assert j.json()["entry"]["physical_notebook_updated"] is True

    # Gaming manual session
    gm = await client.post(
        "/api/entertainment/gaming/manual",
        json={"date": "2027-01-02", "duration_minutes": 30},
        headers=auth_headers,
    )
    assert gm.status_code == 201

    # Donghua restriction has 14 shows
    dr = await client.get("/api/entertainment/donghua", headers=auth_headers)
    assert dr.status_code == 200
    assert len(dr.json()["shows"]) == 14

    # Career
    c = await client.post(
        "/api/career",
        json={"platform": "LinkedIn", "activity_type": "Profile update", "title": "Updated headline"},
        headers=auth_headers,
    )
    assert c.status_code == 201

    # Analytics & CSV export
    an = await client.get("/api/analytics?period=year", headers=auth_headers)
    assert an.status_code == 200
    assert an.json()["learning"]["dsa_problems_solved"] == 1
    csv_res = await client.get("/api/export/daily-summaries", headers=auth_headers)
    assert csv_res.status_code == 200
    assert "date,completed_tasks" in csv_res.text
