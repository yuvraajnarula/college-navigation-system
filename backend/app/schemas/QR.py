from pydantic import BaseModel
from typing import Optional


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
    created_at: str
    updated_at: str
    