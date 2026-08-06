# session.py
from fastapi import APIRouter, HTTPException, status, Response, Request
from app.schemas.User import SessionUser, UserResponse, UserRole, UserLogin
from app.services.auth import get_auth_service
from app.core.config import settings
from datetime import datetime
from app.services.ratelimiter import rate_limiter
from typing import Any, List

router = APIRouter(prefix="/session")


def _serialize_user_response(session_data: Any) -> UserResponse:
    if isinstance(session_data, dict):
        return UserResponse(
            uuid=session_data.get("uuid"),
            email=session_data.get("email"),
            full_name=session_data.get("full_name"),
            role=session_data.get("role", UserRole.VISITOR),
            coords=session_data.get("coords", [0.0, 0.0]),
        )

    return UserResponse(
        uuid=session_data.uuid,
        email=session_data.email,
        full_name=session_data.full_name,
        role=session_data.role,
        coords=session_data.coords,
    )

@router.post("/login", response_model=dict)
async def login(
    response: Response,
    request: Request,
):
    client_ip = request.client.host if request.client else "unknown"
    await rate_limiter.check_rate_limit(
        f"guest_login:{client_ip}",
        "login",
        UserRole.VISITOR
    )

    auth = get_auth_service()
    user = await auth.create_guest_user(client_ip, [0.0, 0.0])

    session_id, session_data = await auth.create_session(
        user,
        client_ip,
        user.get("coords", [0.0, 0.0])
    )

    response.set_cookie(
        key="session_id",
        value=session_id,
        max_age=3600,
        httponly=True,
        secure=True,
        samesite="none",
        path="/"
    )

    return {
        "message": "Guest login successful",
        "user": _serialize_user_response(session_data)
    }


@router.post("/admin-login", response_model=dict)
async def admin_login(
    credentials: UserLogin,
    response: Response,
    request: Request,
):
    client_ip = request.client.host if request.client else "unknown"
    await rate_limiter.check_rate_limit(
        f"admin_login:{client_ip}",
        "admin_login",
        UserRole.ADMIN
    )

    auth = get_auth_service()
    user = await auth.authenticate_user(credentials.email, credentials.password)
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid credentials")

    # Ensure user is admin
    if user.get("role") != UserRole.ADMIN:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Insufficient privileges")

    session_id, session_data = await auth.create_session(
        user,
        client_ip,
        user.get("coords", [0.0, 0.0])
    )

    response.set_cookie(
        key="session_id",
        value=session_id,
        max_age=settings.SESSION_EXPIRE_SECONDS,
        httponly=True,
        secure=True,
        samesite="none",
        path="/"
    )

    return {
        "message": "Admin login successful",
        "user": _serialize_user_response(session_data)
    }

@router.post("/register", response_model=dict)
async def register():
    raise HTTPException(
        status_code=status.HTTP_410_GONE,
        detail="Registration is disabled. Please use guest login instead."
    )

@router.post("/logout")
async def logout(response: Response, request: Request):
    session_id = request.cookies.get("session_id")
    if session_id:
        auth = get_auth_service()
        await auth.delete_session(session_id, "guest")

    response.delete_cookie("session_id")
    return {"message": "Logged out successfully"}

@router.get("/me", response_model=UserResponse)
async def get_current_user_info(request: Request):
    session_id = request.cookies.get("session_id")
    if not session_id:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Not authenticated")

    auth = get_auth_service()
    current_user = await auth.get_session_user(session_id)
    if not current_user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired session")

    return UserResponse(
        uuid=current_user.uuid,
        email=current_user.email,
        full_name=current_user.full_name,
        role=current_user.role,
        coords=current_user.coords
    )

@router.post("/refresh")
async def refresh_session(request: Request, response: Response):
    auth = get_auth_service()
    session_id = request.cookies.get("session_id")
    if session_id and await auth.refresh_session(session_id):
        return {"message": "Session refreshed"}

    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="No active session"
    )

@router.put("/location")
async def update_location(request: Request, coords: List[float]):
    auth = get_auth_service()
    session_id = request.cookies.get("session_id")
    if not session_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="No active session"
        )

    if len(coords) != 2:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Coordinates must be a list of 2 numbers [latitude, longitude]"
        )

    updated_user = await auth.update_user_location(
        session_id,
        coords,
        request.client.host or "unknown"
    )

    if updated_user:
        return {
            "message": "Location updated",
            "coords": updated_user.coords,
            "last_updated": updated_user.last_updated
        }

    raise HTTPException(
        status_code=status.HTTP_404_NOT_FOUND,
        detail="Session not found"
    )

@router.get("/profile")
async def get_user_profile(request: Request):
    session_id = request.cookies.get("session_id")
    if not session_id:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Not authenticated")

    auth = get_auth_service()
    current_user = await auth.get_session_user(session_id)
    if not current_user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired session")

    return {
        "uuid": current_user.uuid,
        "username": current_user.username,
        "email": current_user.email,
        "full_name": current_user.full_name,
        "role": current_user.role,
        "coords": current_user.coords,
        "ip_address": current_user.ipAddress,
        "last_updated": current_user.last_updated
    }

@router.get("/status")
async def get_session_status(request: Request):
    session_id = request.cookies.get("session_id")
    if not session_id:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Not authenticated")

    auth = get_auth_service()
    current_user = await auth.get_session_user(session_id)
    if not current_user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired session")

    return {
        "is_active": True,
        "user": {
            "uuid": current_user.uuid,
            "email": current_user.email,
            "role": current_user.role,
            "full_name": current_user.full_name
        },
        "last_updated": current_user.last_updated
    }