from pydantic import BaseModel
from enum import Enum
from typing import List, Optional
from datetime import datetime

class UserRole(str, Enum):
    ADMIN = "admin"
    STUDENT = "student"
    STAFF = "staff"
    FACULTY = "faculty"
    HOSTELLER = "hosteller"
    VISITOR = "visitor"

class UserLogin(BaseModel):
    email: str
    password: str

class UserRegister(BaseModel):
    email: str
    password: str
    full_name: str
    role: UserRole = UserRole.STUDENT

class SessionUser(BaseModel):
    uuid: str
    username: str
    email: str
    full_name: str
    role: UserRole
    campus_id: Optional[str] = None
    coords: List[float] = [0.0, 0.0]
    ipAddress: Optional[str] = None
    last_updated: datetime

class UserResponse(BaseModel):
    uuid: str
    email: str
    full_name: str
    role: UserRole
    coords: List[float]