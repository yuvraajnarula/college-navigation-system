from fastapi import APIRouter, HTTPException
from app.schemas.Event import EventCreate
from app.services.event import get_event_service

router = APIRouter(tags=["Events"])


@router.get("/events")
def get_events():
    service = get_event_service()
    return service.get_all_events()


@router.post("/events")
def create_event(event: EventCreate):
    service = get_event_service()

    event_id = service.create_event(event)

    return {
        "success": True,
        "event_id": event_id
    }


@router.delete("/events/{event_id}")
def delete_event(event_id: str):
    service = get_event_service()

    try:
        service.delete_event(event_id)

        return {
            "success": True
        }

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=str(e)
        )

@router.put("/events/{event_id}")
def update_event(event_id: str, event: EventCreate):
    service = get_event_service()

    try:
        service.update_event(event_id, event)

        return {
            "success": True
        }

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=str(e)
        )
