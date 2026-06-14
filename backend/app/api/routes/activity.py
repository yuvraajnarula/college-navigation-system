from fastapi import APIRouter
from app.db.connection import get_db

router = APIRouter(prefix="/activity", tags=["Activity"])

db = get_db()


@router.get("")
def get_activity_logs():
    return db.get_activity_logs()
