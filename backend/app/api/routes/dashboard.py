from fastapi import APIRouter
from app.db.connection import get_db

router = APIRouter(
    prefix="/dashboard",
    tags=["Dashboard"]
)



@router.get("/stats")
def get_dashboard_stats():
    db = get_db()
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

@router.get("/analytics/navigation-trend")
def analytics_navigation_trend(days: int = 7):
    db = get_db()
    return db.get_navigation_trend_analytics(days)


@router.get("/analytics/qr-trend")
def analytics_qr_trend(days: int = 7):
    db = get_db()
    return db.get_qr_trend(days)


@router.get("/analytics/popular-destinations")
def analytics_popular_destinations(days: int = 7):
    db = get_db()
    return db.get_popular_destinations_analytics(days)


@router.get("/analytics/traffic-distribution")
def analytics_traffic_distribution(days: int = 7):
    db = get_db()
    return db.get_traffic_distribution(days)

@router.get("/debug/tables")
def debug_tables():
    db = get_db()

    return db.fetchall("""
        SELECT table_name
        FROM information_schema.tables
        WHERE table_schema='main'
    """)

@router.get("/debug/scanlogs")
def debug_scanlogs():
    db = get_db()

    return db.fetchall("""
        SELECT *
        FROM scan_logs
        ORDER BY scanned_at DESC
        LIMIT 20
    """)
