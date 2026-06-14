from fastapi import APIRouter
from app.db.connection import get_db

router = APIRouter(
    prefix="/dashboard",
    tags=["Dashboard"]
)

db = get_db()


@router.get("/stats")
def get_dashboard_stats():
    return db.get_dashboard_stats()

@router.get("/navigation-test")
def navigation_test():
    db = get_db()
    return db.get_navigation_logs()

@router.get("/popular-destinations")
def popular_destinations():
    db = get_db()
    return db.get_popular_destinations()

@router.get("/navigation-trend")
def navigation_trend():
    db = get_db()
    return db.get_navigation_trend()
