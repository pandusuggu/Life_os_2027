from __future__ import annotations

from typing import Any, Literal
from pydantic import BaseModel, EmailStr, Field


# ---------- Auth & Settings ----------

class RegisterRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    email: EmailStr
    password: str = Field(..., min_length=6, max_length=128)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class SettingsUpdateRequest(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=100)
    wake_up_target: str | None = None
    study_durations: dict[str, int] | None = None
    xp_allocation: dict[str, int] | None = None
    gaming_weekday_target_min: int | None = Field(default=None, ge=0, le=300)
    gaming_weekday_max_min: int | None = Field(default=None, ge=0, le=300)
    gaming_weekend_target_min: int | None = Field(default=None, ge=0, le=360)
    gaming_weekend_max_min: int | None = Field(default=None, ge=0, le=360)
    donghua_start_date: str | None = None
    donghua_end_date: str | None = None
    movie_night_day: Literal["Saturday", "Sunday"] | None = None
    theme: Literal["dark", "light"] | None = None
    notifications_enabled: bool | None = None
    timezone: str | None = None
    rest_days: list[str] | None = None


# ---------- Daily Tasks ----------

class DailyTaskCreate(BaseModel):
    date: str | None = None
    title: str = Field(..., min_length=1, max_length=200)
    category: str = Field(default="habit")
    group: Literal["morning", "study", "additional", "custom"] = "custom"
    target: str = ""
    mandatory: bool = False
    xp_reward: int = Field(default=0, ge=0, le=100)


class DailyTaskToggle(BaseModel):
    completed: bool
    notes: str | None = None


class DailyTaskUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    category: str | None = None
    group: Literal["morning", "study", "additional", "custom"] | None = None
    target: str | None = None
    mandatory: bool | None = None
    xp_reward: int | None = Field(default=None, ge=0, le=100)


# ---------- Study Sessions & Timer ----------

class StudyTimerStart(BaseModel):
    category: Literal["dsa", "genai", "gate", "revision"]
    session_slot: str | None = None  # e.g. dsa_session, genai_session_1, etc.
    title: str = ""
    target_minutes: int = Field(default=60, ge=1, le=360)
    date: str | None = None


class StudySessionManualCreate(BaseModel):
    date: str
    category: Literal["dsa", "genai", "gate", "revision"]
    session_slot: str | None = None
    title: str = ""
    duration_minutes: int = Field(..., ge=1, le=600)
    completed: bool = True
    notes: str = ""


class StudySessionUpdate(BaseModel):
    title: str | None = None
    category: Literal["dsa", "genai", "gate", "revision"] | None = None
    duration_minutes: int | None = Field(default=None, ge=1, le=600)
    completed: bool | None = None
    notes: str | None = None


# ---------- DSA / GenAI / GATE Trackers ----------

class DsaProblemCreate(BaseModel):
    problem_name: str = Field(..., min_length=1, max_length=200)
    platform: str = Field(default="LeetCode", max_length=80)
    topic: str = Field(..., max_length=80)
    difficulty: Literal["Easy", "Medium", "Hard"] = "Medium"
    time_spent_min: int = Field(default=0, ge=0, le=600)
    solved: bool = False
    approach: str = ""
    mistakes: str = ""
    revision_status: Literal["Not Needed", "Needs Revision", "Revised"] = "Needs Revision"
    date: str | None = None


class DsaProblemUpdate(BaseModel):
    problem_name: str | None = None
    platform: str | None = None
    topic: str | None = None
    difficulty: Literal["Easy", "Medium", "Hard"] | None = None
    time_spent_min: int | None = Field(default=None, ge=0, le=600)
    solved: bool | None = None
    approach: str | None = None
    mistakes: str | None = None
    revision_status: Literal["Not Needed", "Needs Revision", "Revised"] | None = None


class GenAiTopicCreate(BaseModel):
    topic: str = Field(..., min_length=1, max_length=200)
    category: str = Field(..., max_length=100)
    concepts_learned: str = ""
    practical_exercises: str = ""
    time_spent_min: int = Field(default=0, ge=0, le=600)
    completion_status: Literal["Not Started", "In Progress", "Completed"] = "In Progress"
    notes: str = ""
    confidence_level: int = Field(default=3, ge=1, le=5)
    date: str | None = None


class GenAiTopicUpdate(BaseModel):
    topic: str | None = None
    category: str | None = None
    concepts_learned: str | None = None
    practical_exercises: str | None = None
    time_spent_min: int | None = Field(default=None, ge=0, le=600)
    completion_status: Literal["Not Started", "In Progress", "Completed"] | None = None
    notes: str | None = None
    confidence_level: int | None = Field(default=None, ge=1, le=5)


class GateTopicCreate(BaseModel):
    subject: str = Field(..., min_length=1, max_length=120)
    topic: str = Field(..., min_length=1, max_length=200)
    concepts_studied: str = ""
    pyq_attempted: int = Field(default=0, ge=0, le=1000)
    correct_answers: int = Field(default=0, ge=0, le=1000)
    incorrect_answers: int = Field(default=0, ge=0, le=1000)
    time_spent_min: int = Field(default=0, ge=0, le=600)
    revision_status: Literal["Not Started", "Needs Revision", "Revised"] = "Needs Revision"
    date: str | None = None


class GateTopicUpdate(BaseModel):
    subject: str | None = None
    topic: str | None = None
    concepts_studied: str | None = None
    pyq_attempted: int | None = Field(default=None, ge=0, le=1000)
    correct_answers: int | None = Field(default=None, ge=0, le=1000)
    incorrect_answers: int | None = Field(default=None, ge=0, le=1000)
    time_spent_min: int | None = Field(default=None, ge=0, le=600)
    revision_status: Literal["Not Started", "Needs Revision", "Revised"] | None = None


# ---------- Flashcards ----------

class FlashcardCreate(BaseModel):
    subject: str = Field(..., min_length=1, max_length=100)
    topic: str = Field(..., min_length=1, max_length=200)
    count: int = Field(..., ge=1, le=500)
    creation_date: str | None = None
    revision_status: Literal["Pending", "Reviewed", "Mastered"] = "Pending"
    notes: str = ""


class FlashcardUpdate(BaseModel):
    subject: str | None = None
    topic: str | None = None
    count: int | None = Field(default=None, ge=1, le=500)
    revision_status: Literal["Pending", "Reviewed", "Mastered"] | None = None
    notes: str | None = None


class FlashcardGenerateRequest(BaseModel):
    subject: str = Field(..., min_length=1, max_length=100)
    topic: str = Field(..., min_length=1, max_length=200)
    context: str = Field(default="", max_length=4000)
    count: int = Field(default=8, ge=1, le=25)
    difficulty: Literal["Easy", "Medium", "Hard", "Mixed"] = "Mixed"
    creation_date: str | None = None


# ---------- Journal ----------

class JournalEntryUpsert(BaseModel):
    date: str
    tasks_completed: str = ""
    concepts_learned: str = ""
    problems_encountered: str = ""
    mistakes_made: str = ""
    tomorrow_priorities: str = ""
    personal_reflection: str = ""
    physical_notebook_updated: bool = False


# ---------- Entertainment & Gaming ----------

class DonghuaRestrictionUpdate(BaseModel):
    start_date: str | None = None
    end_date: str | None = None
    status: Literal["active", "paused", "completed", "broken"] | None = None


class DonghuaCheckIn(BaseModel):
    date: str
    respected: bool


class GamingSessionManual(BaseModel):
    date: str
    game: str = "Solo Leveling Arise"
    duration_minutes: float = Field(..., gt=0, le=600)
    notes: str = ""


# ---------- Movies ----------

class MovieCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=250)
    language: str = Field(default="English", max_length=80)
    genre: str = Field(default="Drama", max_length=120)
    release_year: int | None = Field(default=None, ge=1888, le=2035)
    poster_url: str = ""
    watched: bool = False
    personal_rating: float | None = Field(default=None, ge=0, le=10)
    date_watched: str | None = None


class MovieUpdate(BaseModel):
    title: str | None = None
    language: str | None = None
    genre: str | None = None
    release_year: int | None = Field(default=None, ge=1888, le=2035)
    poster_url: str | None = None
    watched: bool | None = None
    personal_rating: float | None = Field(default=None, ge=0, le=10)
    date_watched: str | None = None


class MovieWatchConfirm(BaseModel):
    personal_rating: float | None = Field(default=None, ge=0, le=10)
    date_watched: str | None = None


class MovieSkipRequest(BaseModel):
    reason: str = ""


# ---------- Career ----------

class CareerActivityCreate(BaseModel):
    platform: Literal["LinkedIn", "Naukri"]
    activity_type: str = Field(..., min_length=1, max_length=100)
    title: str = Field(..., min_length=1, max_length=200)
    description: str = ""
    status: Literal["Pending", "In Progress", "Completed"] = "Completed"
    date: str | None = None
    next_reminder_date: str | None = None


class CareerActivityUpdate(BaseModel):
    activity_type: str | None = None
    title: str | None = None
    description: str | None = None
    status: Literal["Pending", "In Progress", "Completed"] | None = None
    next_reminder_date: str | None = None
