import duckdb
import uuid
from typing import List, Optional, Dict, Any
from app.schemas.User import UserRole
from app.core.security import get_password_hash
import threading
import os
from dotenv import load_dotenv

load_dotenv()
os.environ.setdefault("HOME", "/tmp")


class DatabaseService:
    def __init__(self, db_path: str = None):
        """
        db_path should be a MotherDuck connection string, e.g.:
            md:campus_navigation?motherduck_token=YOUR_TOKEN

        Built from the 'db' and 'motherduck_token' environment variables.
        Set these in Vercel's project settings — never hardcode the token.
        """
        if db_path is None:
            db_name = os.getenv("db")
            token = os.getenv("motherduck_token")
            if not db_name or not token:
                raise RuntimeError(
                    "Both 'db' and 'motherduck_token' environment variables "
                    "must be set (e.g. db=campus_navigation, "
                    "motherduck_token=<your token>)."
                )
            db_path = f"md:{db_name}?motherduck_token={token}"

        # NOTE: DuckDB has no "foreign_keys" configuration parameter — do not
        # append one to the connection string or PRAGMA it. Doing so raises:
        #   CatalogException: unrecognized configuration parameter "foreign_keys"
        # DuckDB's FK constraint model has no SQLite-style enable/disable toggle.

        self.db_path = db_path
        self.conn = None
        self.lock = threading.Lock()
        # IMPORTANT: do NOT call init_db() here – call it explicitly on first use

    def init_db(self):
        """
        Opens the connection to MotherDuck. Does NOT create tables or seed
        default users — that's a one-time job handled by migrate.py, run
        manually (or via a deploy hook), never on a serverless cold start.
        """
        with self.lock:
            if self.conn is not None:
                # Already initialised
                return
            self.conn = duckdb.connect(self.db_path, read_only=False)

    def execute(self, query, params=None):
        with self.lock:
            if params:
                return self.conn.execute(query, params)
            return self.conn.execute(query)

    def fetchone(self, query, params=None):
        with self.lock:
            if params:
                return self.conn.execute(query, params).fetchone()
            return self.conn.execute(query).fetchone()

    def fetchall(self, query, params=None):
        with self.lock:
            if params:
                return self.conn.execute(query, params).fetchall()
            return self.conn.execute(query).fetchall()

    def get_user_by_email(self, email: str):
        result = self.fetchone("""
            SELECT uuid, username, email, full_name, hashed_password, role, campus_id, coords, is_active
            FROM users WHERE email = ? AND is_active = TRUE
        """, (email,))

        if result:
            return {
                "uuid": result[0],
                "username": result[1],
                "email": result[2],
                "full_name": result[3],
                "hashed_password": result[4],
                "role": UserRole(result[5]),
                "campus_id": result[6],
                "coords": result[7] or [0.0, 0.0],
                "is_active": result[8]
            }
        return None

    def get_user_by_username(self, username: str):
        result = self.fetchone("""
            SELECT uuid, username, email, full_name, hashed_password, role, campus_id, coords, is_active
            FROM users WHERE username = ? AND is_active = TRUE
        """, (username,))

        if result:
            return {
                "uuid": result[0],
                "username": result[1],
                "email": result[2],
                "full_name": result[3],
                "hashed_password": result[4],
                "role": UserRole(result[5]),
                "campus_id": result[6],
                "coords": result[7] or [0.0, 0.0],
                "is_active": result[8]
            }
        return None

    def get_user_by_uuid(self, user_uuid: str):
        result = self.fetchone("""
            SELECT uuid, username, email, full_name, hashed_password, role, campus_id, coords, is_active
            FROM users WHERE uuid = ? AND is_active = TRUE
        """, (user_uuid,))

        if result:
            return {
                "uuid": result[0],
                "username": result[1],
                "email": result[2],
                "full_name": result[3],
                "hashed_password": result[4],
                "role": UserRole(result[5]),
                "campus_id": result[6],
                "coords": result[7] or [0.0, 0.0],
                "is_active": result[8]
            }
        return None

    def create_user(self, user_data: Dict[str, Any]):
        user_uuid = str(uuid.uuid4())

        self.execute("""
            INSERT INTO users
            (uuid, username, email, full_name, hashed_password, role, campus_id, coords, is_active)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            user_uuid,
            user_data["username"],
            user_data["email"],
            user_data["full_name"],
            get_password_hash(user_data["password"]),
            user_data["role"].value,
            user_data.get("campus_id"),
            user_data.get("coords", [0.0, 0.0]),
            True
        ))

        return self.get_user_by_uuid(user_uuid)

    def update_user_coords(self, user_uuid: str, coords: List[float]):
        self.execute("""
            UPDATE users
            SET coords = ?, updated_at = CURRENT_TIMESTAMP
            WHERE uuid = ?
        """, (coords, user_uuid))

    def update_user_profile(self, user_uuid: str, update_data: Dict[str, Any]):
        allowed = ["username", "full_name", "campus_id", "coords"]
        fields = []
        values = []

        for key in allowed:
            if key in update_data and update_data[key] is not None:
                fields.append(f"{key} = ?")
                values.append(update_data[key])

        if fields:
            values.append(user_uuid)
            query = f"UPDATE users SET {', '.join(fields)}, updated_at = CURRENT_TIMESTAMP WHERE uuid = ?"
            self.execute(query, values)

    def get_all_users(self, limit: int = 100, offset: int = 0):
        results = self.fetchall("""
            SELECT uuid, username, email, full_name, role, campus_id, coords, created_at
            FROM users
            WHERE is_active = TRUE
            ORDER BY created_at DESC
            LIMIT ? OFFSET ?
        """, (limit, offset))

        users = []
        for r in results:
            users.append({
                "uuid": r[0],
                "username": r[1],
                "email": r[2],
                "full_name": r[3],
                "role": UserRole(r[4]),
                "campus_id": r[5],
                "coords": r[6] or [0.0, 0.0],
                "created_at": r[7]
            })
        return users

    def deactivate_user(self, user_uuid: str):
        self.execute("""
            UPDATE users
            SET is_active = FALSE, updated_at = CURRENT_TIMESTAMP
            WHERE uuid = ?
        """, (user_uuid,))

    def get_user_stats(self):
        r = self.fetchone("""
            SELECT
                COUNT(*) as total_users,
                COUNT(CASE WHEN is_active = TRUE THEN 1 END),
                COUNT(CASE WHEN role = 'student' THEN 1 END),
                COUNT(CASE WHEN role = 'staff' THEN 1 END),
                COUNT(CASE WHEN role = 'faculty' THEN 1 END),
                COUNT(CASE WHEN role = 'admin' THEN 1 END),
                COUNT(CASE WHEN role = 'hosteller' THEN 1 END)
            FROM users
        """)

        return {
            "total_users": r[0],
            "active_users": r[1],
            "students": r[2],
            "staff": r[3],
            "faculty": r[4],
            "admins": r[5],
            "hostellers": r[6]
        }

    def log_activity(self, user_uuid, action_type, description):
        self.execute("""
            INSERT INTO activity_logs (
                id,
                user_uuid,
                action_type,
                description
            )
            VALUES (?, ?, ?, ?)
        """, (
            str(uuid.uuid4()),
            user_uuid,
            action_type,
            description
        ))

    def get_activity_logs(self, limit=100):
        rows = self.fetchall("""
            SELECT
                activity_logs.id,
                activity_logs.action_type,
                activity_logs.description,
                activity_logs.created_at,
                users.full_name
            FROM activity_logs
            LEFT JOIN users
            ON users.uuid = activity_logs.user_uuid
            ORDER BY activity_logs.created_at DESC
            LIMIT ?
        """, (limit,))

        return [
            {
                "id": row[0],
                "action_type": row[1],
                "description": row[2],
                "created_at": row[3],
                "user_name": row[4]
            }
            for row in rows
        ]

    def get_dashboard_stats(self):
        total_users_row = self.fetchone("""
            SELECT COUNT(*)
            FROM users
            WHERE is_active = TRUE
        """)

        active_sessions_row = self.fetchone("""
            SELECT COUNT(*)
            FROM user_sessions
        """)

        total_events_row = self.fetchone("""
            SELECT COUNT(*)
            FROM events
        """)

        total_qr_codes_row = self.fetchone("""
            SELECT COUNT(*)
            FROM qr_codes
        """)

        return {
            "total_users": total_users_row[0] if total_users_row else 0,
            "active_sessions": active_sessions_row[0] if active_sessions_row else 0,
            "total_events": total_events_row[0] if total_events_row else 0,
            "total_qr_codes": total_qr_codes_row[0] if total_qr_codes_row else 0
        }

    def log_navigation(self, user_uuid, start_location, end_location):
        self.execute("""
            INSERT INTO navigation_logs (
                id,
                user_uuid,
                start_location,
                end_location
            )
            VALUES (?, ?, ?, ?)
        """, (
            str(uuid.uuid4()),
            user_uuid,
            start_location,
            end_location
        ))

    def get_popular_destinations(self, limit=10):
        rows = self.fetchall("""
            SELECT
                end_location,
                COUNT(*) as total
            FROM navigation_logs
            GROUP BY end_location
            ORDER BY total DESC
            LIMIT ?
        """, (limit,))

        return [{"destination": row[0], "count": row[1]} for row in rows]

    def get_navigation_trend(self):
        rows = self.fetchall("""
            SELECT
                DATE(started_at),
                COUNT(*)
            FROM navigation_logs
            GROUP BY DATE(started_at)
            ORDER BY DATE(started_at)
        """)

        return [{"date": str(row[0]), "count": row[1]} for row in rows]

    def get_navigation_trend_analytics(self, days=7):
        rows = self.fetchall("""
            SELECT
                DATE(started_at) as day,
                COUNT(*) as total
            FROM navigation_logs
            WHERE DATE(started_at) >= CURRENT_DATE - ?
            GROUP BY day
            ORDER BY day
        """, (days,))

        return [{"label": str(row[0]), "count": row[1]} for row in rows]

    def get_qr_trend(self, days=7):
        rows = self.fetchall("""
            SELECT
                DATE(scanned_at) as day,
                COUNT(*) as total
            FROM scan_logs
            WHERE DATE(scanned_at) >= CURRENT_DATE - ?
            GROUP BY day
            ORDER BY day
        """, (days,))

        return [{"label": str(row[0]), "count": row[1]} for row in rows]

    def get_popular_destinations_analytics(self, days=7):
        rows = self.fetchall("""
            SELECT
                end_location,
                COUNT(*) as total
            FROM navigation_logs
            WHERE DATE(started_at) >= CURRENT_DATE - ?
            GROUP BY end_location
            ORDER BY total DESC
            LIMIT 10
        """, (days,))

        return [{"destination": row[0], "count": row[1]} for row in rows]

    def get_traffic_distribution(self, days=7):
        rows = self.fetchall("""
            SELECT
                end_location,
                COUNT(*) as total
            FROM navigation_logs
            WHERE DATE(started_at) >= CURRENT_DATE - ?
            GROUP BY end_location
            ORDER BY total DESC
            LIMIT 4
        """, (days,))

        total_count = sum(row[1] for row in rows)

        if total_count == 0:
            return []

        return [
            {
                "name": row[0],
                "percentage": round((row[1] / total_count) * 100, 1)
            }
            for row in rows
        ]

    def get_navigation_logs(self):
        rows = self.fetchall("""
            SELECT
                start_location,
                end_location,
                started_at
            FROM navigation_logs
            ORDER BY started_at DESC
        """)

        return [
            {"start": row[0], "end": row[1], "started_at": str(row[2])}
            for row in rows
        ]

    def log_qr_scan(self, user_uuid, qr_id, location_name):
        self.execute("""
            INSERT INTO scan_logs (
                id,
                user_uuid,
                qr_id,
                location_name
            )
            VALUES (?, ?, ?, ?)
        """, (
            str(uuid.uuid4()),
            user_uuid,
            qr_id,
            location_name
        ))

        self.execute("""
            UPDATE qr_codes
            SET total_scans = total_scans + 1
            WHERE id = ?
        """, (qr_id,))

    def close(self):
        if self.conn:
            self.conn.close()


# Global singleton – not initialised until get_db() is called.
# _db_service_lock guards creation so concurrent callers (this app runs
# DB calls inside run_in_threadpool) can never observe a DatabaseService
# whose init_db() hasn't finished yet.
_db_service = None
_db_service_lock = threading.Lock()


def get_db():
    """Returns a DatabaseService instance, initialising it on first call.

    Thread-safe double-checked locking: the module-level _db_service is
    only ever assigned AFTER init_db() has fully opened the connection.
    Previously, the instance was assigned to _db_service before init_db()
    ran, so a second thread calling get_db() concurrently during that
    window could receive an instance whose self.conn was still None,
    causing 'NoneType' object has no attribute 'execute' on first use.

    NOTE: init_db() only opens the connection now. Schema creation and
    default-user seeding live in migrate.py and are run once, manually,
    never on a request path.
    """
    global _db_service
    if _db_service is None:
        with _db_service_lock:
            if _db_service is None:  # re-check inside the lock
                svc = DatabaseService()
                svc.init_db()
                _db_service = svc  # only published once fully ready
    return _db_service