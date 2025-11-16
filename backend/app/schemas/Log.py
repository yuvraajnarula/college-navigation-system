from pydantic import BaseModel, Field
from typing import Optional, List
from enum import Enum
from datetime import datetime

class LogEventType(str, Enum):
    LOCATION_CREATED = "location_created"
    LOCATION_UPDATED = "location_updated"
    QR_SCANNED = "qr_scanned"
    USER_ACCESS = "user_access"
    SYSTEM_EVENT = "system_event"

class LogStatus(str, Enum):
    INFO = "info"
    WARNING = "warning"
    ERROR = "error"
    DEBUG = "debug"

class LogEntry(BaseModel):
    timestamp: datetime = Field(default_factory=datetime.utcnow, description="Event timestamp in UTC")
    event_type: LogEventType = Field(..., description="Type of the log event")
    status: LogStatus = Field(LogStatus.INFO, description="Severity or status of the event")
    location_name: Optional[str] = Field(None, description="Name of the location related to this event")
    user_uuid: Optional[str] = Field(None, description="UUID of the user involved in this event")
    user_role: Optional[str] = Field(None, description="Role of the user involved")
    details: Optional[str] = Field(None, description="Additional information about the event")
    tags: Optional[List[str]] = Field(default_factory=list, description="Optional tags for categorization")