import uuid
from datetime import datetime, timedelta
from typing import Optional, Dict, Any
from fastapi.concurrency import run_in_threadpool
from app.db.connection import get_db
from app.core.security import verify_password, get_password_hash
from app.schemas.User import SessionUser, UserRole


class AuthService:
    def __init__(self):
        self._db = None

    @property
    def db(self):
        if self._db is None:
            self._db = get_db()
        return self._db

    async def authenticate_user(self, email: str, password: str) -> Optional[Dict]:
        def _work():
            user = self.db.get_user_by_email(email)
            if user and verify_password(password, user["hashed_password"]):
                return user
            return None

        return await run_in_threadpool(_work)

    async def get_user_by_email(self, email: str) -> Optional[Dict]:
        return await run_in_threadpool(self.db.get_user_by_email, email)

    async def register_user(self, user_data: Dict) -> Dict:
        def _work():
            # Ensure email is unique
            if self.db.get_user_by_email(user_data["email"]):
                raise ValueError("User with this email already exists")
            return self.db.create_user(user_data)

        return await run_in_threadpool(_work)

    async def create_guest_user(self, ip: str, coords: list) -> Dict:
        guest_id = uuid.uuid4().hex[:8]
        guest_data = {
            "username": f"guest_{guest_id}",
            "email": f"guest+{guest_id}@guest.local",
            "full_name": "Guest User",
            "password": f"guest-{guest_id}",
            "role": UserRole.VISITOR,
            "coords": coords or [0.0, 0.0],
            "campus_id": None,
        }
        return await self.register_user(guest_data)

    async def create_session(self, user: Dict, ip: str, coords: list) -> tuple:
        session_id = str(uuid.uuid4())
        expires_at = datetime.utcnow() + timedelta(hours=1)

        def _work():
            self.db.conn.execute("""
                INSERT INTO user_sessions (session_id, user_uuid, ip_address, expires_at)
                VALUES (?, ?, ?, ?)
            """, (session_id, user["uuid"], ip, expires_at))

            if coords and len(coords) == 2:
                self.db.update_user_coords(user["uuid"], coords)

        await run_in_threadpool(_work)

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
        await run_in_threadpool(
            self.db.conn.execute,
            "DELETE FROM user_sessions WHERE session_id = ?",
            (session_id,)
        )

    async def refresh_session(self, session_id: str) -> bool:
        def _work():
            result = self.db.conn.execute("""
                UPDATE user_sessions
                SET expires_at = ?
                WHERE session_id = ? AND expires_at > ?
            """, (datetime.utcnow() + timedelta(hours=1), session_id, datetime.utcnow()))
            return result.rowcount > 0

        return await run_in_threadpool(_work)

    async def get_session_user(self, session_id: str) -> Optional[SessionUser]:
        def _work():
            return self.db.fetchone("""
                SELECT u.uuid, u.username, u.email, u.full_name, u.role, u.coords, s.ip_address, s.expires_at
                FROM user_sessions s
                JOIN users u ON s.user_uuid = u.uuid
                WHERE s.session_id = ? AND s.expires_at > ?
            """, (session_id, datetime.utcnow()))

        row = await run_in_threadpool(_work)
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
        def _work():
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
            return user_uuid

        user_uuid = await run_in_threadpool(_work)
        if user_uuid is None:
            return None
        return await self.get_session_user(session_id)


# Singleton – created lazily
_auth_service = None


def get_auth_service():
    global _auth_service
    if _auth_service is None:
        _auth_service = AuthService()
    return _auth_service