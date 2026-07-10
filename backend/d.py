import os
import duckdb
from dotenv import load_dotenv
 
load_dotenv()
 
 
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
 
 
def rebuild_user_sessions(conn):
    print("Rebuilding user_sessions (dropping FK to users)...")
    conn.execute("""
        CREATE TABLE user_sessions_new (
            session_id VARCHAR PRIMARY KEY,
            user_uuid VARCHAR,
            ip_address VARCHAR,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            expires_at TIMESTAMP
        )
    """)
    conn.execute("""
        INSERT INTO user_sessions_new
        SELECT session_id, user_uuid, ip_address, created_at, expires_at
        FROM user_sessions
    """)
    conn.execute("DROP TABLE user_sessions")
    conn.execute("ALTER TABLE user_sessions_new RENAME TO user_sessions")
    conn.execute("CREATE INDEX IF NOT EXISTS idx_sessions_user ON user_sessions(user_uuid)")
    print("  done.")
 
 
def rebuild_activity_logs(conn):
    print("Rebuilding activity_logs (dropping FK to users)...")
    conn.execute("""
        CREATE TABLE activity_logs_new (
            id VARCHAR PRIMARY KEY,
            user_uuid VARCHAR,
            action_type VARCHAR NOT NULL,
            description TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)
    conn.execute("""
        INSERT INTO activity_logs_new
        SELECT id, user_uuid, action_type, description, created_at
        FROM activity_logs
    """)
    conn.execute("DROP TABLE activity_logs")
    conn.execute("ALTER TABLE activity_logs_new RENAME TO activity_logs")
    conn.execute("CREATE INDEX IF NOT EXISTS idx_activity_user ON activity_logs(user_uuid)")
    print("  done.")
 
 
def rebuild_navigation_logs(conn):
    print("Rebuilding navigation_logs (dropping FK to users)...")
    conn.execute("""
        CREATE TABLE navigation_logs_new (
            id VARCHAR PRIMARY KEY,
            user_uuid VARCHAR,
            start_location VARCHAR NOT NULL,
            end_location VARCHAR NOT NULL,
            started_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            completed_at TIMESTAMP
        )
    """)
    conn.execute("""
        INSERT INTO navigation_logs_new
        SELECT id, user_uuid, start_location, end_location, started_at, completed_at
        FROM navigation_logs
    """)
    conn.execute("DROP TABLE navigation_logs")
    conn.execute("ALTER TABLE navigation_logs_new RENAME TO navigation_logs")
    conn.execute("CREATE INDEX IF NOT EXISTS idx_nav_user ON navigation_logs(user_uuid)")
    print("  done.")
 
 
def rebuild_scan_logs(conn):
    print("Rebuilding scan_logs (dropping FK to users AND qr_codes)...")
    conn.execute("""
        CREATE TABLE scan_logs_new (
            id VARCHAR PRIMARY KEY,
            user_uuid VARCHAR,
            qr_id VARCHAR,
            location_name VARCHAR,
            scanned_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)
    conn.execute("""
        INSERT INTO scan_logs_new
        SELECT id, user_uuid, qr_id, location_name, scanned_at
        FROM scan_logs
    """)
    conn.execute("DROP TABLE scan_logs")
    conn.execute("ALTER TABLE scan_logs_new RENAME TO scan_logs")
    conn.execute("CREATE INDEX IF NOT EXISTS idx_scan_user ON scan_logs(user_uuid)")
    conn.execute("CREATE INDEX IF NOT EXISTS idx_scan_qr ON scan_logs(qr_id)")
    print("  done.")
 
 
def verify(conn):
    print("\nRemaining FK constraints (should only be non-users/qr_codes ones, ideally none):")
    rows = conn.execute("""
        SELECT database_name, schema_name, table_name, constraint_type, constraint_text
        FROM duckdb_constraints()
        WHERE constraint_type = 'FOREIGN KEY'
    """).fetchall()
    if not rows:
        print("  (none)")
    for r in rows:
        print(" ", r)
 
 
if __name__ == "__main__":
    conn = get_connection()
    try:
        rebuild_user_sessions(conn)
        rebuild_activity_logs(conn)
        rebuild_navigation_logs(conn)
        rebuild_scan_logs(conn)
        verify(conn)
        print("\nMigration complete.")
    finally:
        conn.close()
