from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel
from app.services.routing_engine import get_routing_engine
from app.api.deps import get_current_user


router = APIRouter(prefix="/path", tags=["Routing"])


class PathRequest(BaseModel):
    start: str
    end: str


@router.post("")
async def compute_path(payload: PathRequest, current_user = Depends(get_current_user)):
    engine = get_routing_engine()

    route, status = engine.compute_route(
        payload.start,
        payload.end,
        current_user.role
    )

    if route is None:
        raise HTTPException(status_code=404, detail=status)

    return {
        "status": status,
        "route": route
    }
