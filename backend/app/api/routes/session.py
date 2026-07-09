# session.py
from fastapi import APIRouter, Depends, HTTPException, status, Response, Request
from app.schemas.User import UserLogin, UserRegister, SessionUser, UserResponse, UserRole
from app.services.auth import get_auth_service   # changed import
from app.api.deps import get_current_user, rate_limit_dependency, require_role
from app.core.config import settings
from datetime import datetime
from app.services.ratelimiter import rate_limiter
from typing import List

router = APIRouter(prefix="/session")

@router.post("/login", response_model=dict)
async def login(
    response: Response,
    request: Request,
    user_login: UserLogin
):
    await rate_limiter.check_rate_limit(
        f"login:{user_login.email}", 
        "login", 
        UserRole.VISITOR
    )
    
    auth = get_auth_service()   # <-- get instance
    user = await auth.authenticate_user(
        user_login.email, 
        user_login.password
    )
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
        )
    
    client_ip = request.client.host
    coords = user.get("coords", [0.0, 0.0])
    
    session_id, session_data = await auth.create_session(
        user, 
        client_ip, 
        coords
    )
    
    response.set_cookie(
        key="session_id",
        value=session_id,
        max_age=3600,
        httponly=True,
        secure=False,
        samesite="lax",
        path="/"
    )
    
    return {
        "message": "Login successful",
        "user": UserResponse(
            uuid=session_data.uuid,
            email=session_data.email,
            full_name=session_data.full_name,
            role=session_data.role,
            coords=session_data.coords
        )
    }

@router.post("/register", response_model=dict)
async def register(
    response: Response,
    request: Request,
    user_register: UserRegister
):
    await rate_limiter.check_rate_limit(
        f"register:{user_register.email}", 
        "register", 
        UserRole.VISITOR
    )
    
    auth = get_auth_service()
    existing_user = await auth.get_user_by_email(user_register.email)
    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="User with this email already exists"
        )
    
    user_data = user_register.dict()
    user_data["username"] = user_register.email.split('@')[0]
    
    try:
        new_user = await auth.register_user(user_data)
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e)
        )
    
    client_ip = request.client.host
    session_id, session_data = await auth.create_session(
        new_user, 
        client_ip, 
        [0.0, 0.0]
    )
    
    response.set_cookie(
        key="session_id",
        value=session_id,
        max_age=3600,
        httponly=True,
        secure=False,
        samesite="lax",
        path="/"
    )
    
    return {
        "message": "Registration successful",
        "user": UserResponse(
            uuid=session_data.uuid,
            email=session_data.email,
            full_name=session_data.full_name,
            role=session_data.role,
            coords=session_data.coords
        )
    }

@router.post("/logout")
async def logout(
    response: Response,
    request: Request,
    current_user: SessionUser = Depends(get_current_user)
):
    await rate_limiter.check_rate_limit(
        f"logout:{current_user.uuid}", 
        "public", 
        current_user.role
    )
    
    auth = get_auth_service()
    session_id = request.cookies.get("session_id")
    if session_id:
        await auth.delete_session(session_id, current_user.uuid)
    
    response.delete_cookie("session_id")
    return {"message": "Logged out successfully"}

@router.get("/me", response_model=UserResponse)
async def get_current_user_info(
    current_user: SessionUser = Depends(get_current_user)
):
    await rate_limiter.check_rate_limit(
        f"profile:{current_user.uuid}", 
        "public", 
        current_user.role
    )
    
    return UserResponse(
        uuid=current_user.uuid,
        email=current_user.email,
        full_name=current_user.full_name,
        role=current_user.role,
        coords=current_user.coords
    )

@router.post("/refresh")
async def refresh_session(
    request: Request,
    response: Response,
    current_user: SessionUser = Depends(get_current_user)
):
    await rate_limiter.check_rate_limit(
        f"refresh:{current_user.uuid}", 
        "public", 
        current_user.role
    )
    
    auth = get_auth_service()
    session_id = request.cookies.get("session_id")
    if session_id and await auth.refresh_session(session_id):
        return {"message": "Session refreshed"}
    
    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="No active session"
    )

@router.put("/location")
async def update_location(
    request: Request,
    coords: List[float],
    current_user: SessionUser = Depends(get_current_user)
):
    await rate_limiter.check_rate_limit(
        f"location:{current_user.uuid}", 
        "location", 
        current_user.role
    )
    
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
        request.client.host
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
async def get_user_profile(
    current_user: SessionUser = Depends(get_current_user)
):
    await rate_limiter.check_rate_limit(
        f"profile:{current_user.uuid}", 
        "public", 
        current_user.role
    )
    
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
async def get_session_status(
    current_user: SessionUser = Depends(get_current_user)
):
    await rate_limiter.check_rate_limit(
        f"status:{current_user.uuid}", 
        "public", 
        current_user.role
    )
    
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