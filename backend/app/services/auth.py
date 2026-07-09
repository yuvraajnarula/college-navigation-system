# app/services/auth.py
import uuid
from datetime import datetime, timedelta
from typing import Optional, Dict, Any
from app.db.connection import get_db
from app.core.security import verify_password, get_password_hash
from app.schemas.User import SessionUser, UserRole
import os

class AuthService:
    def __init__(self):
        self._db = None

    @property
    def db(self):
        if self._db is None:
            self._db = get_db()
        return self._db

    async def authenticate_user(self, email: str, password: str) -> Optional[Dict]:
        user = self.db.get_user_by_email(email)
        if user and verify_password(password, user["hashed_password"]):
            return user
        return None

    async def get_user_by_email(self, email: str) -> Optional[Dict]:
        return self.db.get_user_by_email(email)

    async def register_user(self, user_data: Dict) -> Dict:
        # Ensure email and username are unique
        if self.db.get_user_by_email(user_data["email"]):
            raise ValueError("User with this email already exists")
        return self.db.create_user(user_data)

    async def create_session(self, user: Dict, ip: str, coords: list) -> tuple:
        session_id = str(uuid.uuid4())
        expires_at = datetime.utcnow() + timedelta(hours=1)
        self.db.conn.execute("""
            INSERT INTO user_sessions (session_id, user_uuid, ip_address, expires_at)
            VALUES (?, ?, ?, ?)
        """, (session_id, user["uuid"], ip, expires_at))

        # Also update user coords if provided
        if coords and len(coords) == 2:
            self.db.update_user_coords(user["uuid"], coords)

        session_user = SessionUser(
            uuid=user["uuid"],
            username=user["username"],
            email=user["email"],
            full_name=user["full_name"],
            role=user["role"],
            coords=user["coords"],
            ipAddress=ip,
            last_updated=datetime.utcnow()
        )
        return session_id, session_user

    async def delete_session(self, session_id: str, user_uuid: str):
        self.db.conn.execute("DELETE FROM user_sessions WHERE session_id = ?", (session_id,))

    async def refresh_session(self, session_id: str) -> bool:
        result = self.db.conn.execute("""
            UPDATE user_sessions
            SET expires_at = ?
            WHERE session_id = ? AND expires_at > ?
        """, (datetime.utcnow() + timedelta(hours=1), session_id, datetime.utcnow()))
        return result.rowcount > 0

    async def get_session_user(self, session_id: str) -> Optional[SessionUser]:
        row = self.db.fetchone("""
            SELECT u.uuid, u.username, u.email, u.full_name, u.role, u.coords, s.ip_address, s.expires_at
            FROM user_sessions s
            JOIN users u ON s.user_uuid = u.uuid
            WHERE s.session_id = ? AND s.expires_at > ?
        """, (session_id, datetime.utcnow()))
        if not row:
            return None
        return SessionUser(
            uuid=row[0],
            username=row[1],
            email=row[2],
            full_name=row[3],
            role=UserRole(row[4]),
            coords=row[5] or [0.0, 0.0],
            ipAddress=row[6],
            last_updated=row[7]
        )

    async def update_user_location(self, session_id: str, coords: list, ip: str) -> Optional[SessionUser]:
        # Update user coords and session IP
        row = self.db.fetchone("""
            SELECT u.uuid
            FROM user_sessions s
            JOIN users u ON s.user_uuid = u.uuid
            WHERE s.session_id = ?
        """, (session_id,))
        if not row:
            return None
        user_uuid = row[0]
        self.db.update_user_coords(user_uuid, coords)
        self.db.conn.execute("""
            UPDATE user_sessions
            SET ip_address = ?
            WHERE session_id = ?
        """, (ip, session_id))
        return await self.get_session_user(session_id)


# Singleton – created lazily
_auth_service = None

def get_auth_service():
    global _auth_service
    if _auth_service is None:
        _auth_service = AuthService()
    return _auth_service