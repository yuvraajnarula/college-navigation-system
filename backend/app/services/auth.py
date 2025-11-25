from app.core.security import verify_password, get_password_hash
from app.schemas.User import SessionUser, UserRole
from app.core.redis import redis_manager
import uuid
from typing import Optional
from datetime import datetime
from typing import List
from app.db.connection import db_service

class AuthService:
    def __init__(self):
        self.db = db_service
    
    @property
    def redis(self):
        return redis_manager.redis_client

    
    async def authenticate_user(self, email: str, password: str) -> Optional[dict]:
        user = self.db.get_user_by_email(email)
        if not user:
            return None
        if not verify_password(password, user["hashed_password"]):
            return None
        return user

    
    async def create_session(
        self, 
        user_data: dict, 
        ip_address: str,
        coords: List[float] = None
    ) -> tuple[str, SessionUser]:
        """Create a new session for authenticated user"""
        session_id = str(uuid.uuid4())
        
        session_user = SessionUser(
            uuid=user_data["uuid"],
            username=user_data["username"],
            email=user_data["email"],
            full_name=user_data["full_name"],
            role=user_data["role"],
            campus_id=user_data.get("campus_id"),
            coords=coords or user_data.get("coords", [0.0, 0.0]),
            ipAddress=ip_address,
            last_updated=datetime.utcnow()
        )
        
        await self.redis.setex(
            f"session:{session_id}",
            3600,  # 1 hour
            session_user.json()
        )
        
        # Also store user session reference for quick lookup
        await self.redis.setex(
            f"user_sessions:{user_data['uuid']}:{session_id}",
            3600,
            "active"
        )
        
        return session_id, session_user
    
    async def get_session(self, session_id: str) -> Optional[SessionUser]:
        """Retrieve session data from Redis"""
        try:
            data = await self.redis.get(f"session:{session_id}")
            if data:
                return SessionUser.parse_raw(data)
        except Exception as e:
            print(f"Error getting session: {e}")
        return None
    
    async def delete_session(self, session_id: str, user_uuid: str = None):
        """Delete session from Redis"""
        try:
            await self.redis.delete(f"session:{session_id}")
            if user_uuid:
                await self.redis.delete(f"user_sessions:{user_uuid}:{session_id}")
        except Exception as e:
            print(f"Error deleting session: {e}")
    
    async def refresh_session(self, session_id: str):
        """Refresh session expiration"""
        try:
            data = await self.redis.get(f"session:{session_id}")
            if data:
                await self.redis.expire(f"session:{session_id}", 3600)
                # Update last_updated timestamp
                session_user = SessionUser.parse_raw(data)
                session_user.last_updated = datetime.utcnow()
                await self.redis.setex(
                    f"session:{session_id}",
                    3600,
                    session_user.json()
                )
                return True
        except Exception as e:
            print(f"Error refreshing session: {e}")
        return False
    
    async def update_user_location(
        self, 
        session_id: str, 
        coords: List[float],
        ip_address: str = None
    ):
        """Update user coordinates and IP address"""
        try:
            data = await self.redis.get(f"session:{session_id}")
            if data:
                session_user = SessionUser.parse_raw(data)
                session_user.coords = coords
                if ip_address:
                    session_user.ipAddress = ip_address
                session_user.last_updated = datetime.utcnow()
                
                await self.redis.setex(
                    f"session:{session_id}",
                    3600,  # Refresh expiration
                    session_user.json()
                )
                self.db.update_user_coords(session_user.uuid, coords)
                return session_user
        except Exception as e:
            print(f"Error updating location: {e}")
        return None
    
    async def get_user_by_email(self, email: str) -> Optional[dict]:
        """Get user by email (for registration checks)"""
        return self.db.get_user_by_email(email)
    
    async def register_user(self, user_data: dict) -> dict:
        """Register a new user"""

        # Check if user exists in DB properly
        existing_user = self.db.get_user_by_email(user_data["email"])
        if existing_user:
            raise ValueError("User already exists")

        # Create user using real DB function
        created_user = self.db.create_user({
            "username": user_data["username"],
            "email": user_data["email"],
            "full_name": user_data["full_name"],
            "password": user_data["password"],  # DB will hash it
            "role": user_data.get("role", UserRole.STUDENT)
        })

        return created_user

    
    async def update_user_profile(self, user_uuid: str, update_data: dict) -> dict:
        """Update user profile in DuckDB"""
        self.db.update_user_profile(user_uuid, update_data)
        return self.db.get_user_by_uuid(user_uuid)

auth_service = AuthService()