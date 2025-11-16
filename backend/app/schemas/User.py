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
    coords : List[float]
    ipAddress : str
    last_updated: Optional[datetime] = Field(None, description="Timestamp of last update")
    role : UserRole = Field(UserRole.VISITOR, description="User Role")