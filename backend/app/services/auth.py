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

    @property
    def sessions(self):
        # self.db.db is the underlying pymongo Database (see database_mongo.py)
        return self.db.db.user_sessions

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
            self.sessions.insert_one({
                "session_id": session_id,
                "user_uuid": user["uuid"],
                "ip_address": ip,
                "expires_at": expires_at,
                "created_at": datetime.utcnow(),
            })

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
            self.sessions.delete_one,
            {"session_id": session_id}
        )

    async def refresh_session(self, session_id: str) -> bool:
        def _work():
            now = datetime.utcnow()
            result = self.sessions.update_one(
                {"session_id": session_id, "expires_at": {"$gt": now}},
                {"$set": {"expires_at": now + timedelta(hours=1)}}
            )
            return result.modified_count > 0

        return await run_in_threadpool(_work)

    async def get_session_user(self, session_id: str) -> Optional[SessionUser]:
        def _work():
            now = datetime.utcnow()
            pipeline = [
                {"$match": {"session_id": session_id, "expires_at": {"$gt": now}}},
                {
                    "$lookup": {
                        "from": "users",
                        "localField": "user_uuid",
                        "foreignField": "uuid",
                        "as": "user",
                    }
                },
                {"$unwind": "$user"},
            ]
            results = list(self.sessions.aggregate(pipeline))
            return results[0] if results else None

        row = await run_in_threadpool(_work)
        if not row:
            return None

        user = row["user"]
        return SessionUser(
            uuid=user["uuid"],
            username=user["username"],
            email=user["email"],
            full_name=user["full_name"],
            role=UserRole(user["role"]),
            coords=user.get("coords") or [0.0, 0.0],
            ipAddress=row.get("ip_address"),
            # NOTE: preserved from the original DuckDB version — this was
            # already set to the session's expires_at, not an actual
            # "last updated" timestamp. Looks like a pre-existing naming
            # mismatch, not something the migration introduced. Flagging
            # in case you want it changed to session["created_at"] or a
            # real update time instead.
            last_updated=row.get("expires_at")
        )

    async def update_user_location(self, session_id: str, coords: list, ip: str) -> Optional[SessionUser]:
        def _work():
            session = self.sessions.find_one(
                {"session_id": session_id}, {"user_uuid": 1}
            )
            if not session:
                return None
            user_uuid = session["user_uuid"]
            self.db.update_user_coords(user_uuid, coords)
            self.sessions.update_one(
                {"session_id": session_id},
                {"$set": {"ip_address": ip}}
            )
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