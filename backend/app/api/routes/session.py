import os
import uuid
import threading
from datetime import datetime, timedelta, timezone
from typing import List, Optional, Dict, Any
 
from dotenv import load_dotenv
from pymongo import MongoClient, ASCENDING, DESCENDING
from pymongo.errors import DuplicateKeyError
 
from app.schemas.User import UserRole
from app.core.security import get_password_hash
 
load_dotenv()
os.environ.setdefault("HOME", "/tmp")
 
 
class DatabaseService:
    def __init__(self, mongo_uri: str = None, db_name: str = None):
        """
        mongo_uri defaults to the `DB_URI` env var.
        db_name defaults to the `mongodb_db` env var, or "campus_navigation".
        """
        if mongo_uri is None:
            mongo_uri = os.getenv("DB_URI")
            if not mongo_uri:
                raise RuntimeError(
                    "The 'DB_URI' environment variable must be set."
                )
        if db_name is None:
            db_name = os.getenv("mongodb_db", "campus_navigation")
 
        self.mongo_uri = mongo_uri
        self.db_name = db_name
        self.client: Optional[MongoClient] = None
        self.db = None
        self.lock = threading.Lock()
        # IMPORTANT: do NOT call init_db() here — call it explicitly on first use
 
    def init_db(self):
        """
        Opens the Mongo connection and ensures indexes exist.
        Does NOT seed default users — that's still a one-time job, run
        manually, never on a serverless cold start.
        """
        with self.lock:
            if self.client is not None:
                return
            self.client = MongoClient(self.mongo_uri)
            self.db = self.client[self.db_name]
            self._ensure_indexes()
 
    def _ensure_indexes(self):
        users = self.db.users
        users.create_index("uuid", unique=True)
        users.create_index("email", unique=True)
        users.create_index("username", unique=True)
 
        self.db.activity_logs.create_index([("created_at", DESCENDING)])
        self.db.activity_logs.create_index("user_uuid")
 
        self.db.navigation_logs.create_index([("started_at", DESCENDING)])
        self.db.navigation_logs.create_index("user_uuid")
        self.db.navigation_logs.create_index("end_location")
 
        self.db.scan_logs.create_index([("scanned_at", DESCENDING)])
        self.db.scan_logs.create_index("qr_id")
 
        self.db.qr_codes.create_index("id", unique=True)
 
        self.db.events.create_index("id", unique=True)
        self.db.events.create_index("start_time")
 
        self.db.user_sessions.create_index("session_id", unique=True)
        self.db.user_sessions.create_index("expires_at")
 
    # ------------------------------------------------------------------
    # Users
    # ------------------------------------------------------------------
 
    @staticmethod
    def _user_doc_to_dict(doc: Dict[str, Any]) -> Dict[str, Any]:
        return {
            "uuid": doc["uuid"],
            "username": doc["username"],
            "email": doc["email"],
            "full_name": doc["full_name"],
            "hashed_password": doc["hashed_password"],
            "role": UserRole(doc["role"]),
            "campus_id": doc.get("campus_id"),
            "coords": doc.get("coords") or [0.0, 0.0],
            "is_active": doc.get("is_active", True),
        }
 
    def get_user_by_email(self, email: str):
        doc = self.db.users.find_one({"email": email, "is_active": True})
        return self._user_doc_to_dict(doc) if doc else None
 
    def get_user_by_username(self, username: str):
        doc = self.db.users.find_one({"username": username, "is_active": True})
        return self._user_doc_to_dict(doc) if doc else None
 
    def get_user_by_uuid(self, user_uuid: str):
        doc = self.db.users.find_one({"uuid": user_uuid, "is_active": True})
        return self._user_doc_to_dict(doc) if doc else None
 
    def create_user(self, user_data: Dict[str, Any]):
        user_uuid = str(uuid.uuid4())
        now = datetime.now(timezone.utc)
 
        doc = {
            "uuid": user_uuid,
            "username": user_data["username"],
            "email": user_data["email"],
            "full_name": user_data["full_name"],
            "hashed_password": get_password_hash(user_data["password"]),
            "role": user_data["role"].value,
            "campus_id": user_data.get("campus_id"),
            "coords": user_data.get("coords", [0.0, 0.0]),
            "is_active": True,
            "created_at": now,
            "updated_at": now,
        }
 
        try:
            self.db.users.insert_one(doc)
        except DuplicateKeyError as e:
            raise ValueError(f"User with this email or username already exists: {e}")
 
        return self.get_user_by_uuid(user_uuid)
 
    def update_user_coords(self, user_uuid: str, coords: List[float]):
        self.db.users.update_one(
            {"uuid": user_uuid},
            {"$set": {"coords": coords, "updated_at": datetime.now(timezone.utc)}},
        )
 
    def update_user_profile(self, user_uuid: str, update_data: Dict[str, Any]):
        allowed = ["username", "full_name", "campus_id", "coords"]
        updates = {
            key: update_data[key]
            for key in allowed
            if key in update_data and update_data[key] is not None
        }
 
        if updates:
            updates["updated_at"] = datetime.now(timezone.utc)
            self.db.users.update_one({"uuid": user_uuid}, {"$set": updates})
 
    def get_all_users(self, limit: int = 100, offset: int = 0):
        cursor = (
            self.db.users.find({"is_active": True})
            .sort("created_at", DESCENDING)
            .skip(offset)
            .limit(limit)
        )
 
        users = []
        for doc in cursor:
            users.append({
                "uuid": doc["uuid"],
                "username": doc["username"],
                "email": doc["email"],
                "full_name": doc["full_name"],
                "role": UserRole(doc["role"]),
                "campus_id": doc.get("campus_id"),
                "coords": doc.get("coords") or [0.0, 0.0],
                "created_at": doc.get("created_at"),
            })
        return users
 
    def deactivate_user(self, user_uuid: str):
        self.db.users.update_one(
            {"uuid": user_uuid},
            {"$set": {"is_active": False, "updated_at": datetime.now(timezone.utc)}},
        )
 
    def get_user_stats(self):
        pipeline = [
            {
                "$group": {
                    "_id": None,
                    "total_users": {"$sum": 1},
                    "active_users": {
                        "$sum": {"$cond": [{"$eq": ["$is_active", True]}, 1, 0]}
                    },
                    "students": {
                        "$sum": {"$cond": [{"$eq": ["$role", "student"]}, 1, 0]}
                    },
                    "staff": {
                        "$sum": {"$cond": [{"$eq": ["$role", "staff"]}, 1, 0]}
                    },
                    "faculty": {
                        "$sum": {"$cond": [{"$eq": ["$role", "faculty"]}, 1, 0]}
                    },
                    "admins": {
                        "$sum": {"$cond": [{"$eq": ["$role", "admin"]}, 1, 0]}
                    },
                    "hostellers": {
                        "$sum": {"$cond": [{"$eq": ["$role", "hosteller"]}, 1, 0]}
                    },
                }
            }
        ]
        result = list(self.db.users.aggregate(pipeline))
        if not result:
            return {
                "total_users": 0, "active_users": 0, "students": 0,
                "staff": 0, "faculty": 0, "admins": 0, "hostellers": 0,
            }
        r = result[0]
        return {
            "total_users": r["total_users"],
            "active_users": r["active_users"],
            "students": r["students"],
            "staff": r["staff"],
            "faculty": r["faculty"],
            "admins": r["admins"],
            "hostellers": r["hostellers"],
        }
 
    # ------------------------------------------------------------------
    # Activity logs
    # ------------------------------------------------------------------
 
    def log_activity(self, user_uuid, action_type, description):
        self.db.activity_logs.insert_one({
            "id": str(uuid.uuid4()),
            "user_uuid": user_uuid,
            "action_type": action_type,
            "description": description,
            "created_at": datetime.now(timezone.utc),
        })
 
    def get_activity_logs(self, limit=100):
        pipeline = [
            {"$sort": {"created_at": DESCENDING}},
            {"$limit": limit},
            {
                "$lookup": {
                    "from": "users",
                    "localField": "user_uuid",
                    "foreignField": "uuid",
                    "as": "user",
                }
            },
            {
                "$addFields": {
                    "user_name": {
                        "$arrayElemAt": ["$user.full_name", 0]
                    }
                }
            },
        ]
        rows = list(self.db.activity_logs.aggregate(pipeline))
        return [
            {
                "id": row["id"],
                "action_type": row["action_type"],
                "description": row["description"],
                "created_at": row.get("created_at"),
                "user_name": row.get("user_name"),
            }
            for row in rows
        ]
 
    # ------------------------------------------------------------------
    # Dashboard / analytics
    # ------------------------------------------------------------------
 
    def get_dashboard_stats(self):
        total_users = self.db.users.count_documents({"is_active": True})
        active_sessions = self.db.user_sessions.count_documents({})
        total_events = self.db.events.count_documents({})
        total_qr_codes = self.db.qr_codes.count_documents({})
 
        return {
            "total_users": total_users,
            "active_sessions": active_sessions,
            "total_events": total_events,
            "total_qr_codes": total_qr_codes,
        }
 
    # ------------------------------------------------------------------
    # Navigation logs
    # ------------------------------------------------------------------
 
    def log_navigation(self, user_uuid, start_location, end_location):
        self.db.navigation_logs.insert_one({
            "id": str(uuid.uuid4()),
            "user_uuid": user_uuid,
            "start_location": start_location,
            "end_location": end_location,
            "started_at": datetime.now(timezone.utc),
        })
 
    def get_popular_destinations(self, limit=10):
        pipeline = [
            {"$group": {"_id": "$end_location", "total": {"$sum": 1}}},
            {"$sort": {"total": DESCENDING}},
            {"$limit": limit},
        ]
        rows = list(self.db.navigation_logs.aggregate(pipeline))
        return [{"destination": row["_id"], "count": row["total"]} for row in rows]
 
    def get_navigation_trend(self):
        pipeline = [
            {
                "$group": {
                    "_id": {
                        "$dateToString": {"format": "%Y-%m-%d", "date": "$started_at"}
                    },
                    "count": {"$sum": 1},
                }
            },
            {"$sort": {"_id": ASCENDING}},
        ]
        rows = list(self.db.navigation_logs.aggregate(pipeline))
        return [{"date": row["_id"], "count": row["count"]} for row in rows]
 
    def get_navigation_trend_analytics(self, days=7):
        since = datetime.now(timezone.utc) - timedelta(days=days)
        pipeline = [
            {"$match": {"started_at": {"$gte": since}}},
            {
                "$group": {
                    "_id": {
                        "$dateToString": {"format": "%Y-%m-%d", "date": "$started_at"}
                    },
                    "count": {"$sum": 1},
                }
            },
            {"$sort": {"_id": ASCENDING}},
        ]
        rows = list(self.db.navigation_logs.aggregate(pipeline))
        return [{"label": row["_id"], "count": row["count"]} for row in rows]
 
    def get_qr_trend(self, days=7):
        since = datetime.now(timezone.utc) - timedelta(days=days)
        pipeline = [
            {"$match": {"scanned_at": {"$gte": since}}},
            {
                "$group": {
                    "_id": {
                        "$dateToString": {"format": "%Y-%m-%d", "date": "$scanned_at"}
                    },
                    "count": {"$sum": 1},
                }
            },
            {"$sort": {"_id": ASCENDING}},
        ]
        rows = list(self.db.scan_logs.aggregate(pipeline))
        return [{"label": row["_id"], "count": row["count"]} for row in rows]
 
    def get_popular_destinations_analytics(self, days=7):
        since = datetime.now(timezone.utc) - timedelta(days=days)
        pipeline = [
            {"$match": {"started_at": {"$gte": since}}},
            {"$group": {"_id": "$end_location", "total": {"$sum": 1}}},
            {"$sort": {"total": DESCENDING}},
            {"$limit": 10},
        ]
        rows = list(self.db.navigation_logs.aggregate(pipeline))
        return [{"destination": row["_id"], "count": row["total"]} for row in rows]
 
    def get_traffic_distribution(self, days=7):
        since = datetime.now(timezone.utc) - timedelta(days=days)
        pipeline = [
            {"$match": {"started_at": {"$gte": since}}},
            {"$group": {"_id": "$end_location", "total": {"$sum": 1}}},
            {"$sort": {"total": DESCENDING}},
            {"$limit": 4},
        ]
        rows = list(self.db.navigation_logs.aggregate(pipeline))
        total_count = sum(row["total"] for row in rows)
 
        if total_count == 0:
            return []
 
        return [
            {
                "name": row["_id"],
                "percentage": round((row["total"] / total_count) * 100, 1),
            }
            for row in rows
        ]
 
    def get_navigation_logs(self):
        cursor = self.db.navigation_logs.find().sort("started_at", DESCENDING)
        return [
            {
                "start": row["start_location"],
                "end": row["end_location"],
                "started_at": str(row.get("started_at")),
            }
            for row in cursor
        ]
 
    # ------------------------------------------------------------------
    # QR scans
    # ------------------------------------------------------------------
 
    def log_qr_scan(self, user_uuid, qr_id, location_name):
        self.db.scan_logs.insert_one({
            "id": str(uuid.uuid4()),
            "user_uuid": user_uuid,
            "qr_id": qr_id,
            "location_name": location_name,
            "scanned_at": datetime.now(timezone.utc),
        })
 
        self.db.qr_codes.update_one(
            {"id": qr_id},
            {"$inc": {"total_scans": 1}},
        )
 
    # ------------------------------------------------------------------
    # Debug helpers (used by dashboard debug routes)
    # ------------------------------------------------------------------
 
    def list_collections(self):
        return self.db.list_collection_names()
 
    def get_recent_scan_logs(self, limit=20):
        cursor = (
            self.db.scan_logs.find({}, {"_id": 0})
            .sort("scanned_at", DESCENDING)
            .limit(limit)
        )
        return list(cursor)
 
    def close(self):
        if self.client:
            self.client.close()
 
 
# Global singleton — not initialised until get_db() is called.
_db_service = None
_db_service_lock = threading.Lock()
 
 
def get_db():
    """Returns a DatabaseService instance, initialising it on first call.
 
    Same double-checked-locking pattern as the DuckDB version: the
    module-level _db_service is only ever assigned AFTER init_db() has
    fully opened the connection and built indexes, so a concurrent
    caller can never observe a half-initialised instance.
    """
    global _db_service
    if _db_service is None:
        with _db_service_lock:
            if _db_service is None:
                svc = DatabaseService()
                svc.init_db()
                _db_service = svc
    return _db_service
