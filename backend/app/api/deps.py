from fastapi import Depends, HTTPException, status, Request
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from app.services.auth import auth_service
from app.schemas.User import SessionUser, UserRole
from app.services.ratelimiter import rate_limiter
from typing import Optional

security = HTTPBearer(auto_error=False)

async def get_current_user(
    request: Request,
    credentials: HTTPAuthorizationCredentials = Depends(security)
) -> SessionUser:
    # Try to get session from cookie first
    session_id = request.cookies.get("session_id")
    if session_id:
        session_data = await auth_service.get_session(session_id)
        if session_data:
            # Update IP address if changed
            client_ip = request.client.host
            if session_data.ipAddress != client_ip:
                await auth_service.update_user_location(
                    session_id, 
                    session_data.coords, 
                    client_ip
                )
            await auth_service.refresh_session(session_id)
            return session_data
    
    # Fallback to Bearer token (optional)
    if credentials:
        # Implement token verification if needed
        pass
    
    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Not authenticated",
    )

async def get_current_active_user(
    current_user: SessionUser = Depends(get_current_user)
) -> SessionUser:
    """Dependency to ensure user is active"""
    # You can add additional checks here if needed
    return current_user

async def require_role(required_role: UserRole):
    """Dependency factory for role-based access control"""
    async def role_checker(current_user: SessionUser = Depends(get_current_user)):
        if current_user.role != required_role and current_user.role != UserRole.ADMIN:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Requires {required_role.value} role"
            )
        return current_user
    return role_checker

# Specific role dependencies
require_admin = require_role(UserRole.ADMIN)
require_staff = require_role(UserRole.STAFF)
require_faculty = require_role(UserRole.FACULTY)

async def rate_limit_dependency(
    request: Request,
    current_user: Optional[SessionUser] = Depends(get_current_user)
):
    identifier = current_user.uuid if current_user else request.client.host
    user_role = current_user.role if current_user else UserRole.VISITOR
    endpoint = request.url.path.split('/')[-1]  # Get endpoint name
    
    await rate_limiter.check_rate_limit(identifier, endpoint, user_role)