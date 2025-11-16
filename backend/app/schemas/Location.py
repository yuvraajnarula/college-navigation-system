from pydantic import BaseModel, Field
from typing import List, Optional
from datetime import datetime 
from enum import Enum 

class AccessLevel(Enum):
    PUBLIC = "public"
    RESTRICTED = "restricted"
    TIME_BASED = "time_based"
    STAFF_ONLY = "staff_only"

class Location(BaseModel):
    name: str 
    coords : List[float]
    qr_gen : str 
    refresh_duration: int = Field(24*60*60, description="Cache refresh duration in seconds")
    description: Optional[str] = Field(None, description="Optional description of the location")
    last_updated: Optional[datetime] = Field(None, description="Timestamp of last update")
    access_level : AccessLevel = Field(AccessLevel.PUBLIC, description="Access level")