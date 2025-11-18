from pydantic import BaseModel, Field
from typing import List, Optional
from datetime import datetime 
from enum import Enum 

class UserRole(Enum):
    VISITOR = "visitor"
    STUDENT = "student"
    STAFF = "staff"
    FACULTY = "faculty"
    ADMIN = "admin"
    HOSTELLER = 'hosteller'

class SessionUser(BaseModel):
    uuid: str 
    coords: List[float] = Field(default_factory=lambda: [0.0, 0.0])
    ipAddress: str
    last_updated: Optional[datetime] = Field(None, description="Timestamp of last update")
    role: UserRole = Field(UserRole.VISITOR, description="User Role")
    email: Optional[str] = None
    username: Optional[str] = None
    full_name: Optional[str] = None

class UserLogin(BaseModel):
    email: str
    password: str

class UserRegister(BaseModel):
    email: str
    password: str
    full_name: str
    campus_id: Optional[str] = None
    role: UserRole = UserRole.STUDENT

class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"

class UserResponse(BaseModel):
    uuid: str
    email: str
    full_name: str
    role: UserRole
    coords: List[float]