from fastapi import Depends, HTTPException, status, Request
from app.services.auth import get_auth_service    
from app.schemas.User import SessionUser, UserRole
from app.services.ratelimiter import rate_limiter

async def get_current_user(request: Request) -> SessionUser:
    session_id = request.cookies.get("session_id")
    if not session_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Not authenticated",
        )
    
    auth = get_auth_service()                 
    user = await auth.get_session(session_id) 
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired session",
        )
    
    return user

async def rate_limit_dependency(
    request: Request,
    current_user: SessionUser = Depends(get_current_user)
):
    return current_user

def require_role(required_role: UserRole):
    def role_checker(current_user: SessionUser = Depends(get_current_user)):
        if current_user.role != required_role and current_user.role != UserRole.ADMIN:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Insufficient permissions"
            )
        return current_user
    return role_checker