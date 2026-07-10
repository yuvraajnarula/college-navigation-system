import os
import uuid
import duckdb
from dotenv import load_dotenv
 
load_dotenv()
 
from app.schemas.User import UserRole
from app.core.security import get_password_hash
 
 
def get_connection():
    db_name = os.getenv("db")
    token = os.getenv("motherduck_token")
    if not db_name or not token:
        raise RuntimeError(
            "Both 'db' and 'motherduck_token' environment variables must be "
            "set in your .env, e.g. db=campus_navigation, motherduck_token=..."
        )
    db_path = f"md:{db_name}?motherduck_token={token}"
    return duckdb.connect(db_path, read_only=False)
 
 
def create_schema(conn):
    print("Creating tables...")
 
    conn.execute("""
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
 
    conn.execute("""
        CREATE TABLE IF NOT EXISTS user_sessions (
            session_id VARCHAR PRIMARY KEY,
            user_uuid VARCHAR,
            ip_address VARCHAR,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            expires_at TIMESTAMP,
            FOREIGN KEY (user_uuid) REFERENCES users(uuid)
        )
    """)
 
    conn.execute("""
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
 
    conn.execute("""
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
 
    conn.execute("""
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
 
    conn.execute("""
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
 
    conn.execute("""
        CREATE TABLE IF NOT EXISTS activity_logs (
            id VARCHAR PRIMARY KEY,
            user_uuid VARCHAR,
            action_type VARCHAR NOT NULL,
            description TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_uuid) REFERENCES users(uuid)
        )
    """)
 
    print("Creating indexes...")
 
    conn.execute("CREATE INDEX IF NOT EXISTS idx_users_email ON users(email)")
    conn.execute("CREATE INDEX IF NOT EXISTS idx_users_username ON users(username)")
    conn.execute("CREATE INDEX IF NOT EXISTS idx_sessions_user ON user_sessions(user_uuid)")
    conn.execute("CREATE INDEX IF NOT EXISTS idx_events_status ON events(status)")
    conn.execute("CREATE INDEX IF NOT EXISTS idx_qr_status ON qr_codes(status)")
    conn.execute("CREATE INDEX IF NOT EXISTS idx_scan_user ON scan_logs(user_uuid)")
    conn.execute("CREATE INDEX IF NOT EXISTS idx_scan_qr ON scan_logs(qr_id)")
    conn.execute("CREATE INDEX IF NOT EXISTS idx_nav_user ON navigation_logs(user_uuid)")
    conn.execute("CREATE INDEX IF NOT EXISTS idx_activity_user ON activity_logs(user_uuid)")
 
    print("Schema ready.")
 
 
def seed_default_users(conn):
    print("Checking default users...")
 
    result = conn.execute(
        "SELECT COUNT(*) FROM users WHERE email = ?", ("admin@campus.edu",)
    ).fetchone()
 
    if result[0] > 0:
        print("Default users already exist, skipping seed.")
        return
 
    print("Seeding default users (this hashes 3 passwords, may take a moment)...")
 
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
        conn.execute("""
            INSERT INTO users
            (uuid, username, email, full_name, hashed_password, role, campus_id, coords, is_active)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            user["uuid"], user["username"], user["email"], user["full_name"],
            user["hashed_password"], user["role"], user["campus_id"],
            user["coords"], user["is_active"]
        ))
 
    print("Default users seeded.")
 
 
if __name__ == "__main__":
    conn = get_connection()
    try:
        create_schema(conn)
        seed_default_users(conn)
        print("Migration complete.")
    finally:
        conn.close()
