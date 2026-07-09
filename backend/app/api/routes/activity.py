from fastapi import APIRouter
from app.db.connection import get_db

router = APIRouter(prefix="/activity", tags=["Activity"])

@router.get("")
def get_activity_logs():
    db = get_db()
    return db.get_activity_logs()
