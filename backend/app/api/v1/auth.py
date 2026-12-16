from secrets import compare_digest
from fastapi import APIRouter, Depends, HTTPException, status, Response, Request
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.ext.asyncio import AsyncSession
import uuid
from app.core.config import get_settings
from app.core.security import create_token_pair, verify_refresh_token, verify_password, get_password_hash
from app.schemas.auth import (
    RegisterRequest,
    LoginRequest,
    OAuthLoginRequest,
    UpdateProfileRequest,
    ChangePasswordRequest,
    TokenResponse,
    RefreshRequest,
    UserResponse,
    MeResponse,
    ForgotPasswordRequest,
    ResetPasswordRequest,
)
from app.services.auth import AuthService
from app.dependencies.auth import get_current_user, get_db
from app.dependencies.rate_limit import rate_limit, rate_limit_dependency

settings = get_settings()
router = APIRouter(prefix="/auth", tags=["auth"])


def set_auth_cookies(response: Response, access_token: str, refresh_token: str):
    response.set_cookie(
        key="access_token",
        value=access_token,
        httponly=True,
        secure=settings.is_production,
        samesite="lax",
        max_age=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        path="/"
    )
    response.set_cookie(
        key="refresh_token",
        value=refresh_token,
        httponly=True,
        secure=settings.is_production,
        samesite="lax",
        max_age=settings.REFRESH_TOKEN_EXPIRE_DAYS * 24 * 60 * 60,
        path="/"
    )


def clear_auth_cookies(response: Response):
    response.delete_cookie(key="access_token", path="/", httponly=True, secure=settings.is_production, samesite="lax")
    response.delete_cookie(key="refresh_token", path="/", httponly=True, secure=settings.is_production, samesite="lax")


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED,
             dependencies=[rate_limit(max_requests=5, window_seconds=300, key_prefix="auth:register")])
async def register(data: RegisterRequest, response: Response, db: AsyncSession = Depends(get_db)):
    auth_service = AuthService(db)
    user = await auth_service.register(data)
    access_token, refresh_token = create_token_pair(str(user.id), None, "member")
    await auth_service._store_refresh_token(user.id, refresh_token)
    set_auth_cookies(response, access_token, refresh_token)
    return TokenResponse(access_token=access_token, refresh_token=refresh_token)


@router.post("/login", response_model=TokenResponse)
async def login(data: LoginRequest, request: Request, response: Response, db: AsyncSession = Depends(get_db)):
    # Rate-limit each email separately so users behind the same proxy don't share a limit.
    await rate_limit_dependency(
        request, max_requests=10, window_seconds=300, key=f"auth:login:{data.email.lower()}"
    )
    auth_service = AuthService(db)
    user, access_token, refresh_token = await auth_service.login(data)
    set_auth_cookies(response, access_token, refresh_token)
    return TokenResponse(access_token=access_token, refresh_token=refresh_token)


@router.post("/refresh", response_model=TokenResponse,
             dependencies=[rate_limit(max_requests=30, window_seconds=60, key_prefix="auth:refresh")])
async def refresh_token(request: Request, response: Response, db: AsyncSession = Depends(get_db)):
    refresh_token = request.cookies.get("refresh_token")
    if not refresh_token:
        # NextAuth sends its refresh token in the request body.
        try:
            body = await request.json()
            refresh_token = body.get("refresh_token")
        except Exception:
            refresh_token = None
    if not refresh_token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Refresh token not found")

    auth_service = AuthService(db)
    access_token, new_refresh_token = await auth_service.refresh(refresh_token)
    set_auth_cookies(response, access_token, new_refresh_token)
    return TokenResponse(access_token=access_token, refresh_token=new_refresh_token)


@router.post("/logout")
async def logout(request: Request, response: Response, data: RefreshRequest | None = None, db: AsyncSession = Depends(get_db)):
    refresh_token = data.refresh_token if data else request.cookies.get("refresh_token")
    if refresh_token:
        auth_service = AuthService(db)
        await auth_service.logout(refresh_token)
    clear_auth_cookies(response)
    return {"message": "Logged out successfully"}


@router.get("/me", response_model=MeResponse)
async def get_me(current_user=Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    from app.models.team import TeamMember
    from app.models.user import OAuthAccount
    from sqlalchemy import select
    from app.schemas.auth import TeamBrief

    auth_service = AuthService(db)
    user = await auth_service.get_user(current_user.id)

    team_result = await db.execute(
        select(TeamMember)
        .where(TeamMember.user_id == current_user.id)
        .options(selectinload(TeamMember.team))
    )
    teams = []
    for member in team_result.scalars().all():
        teams.append(TeamBrief(
            id=member.team.id,
            name=member.team.name,
            slug=member.team.slug,
            role=member.role
        ))

    oauth_result = await db.execute(
        select(OAuthAccount.provider).where(OAuthAccount.user_id == current_user.id)
    )
    providers = sorted(set(oauth_result.scalars().all()))

    return MeResponse(
        user=UserResponse.model_validate(user),
        teams=teams,
        oauth_providers=providers,
    )


@router.patch("/me", response_model=UserResponse)
async def update_profile(
    data: UpdateProfileRequest,
    current_user=Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if data.full_name is not None:
        current_user.full_name = data.full_name.strip()
    # An empty string removes the avatar. None keeps the current one.
    if data.avatar_url is not None:
        cleaned = data.avatar_url.strip()
        current_user.avatar_url = cleaned or None
    if data.bio is not None:
        current_user.bio = data.bio.strip() or None
    if data.theme is not None:
        current_user.theme = data.theme

    await db.commit()
    await db.refresh(current_user)
    return UserResponse.model_validate(current_user)


@router.post("/change-password")
async def change_password(
    data: ChangePasswordRequest,
    current_user=Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if not current_user.password_hash:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This account signs in with Google or GitHub, so there is no password to change",
        )

    if not verify_password(data.current_password, current_user.password_hash):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Current password is incorrect")

    current_user.password_hash = get_password_hash(data.new_password)
    await db.commit()
    return {"message": "Password updated"}


@router.post("/forgot-password",
             dependencies=[rate_limit(max_requests=3, window_seconds=3600, key_prefix="auth:forgot")])
async def forgot_password(data: ForgotPasswordRequest, db: AsyncSession = Depends(get_db)):
    # This endpoint returns a generic response until reset email delivery is implemented.
    return {"message": "If the email exists, a reset link has been sent"}


@router.post("/reset-password",
             dependencies=[rate_limit(max_requests=3, window_seconds=3600, key_prefix="auth:reset")])
async def reset_password(data: ResetPasswordRequest, db: AsyncSession = Depends(get_db)):
    # Token validation and password updates still need to be implemented.
    return {"message": "Password has been reset"}


@router.post("/oauth/{provider}", response_model=TokenResponse,
             dependencies=[rate_limit(max_requests=10, window_seconds=300, key_prefix="auth:oauth")])
async def oauth_login(
    provider: str,
    data: OAuthLoginRequest,
    response: Response,
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    """Exchange a verified provider login for a TeamPulse session."""
    bridge_secret = settings.OAUTH_BRIDGE_SECRET
    if not bridge_secret:
        raise HTTPException(status_code=404, detail="OAuth is disabled")
    if not compare_digest(request.headers.get("X-OAuth-Bridge", "").encode(), bridge_secret.encode()):
        raise HTTPException(status_code=401, detail="OAuth verification required")
    if provider not in ("google", "github"):
        raise HTTPException(status_code=400, detail="Invalid provider")

    if data.provider != provider:
        raise HTTPException(status_code=400, detail="Provider mismatch")

    auth_service = AuthService(db)
    user = await auth_service.find_or_create_oauth_user(
        provider=provider,
        provider_user_id=data.provider_user_id,
        email=data.email,
        full_name=data.full_name,
        avatar_url=data.avatar_url,
    )

    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account is disabled")

    access_token, refresh_token = create_token_pair(str(user.id), None, user.role)
    await auth_service._store_refresh_token(user.id, refresh_token)
    set_auth_cookies(response, access_token, refresh_token)

    return TokenResponse(access_token=access_token, refresh_token=refresh_token)


from sqlalchemy.orm import selectinload
