from pydantic import BaseModel
from typing import Optional
from datetime import datetime


class QRCreate(BaseModel):
    location_name: str
    location_id: Optional[str] = None


class QRResponse(BaseModel):
    id: str
    location_name: str
    location_id: Optional[str]
    qr_data: str
    total_scans: int
    status: str
    # Was `str` — retyped to datetime to match every other timestamp field
    # in the Mongo migration (native BSON dates, not pre-formatted strings).
    # Whichever router builds this response should stop calling .isoformat()
    # (or similar) before returning these — pass the raw datetime through
    # and let Pydantic/FastAPI serialize it.
    created_at: datetime
    updated_at: datetime