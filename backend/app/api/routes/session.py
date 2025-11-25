from fastapi import APIRouter, Depends, HTTPException, status, Response, Request
from app.schemas.User import UserLogin, UserRegister, SessionUser, UserResponse, UserRole
from app.services.auth import auth_service  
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
    
    user = await auth_service.authenticate_user(
        user_login.email, 
        user_login.password
    )
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
        )
    
    # Get client IP and approximate coordinates
    client_ip = request.client.host
    # Use user's stored coords or default
    coords = user.get("coords", [0.0, 0.0])
    
    session_id, session_data = await auth_service.create_session(
        user, 
        client_ip, 
        coords
    )
    
    # Set session cookie
    response.set_cookie(
        key="session_id",
        value=session_id,
        max_age=3600,
        httponly=True,
        secure=False,  # Set to False for local development
        samesite="lax",  # Changed from "none" for better compatibility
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
    # For register, use VISITOR since user isn't authenticated yet
    await rate_limiter.check_rate_limit(
        f"register:{user_register.email}", 
        "register", 
        UserRole.VISITOR
    )
    
    # Check if user already exists
    existing_user = await auth_service.get_user_by_email(user_register.email)
    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="User with this email already exists"
        )
    
    # Register new user - convert to dict and add username
    user_data = user_register.dict()
    user_data["username"] = user_register.email.split('@')[0]  # Generate username from email
    
    try:
        new_user = await auth_service.register_user(user_data)
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e)
        )
    
    # Auto-login after registration
    client_ip = request.client.host
    session_id, session_data = await auth_service.create_session(
        new_user, 
        client_ip, 
        [0.0, 0.0]
    )
    
    response.set_cookie(
        key="session_id",
        value=session_id,
        max_age=3600,
        httponly=True,
        secure=False,  # Set to False for local development
        samesite="lax",  # Changed from "none" for better compatibility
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
    # All roles can logout - uses current_user's actual role for rate limiting
    await rate_limiter.check_rate_limit(
        f"logout:{current_user.uuid}", 
        "public", 
        current_user.role
    )
    
    session_id = request.cookies.get("session_id")
    if session_id:
        await auth_service.delete_session(session_id, current_user.uuid)
    
    response.delete_cookie("session_id")
    return {"message": "Logged out successfully"}

@router.get("/me", response_model=UserResponse)
async def get_current_user_info(
    current_user: SessionUser = Depends(get_current_user)
):
    # All roles can access their own info - uses current_user's actual role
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
    # All roles can refresh their session - uses current_user's actual role
    await rate_limiter.check_rate_limit(
        f"refresh:{current_user.uuid}", 
        "public", 
        current_user.role
    )
    
    session_id = request.cookies.get("session_id")
    if session_id and await auth_service.refresh_session(session_id):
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
    # Uses current_user's actual role for appropriate rate limits
    await rate_limiter.check_rate_limit(
        f"location:{current_user.uuid}", 
        "location", 
        current_user.role
    )
    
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
    
    updated_user = await auth_service.update_user_location(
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
    # Uses current_user's actual role for appropriate rate limits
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
    # Uses current_user's actual role for appropriate rate limits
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