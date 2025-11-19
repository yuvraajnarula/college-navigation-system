import duckdb
import uuid
from typing import List, Optional, Dict, Any
from schemas.User import UserRole
from core.security import get_password_hash
import os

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
        
        # Create user_sessions table for tracking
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
        
        # Create indexes
        self.conn.execute("CREATE INDEX IF NOT EXISTS idx_users_email ON users(email)")
        self.conn.execute("CREATE INDEX IF NOT EXISTS idx_users_username ON users(username)")
        self.conn.execute("CREATE INDEX IF NOT EXISTS idx_sessions_user ON user_sessions(user_uuid)")
        
        # Insert default admin user if not exists
        self._create_default_users()
    
    def _create_default_users(self):
        """Create default admin and test users"""
        # Check if admin user exists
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
    
    def get_user_by_email(self, email: str) -> Optional[Dict[str, Any]]:
        """Get user by email"""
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
                "coords": result[7] if result[7] else [0.0, 0.0],
                "is_active": result[8]
            }
        return None
    
    def get_user_by_username(self, username: str) -> Optional[Dict[str, Any]]:
        """Get user by username"""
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
                "coords": result[7] if result[7] else [0.0, 0.0],
                "is_active": result[8]
            }
        return None
    
    def get_user_by_uuid(self, user_uuid: str) -> Optional[Dict[str, Any]]:
        """Get user by UUID"""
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
                "coords": result[7] if result[7] else [0.0, 0.0],
                "is_active": result[8]
            }
        return None
    
    def create_user(self, user_data: Dict[str, Any]) -> Dict[str, Any]:
        """Create a new user"""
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
        
        # Return the created user
        return self.get_user_by_uuid(user_uuid)
    
    def update_user_coords(self, user_uuid: str, coords: List[float]):
        """Update user coordinates"""
        self.conn.execute("""
            UPDATE users 
            SET coords = ?, updated_at = CURRENT_TIMESTAMP
            WHERE uuid = ?
        """, (coords, user_uuid))
    
    def update_user_profile(self, user_uuid: str, update_data: Dict[str, Any]):
        """Update user profile information"""
        allowed_fields = ["username", "full_name", "campus_id", "coords"]
        update_fields = []
        update_values = []
        
        for field in allowed_fields:
            if field in update_data and update_data[field] is not None:
                update_fields.append(f"{field} = ?")
                update_values.append(update_data[field])
        
        if update_fields:
            update_values.append(user_uuid)
            query = f"UPDATE users SET {', '.join(update_fields)}, updated_at = CURRENT_TIMESTAMP WHERE uuid = ?"
            self.conn.execute(query, update_values)
    
    def get_all_users(self, limit: int = 100, offset: int = 0) -> List[Dict[str, Any]]:
        """Get all users (for admin purposes)"""
        results = self.conn.execute("""
            SELECT uuid, username, email, full_name, role, campus_id, coords, created_at
            FROM users 
            WHERE is_active = TRUE
            ORDER BY created_at DESC
            LIMIT ? OFFSET ?
        """, (limit, offset)).fetchall()
        
        users = []
        for result in results:
            users.append({
                "uuid": result[0],
                "username": result[1],
                "email": result[2],
                "full_name": result[3],
                "role": UserRole(result[4]),
                "campus_id": result[5],
                "coords": result[6] if result[6] else [0.0, 0.0],
                "created_at": result[7]
            })
        return users
    
    def deactivate_user(self, user_uuid: str):
        """Deactivate a user"""
        self.conn.execute("""
            UPDATE users 
            SET is_active = FALSE, updated_at = CURRENT_TIMESTAMP
            WHERE uuid = ?
        """, (user_uuid,))
    
    def get_user_stats(self) -> Dict[str, Any]:
        """Get user statistics"""
        result = self.conn.execute("""
            SELECT 
                COUNT(*) as total_users,
                COUNT(CASE WHEN is_active = TRUE THEN 1 END) as active_users,
                COUNT(CASE WHEN role = 'student' THEN 1 END) as students,
                COUNT(CASE WHEN role = 'staff' THEN 1 END) as staff,
                COUNT(CASE WHEN role = 'faculty' THEN 1 END) as faculty,
                COUNT(CASE WHEN role = 'admin' THEN 1 END) as admins,
                COUNT(CASE WHEN role = 'hosteller' THEN 1 END) as hostellers
            FROM users
        """).fetchone()
        
        return {
            "total_users": result[0],
            "active_users": result[1],
            "students": result[2],
            "staff": result[3],
            "faculty": result[4],
            "admins": result[5],
            "hostellers": result[6]
        }
    
    def close(self):
        """Close database connection"""
        if self.conn:
            self.conn.close()

db_service = None

def get_db():
    global db_service
    if db_service is None:
        db_service = DatabaseService()
    return db_service