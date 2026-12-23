from datetime import datetime, timezone
from settings import DATA_DIR
import sqlite3

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from auth import get_current_admin

router = APIRouter(prefix="/admin", tags=["Administration"])

DATABASE = DATA_DIR / "community_places.db"


def get_connection():
    conn = sqlite3.connect(DATABASE, timeout=10)
    conn.row_factory = sqlite3.Row
    return conn


class RejectionRequest(BaseModel):
    reason: str = Field(min_length=3, max_length=500)


@router.get("/community/pending")
def list_pending(
    admin=Depends(get_current_admin)
):
    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT *
            FROM contributed_places
            WHERE approval_status = 'PENDING'
            ORDER BY created_at ASC, id ASC
            """
        ).fetchall()

    return {
        "count": len(rows),
        "results": [dict(row) for row in rows]
    }


@router.patch("/community/{place_id}/approve")
def approve_place(
    place_id: int,
    admin=Depends(get_current_admin)
):
    with get_connection() as conn:
        place = conn.execute("SELECT latitude, longitude FROM contributed_places WHERE id=? AND approval_status='PENDING'", (place_id,)).fetchone()
        if place and (place["latitude"] is None or place["longitude"] is None or not -90 <= place["latitude"] <= 90 or not -180 <= place["longitude"] <= 180):
            raise HTTPException(status_code=422, detail="A valid submitted map pin is required before approval")
        cursor = conn.execute(
            """
            UPDATE contributed_places
            SET approval_status = 'APPROVED',
                reviewed_by = ?,
                reviewed_at = ?,
                rejection_reason = NULL
            WHERE id = ?
              AND approval_status = 'PENDING'
            """,
            (
                admin["id"],
                datetime.now(timezone.utc).isoformat(),
                place_id
            )
        )
        conn.commit()

        if cursor.rowcount != 1:
            raise HTTPException(
                status_code=409,
                detail="Submission not found or not pending"
            )

    return {
        "success": True,
        "id": place_id,
        "status": "APPROVED"
    }


@router.patch("/community/{place_id}/reject")
def reject_place(
    place_id: int,
    request: RejectionRequest,
    admin=Depends(get_current_admin)
):
    reason = request.reason.strip()

    if len(reason) < 3:
        raise HTTPException(
            status_code=422,
            detail="A rejection reason is required"
        )

    with get_connection() as conn:
        cursor = conn.execute(
            """
            UPDATE contributed_places
            SET approval_status = 'REJECTED',
                reviewed_by = ?,
                reviewed_at = ?,
                rejection_reason = ?
            WHERE id = ?
              AND approval_status = 'PENDING'
            """,
            (
                admin["id"],
                datetime.now(timezone.utc).isoformat(),
                reason,
                place_id
            )
        )
        conn.commit()

        if cursor.rowcount != 1:
            raise HTTPException(
                status_code=409,
                detail="Submission not found or not pending"
            )

    return {
        "success": True,
        "id": place_id,
        "status": "REJECTED"
    }
