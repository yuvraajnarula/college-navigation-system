from pydantic import BaseModel
from datetime import datetime
from typing import Optional


class EventCreate(BaseModel):
    title: str
    description: Optional[str] = None
    location: str
    category: Optional[str] = None
    start_time: datetime
    end_time: datetime
    event_poc: Optional[str] = None
    event_poc_contact: Optional[str] = None


class EventResponse(BaseModel):
    id: str
    title: str
    description: Optional[str]
    location: str
    category: Optional[str]
    start_time: datetime
    end_time: datetime
    event_poc: Optional[str] = None
    event_poc_contact: Optional[str] = None
    status: str
    # Was required (`int`) but nothing ever writes this field on create —
    # made optional with a default so get_all_events() stops failing
    # validation on every existing/new event doc.
    attendees: Optional[int] = 0
    created_at: datetime