import duckdb
import uuid
from typing import List, Optional, Dict, Any
from app.schemas.User import UserRole
from app.core.security import get_password_hash


class DatabaseService:
    def __init__(self, db_path: str = "campus_navigation.db"):
        self.db_path = db_path
        self.conn = None
        self.init_db()
    
    def init_db(self):
        """Initialize database connection and create tables"""
        self.conn = duckdb.connect(self.db_path)
        
        # Create users table
        self.conn.execute("""
            CREATE TABLE IF NOT EXISTS users (
                uuid VARCHAR PRIMARY KEY,
                username VARCHAR UNIQUE NOT NULL,
                email VARCHAR UNIQUE NOT NULL,
                full_name VARCHAR NOT NULL,
                hashed_password VARCHAR NOT NULL,
                role VARCHAR NOT NULL,
                campus_id VARCHAR,  
                coords DOUBLE[],
                is_active BOOLEAN DEFAULT TRUE,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)
        
        # Create sessions table
        self.conn.execute("""
            CREATE TABLE IF NOT EXISTS user_sessions (
                session_id VARCHAR PRIMARY KEY,
                user_uuid VARCHAR,
                ip_address VARCHAR,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                expires_at TIMESTAMP,
                FOREIGN KEY (user_uuid) REFERENCES users(uuid)
            )
        """)

        # Create events table
        self.conn.execute("""
            CREATE TABLE IF NOT EXISTS events (
                id VARCHAR PRIMARY KEY,
                title VARCHAR NOT NULL,
                description TEXT,
                location VARCHAR NOT NULL,
                category VARCHAR,
                start_time TIMESTAMP,
                end_time TIMESTAMP,
                status VARCHAR DEFAULT 'upcoming',
                attendees INTEGER DEFAULT 0,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)

        # Create QR codes table
        self.conn.execute("""
            CREATE TABLE IF NOT EXISTS qr_codes (
                id VARCHAR PRIMARY KEY,
                location_name VARCHAR NOT NULL,
                location_id VARCHAR,
                qr_data TEXT NOT NULL,
                total_scans INTEGER DEFAULT 0,
                status VARCHAR DEFAULT 'active',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)

        # Create scan logs table
        self.conn.execute("""
            CREATE TABLE IF NOT EXISTS scan_logs (
                id VARCHAR PRIMARY KEY,
                user_uuid VARCHAR,
                qr_id VARCHAR,
                location_name VARCHAR,
                scanned_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (user_uuid) REFERENCES users(uuid),
                FOREIGN KEY (qr_id) REFERENCES qr_codes(id)
            )
        """)

        # Create navigation logs table
        self.conn.execute("""
            CREATE TABLE IF NOT EXISTS navigation_logs (
                id VARCHAR PRIMARY KEY,
                user_uuid VARCHAR,
                start_location VARCHAR NOT NULL,
                end_location VARCHAR NOT NULL,
                started_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                completed_at TIMESTAMP,
                FOREIGN KEY (user_uuid) REFERENCES users(uuid)
            )
        """)

        # Create activity logs table
        self.conn.execute("""
            CREATE TABLE IF NOT EXISTS activity_logs (
                id VARCHAR PRIMARY KEY,
                user_uuid VARCHAR,
                action_type VARCHAR NOT NULL,
                description TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (user_uuid) REFERENCES users(uuid)
            )
        """)
        
        # Create indexes
        self.conn.execute("CREATE INDEX IF NOT EXISTS idx_users_email ON users(email)")
        self.conn.execute("CREATE INDEX IF NOT EXISTS idx_users_username ON users(username)")
        self.conn.execute("CREATE INDEX IF NOT EXISTS idx_sessions_user ON user_sessions(user_uuid)")
        self.conn.execute("CREATE INDEX IF NOT EXISTS idx_events_status ON events(status)")

        self.conn.execute("""
            CREATE INDEX IF NOT EXISTS idx_qr_status
            ON qr_codes(status)
        """)

        self.conn.execute(""" 
            CREATE INDEX IF NOT EXISTS idx_scan_user
            ON scan_logs(user_uuid)
        """)

        self.conn.execute("""
            CREATE INDEX IF NOT EXISTS idx_scan_qr
            ON scan_logs(qr_id)
        """)

        self.conn.execute("""
            CREATE INDEX IF NOT EXISTS idx_nav_user
            ON navigation_logs(user_uuid)
        """)

        self.conn.execute("""
            CREATE INDEX IF NOT EXISTS idx_activity_user
            ON activity_logs(user_uuid)
        """)
        
        # Default users
        self._create_default_users()
    
    def _create_default_users(self):
        """Insert default admin + sample users if not exists"""
        result = self.conn.execute("SELECT COUNT(*) FROM users WHERE email = ?", 
                                   ("admin@campus.edu",)).fetchone()
        
        if result[0] == 0:
            default_users = [
                {
                    "uuid": str(uuid.uuid4()),
                    "username": "admin",
                    "email": "admin@campus.edu",
                    "full_name": "System Administrator",
                    "hashed_password": get_password_hash("admin123"),
                    "role": UserRole.ADMIN.value,
                    "campus_id": "campus_001",
                    "coords": [0.0, 0.0],
                    "is_active": True
                },
                {
                    "uuid": str(uuid.uuid4()),
                    "username": "student1",
                    "email": "student1@campus.edu",
                    "full_name": "John Student",
                    "hashed_password": get_password_hash("password123"),
                    "role": UserRole.STUDENT.value,
                    "campus_id": "campus_001",
                    "coords": [12.34, 56.78],
                    "is_active": True
                },
                {
                    "uuid": str(uuid.uuid4()),
                    "username": "staff1",
                    "email": "staff1@campus.edu",
                    "full_name": "Jane Staff",
                    "hashed_password": get_password_hash("password123"),
                    "role": UserRole.STAFF.value,
                    "campus_id": "campus_001",
                    "coords": [12.34, 56.78],
                    "is_active": True
                }
            ]
            
            for user in default_users:
                self.conn.execute("""
                    INSERT INTO users 
                    (uuid, username, email, full_name, hashed_password, role, campus_id, coords, is_active)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """, (
                    user["uuid"], user["username"], user["email"], user["full_name"],
                    user["hashed_password"], user["role"], user["campus_id"],
                    user["coords"], user["is_active"]
                ))
    
    def get_user_by_email(self, email: str):
        result = self.conn.execute("""
            SELECT uuid, username, email, full_name, hashed_password, role, campus_id, coords, is_active
            FROM users WHERE email = ? AND is_active = TRUE
        """, (email,)).fetchone()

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
        result = self.conn.execute("""
            SELECT uuid, username, email, full_name, hashed_password, role, campus_id, coords, is_active
            FROM users WHERE username = ? AND is_active = TRUE
        """, (username,)).fetchone()
        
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
        result = self.conn.execute("""
            SELECT uuid, username, email, full_name, hashed_password, role, campus_id, coords, is_active
            FROM users WHERE uuid = ? AND is_active = TRUE
        """, (user_uuid,)).fetchone()
        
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
        
        self.conn.execute("""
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
        self.conn.execute("""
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
            self.conn.execute(query, values)

    def get_all_users(self, limit: int = 100, offset: int = 0):
        results = self.conn.execute("""
            SELECT uuid, username, email, full_name, role, campus_id, coords, created_at
            FROM users 
            WHERE is_active = TRUE
            ORDER BY created_at DESC
            LIMIT ? OFFSET ?
        """, (limit, offset)).fetchall()
        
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
        self.conn.execute("""
            UPDATE users 
            SET is_active = FALSE, updated_at = CURRENT_TIMESTAMP
            WHERE uuid = ?
        """, (user_uuid,))

    def get_user_stats(self):
        r = self.conn.execute("""
            SELECT 
                COUNT(*) as total_users,
                COUNT(CASE WHEN is_active = TRUE THEN 1 END),
                COUNT(CASE WHEN role = 'student' THEN 1 END),
                COUNT(CASE WHEN role = 'staff' THEN 1 END),
                COUNT(CASE WHEN role = 'faculty' THEN 1 END),
                COUNT(CASE WHEN role = 'admin' THEN 1 END),
                COUNT(CASE WHEN role = 'hosteller' THEN 1 END)
            FROM users
        """).fetchone()
        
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
        self.conn.execute("""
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
        rows = self.conn.execute("""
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
        """, (limit,)).fetchall()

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
        total_users = self.conn.execute("""
            SELECT COUNT(*)
            FROM users
            WHERE is_active = TRUE
        """).fetchone()[0]

        active_sessions = self.conn.execute("""
            SELECT COUNT(*)
            FROM user_sessions
        """).fetchone()[0]

        total_events = self.conn.execute("""
            SELECT COUNT(*)
            FROM events
        """).fetchone()[0]

        total_qr_codes = self.conn.execute("""
            SELECT COUNT(*)
            FROM qr_codes
        """).fetchone()[0]

        return {
            "total_users": total_users,
            "active_sessions": active_sessions,
            "total_events": total_events,
            "total_qr_codes": total_qr_codes
        }
    
    def log_navigation(
        self,
        user_uuid,
        start_location,
        end_location
    ):
        self.conn.execute("""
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
        rows = self.conn.execute("""
            SELECT
                end_location,
                COUNT(*) as total
            FROM navigation_logs
            GROUP BY end_location
            ORDER BY total DESC
            LIMIT ?
        """, (limit,)).fetchall()

        return [
            {
                "destination": row[0],
                "count": row[1]
            }
            for row in rows
        ]

    def get_navigation_trend(self):
        rows = self.conn.execute("""
            SELECT
                DATE(started_at),
                COUNT(*)
            FROM navigation_logs
            GROUP BY DATE(started_at)
            ORDER BY DATE(started_at)
        """).fetchall()

        return [
            {
                "date": str(row[0]),
                "count": row[1]
            }
            for row in rows
        ]
    
    def get_navigation_logs(self):
        rows = self.conn.execute("""
            SELECT
                start_location,
                end_location,
                started_at
            FROM navigation_logs
            ORDER BY started_at DESC
        """).fetchall()

        return [
            {
                "start": row[0],
                "end": row[1],
                "started_at": str(row[2])
            }
            for row in rows
        ]

    def get_popular_destinations(self, limit=10):
        rows = self.conn.execute("""
            SELECT
                end_location,
                COUNT(*) as total
            FROM navigation_logs
            GROUP BY end_location
            ORDER BY total DESC
         LIMIT ?
        """, (limit,)).fetchall()

        return [
            {
                "destination": row[0],
                "count": row[1]
            }
            for row in rows
        ]

    def close(self):
        if self.conn:
            self.conn.close()


# ✅ Initialize DB immediately (fixes health check)
db_service = DatabaseService()


def get_db():
    return db_service
