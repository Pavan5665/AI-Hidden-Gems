"""Authenticated activity history and administrator submission notifications."""
import json
from datetime import datetime, timezone
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field, ConfigDict

from auth import get_current_user, get_current_admin, get_db
from admin import get_connection

router = APIRouter()


class ActivityEvent(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    event_id: UUID
    action: Literal["visit", "search", "view", "save", "unsave"]
    destination: str = Field(default="", max_length=200)
    destination_id: str = Field(default="", max_length=100)
    budget: float | None = Field(default=None, gt=0)
    duration: int | None = Field(default=None, ge=1)
    activity: str = Field(default="", max_length=100)
    month: str = Field(default="", max_length=40)
    destination_type: str = Field(default="", max_length=100)


@router.post("/activity")
def record_activity(event: ActivityEvent, user=Depends(get_current_user)):
    details = event.model_dump(exclude={"event_id", "action"}, exclude_none=True)
    with get_db() as connection:
        connection.execute(
            "INSERT OR IGNORE INTO user_activity(user_id,event_id,action,details,created_at) VALUES(?,?,?,?,?)",
            (user["id"], str(event.event_id), event.action, json.dumps(details),
             datetime.now(timezone.utc).isoformat()),
        )
    return {"success": True}


def read_activity(user_id, limit, offset):
    where = "WHERE a.user_id=?" if user_id is not None else ""
    params = (user_id,) if user_id is not None else ()
    with get_db() as connection:
        total = connection.execute(
            f"SELECT count(*) FROM user_activity a {where}", params
        ).fetchone()[0]
        rows = connection.execute(
            f"""SELECT a.*,u.name,u.email FROM user_activity a
                JOIN users u ON u.id=a.user_id {where}
                ORDER BY a.id DESC LIMIT ? OFFSET ?""", (*params, limit, offset)
        ).fetchall()
    return {"total": total, "results": [
        {**dict(row), "details": json.loads(row["details"])} for row in rows
    ]}


@router.get("/activity/me")
def my_history(limit: int = Query(30, ge=1, le=100),
               offset: int = Query(0, ge=0), user=Depends(get_current_user)):
    result = read_activity(user["id"], limit, offset)
    with get_connection() as connection:
        result["approved_contribution_count"] = connection.execute(
            """SELECT COUNT(*) FROM contributed_places
               WHERE contributor_user_id=? AND approval_status='APPROVED'""",
            (user["id"],),
        ).fetchone()[0]
        result["submissions"] = [dict(row) for row in connection.execute(
            """SELECT id,destination,approval_status,created_at,rejection_reason
               FROM contributed_places WHERE contributor_user_id=? ORDER BY id DESC LIMIT 100""",
            (user["id"],),
        )]
    return result


@router.get("/admin/activity")
def admin_history(limit: int = Query(30, ge=1, le=100),
                  offset: int = Query(0, ge=0),
                  user_id: int | None = Query(None, ge=1),
                  user=Depends(get_current_admin)):
    return read_activity(user_id, limit, offset)


@router.get("/admin/notifications")
def notifications(user=Depends(get_current_admin)):
    with get_db() as connection:
        row = connection.execute(
            "SELECT last_submission_id FROM notification_reads WHERE user_id=?", (user["id"],)
        ).fetchone()
    last_seen = row[0] if row else 0
    with get_connection() as connection:
        rows = connection.execute(
            """SELECT id,destination,contributor_name,contributor_user_id,created_at,approval_status
               FROM contributed_places ORDER BY id DESC LIMIT 100"""
        ).fetchall()
        unread = connection.execute(
            "SELECT count(*) FROM contributed_places WHERE id>?", (last_seen,)
        ).fetchone()[0]
    return {"unread": unread, "results": [
        {**dict(row), "unread": row["id"] > last_seen} for row in rows
    ]}


class ReadNotifications(BaseModel):
    through_id: int = Field(ge=0)


@router.post("/admin/notifications/read")
def mark_read(request: ReadNotifications, user=Depends(get_current_admin)):
    with get_connection() as connection:
        latest = connection.execute("SELECT coalesce(max(id),0) FROM contributed_places").fetchone()[0]
    through = min(request.through_id, latest)
    with get_db() as connection:
        connection.execute(
            """INSERT INTO notification_reads(user_id,last_submission_id) VALUES(?,?)
               ON CONFLICT(user_id) DO UPDATE SET last_submission_id=
               max(last_submission_id,excluded.last_submission_id)""", (user["id"], through)
        )
    return {"success": True}
