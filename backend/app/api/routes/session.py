from fastapi import APIRouter, Depends, HTTPException, status, Response, Request
from app.schemas.auth import UserLogin, UserRegister, SessionUser, UserResponse, UserRole
from app.services.auth import auth_service
from app.api.deps import get_current_user, rate_limit_dependency, require_role
from app.core.config import settings
from datetime import datetime

router = APIRouter()

@router.post("/login", response_model=dict)
async def login(
    response: Response,
    request: Request,
    user_login: UserLogin
):
    # Rate limiting for login attempts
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
    
    # Get client IP and approximate coordinates (you can enhance this)
    client_ip = request.client.host
    # For now, using default coords - you can implement geo-IP lookup here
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
        max_age=settings.SESSION_EXPIRE_SECONDS,
        httponly=True,
        secure=True,  # Set to False for development
        samesite="lax"
    )
    
    return {
        "message": "Login successful",
        "user": UserResponse(
            uuid=session_data.uuid,
            username=session_data.username,
            email=session_data.email,
            full_name=session_data.full_name,
            role=session_data.role,
            campus_id=session_data.campus_id,
            coords=session_data.coords
        )
    }

@router.post("/register", response_model=dict)
async def register(
    response: Response,
    request: Request,
    user_register: UserRegister
):
    # Check if user already exists
    existing_user = await auth_service.get_user_by_email(user_register.email)
    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="User with this email already exists"
        )
    
    # Register new user
    user_data = user_register.dict()
    new_user = await auth_service.register_user(user_data)
    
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
        max_age=settings.SESSION_EXPIRE_SECONDS,
        httponly=True,
        secure=True,
        samesite="lax"
    )
    
    return {
        "message": "Registration successful",
        "user": UserResponse(
            uuid=session_data.uuid,
            username=session_data.username,
            email=session_data.email,
            full_name=session_data.full_name,
            role=session_data.role,
            campus_id=session_data.campus_id,
            coords=session_data.coords
        )
    }

@router.post("/logout")
async def logout(
    response: Response,
    request: Request,
    current_user: SessionUser = Depends(get_current_user)
):
    session_id = request.cookies.get("session_id")
    if session_id:
        await auth_service.delete_session(session_id, current_user.uuid)
    
    response.delete_cookie("session_id")
    return {"message": "Logged out successfully"}

@router.get("/me", response_model=UserResponse)
async def get_current_user_info(
    current_user: SessionUser = Depends(get_current_user)
):
    return UserResponse(
        uuid=current_user.uuid,
        username=current_user.username,
        email=current_user.email,
        full_name=current_user.full_name,
        role=current_user.role,
        campus_id=current_user.campus_id,
        coords=current_user.coords
    )

@router.post("/refresh")
async def refresh_session(
    request: Request,
    response: Response,
    current_user: SessionUser = Depends(get_current_user)
):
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
    """Update user's current coordinates"""
    session_id = request.cookies.get("session_id")
    if not session_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="No active session"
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

@router.get("/admin/stats")
async def get_admin_stats(
    current_user: SessionUser = Depends(require_role(UserRole.ADMIN))
):
    """Admin-only endpoint example"""
    return {
        "total_users": len(fake_users_db),
        "active_sessions": "N/A",  # You can implement this
        "message": "Admin statistics"
    }