import secrets
from typing import Annotated
from urllib.parse import urlencode

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import RedirectResponse
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.database import get_db
from app.deps import CurrentUser
from app.models.user import OAuthProvider, User
from app.schemas.user import Token, UserCreate, UserOut, UserUpdateRoles
from app.security import create_access_token, get_password_hash, verify_password

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/register", response_model=UserOut)
async def register(
    body: UserCreate,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> User:
    exists = await db.execute(select(User).where(User.email == body.email))
    if exists.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="Email already registered")
    if not body.is_host and not body.is_driver:
        raise HTTPException(status_code=400, detail="Select at least one role")
    user = User(
        email=body.email,
        hashed_password=get_password_hash(body.password),
        full_name=body.full_name,
        is_host=body.is_host,
        is_driver=body.is_driver,
        oauth_provider=OAuthProvider.email.value,
    )
    db.add(user)
    await db.flush()
    await db.refresh(user)
    return user


@router.post("/token", response_model=Token)
async def login(
    form: Annotated[OAuth2PasswordRequestForm, Depends()],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> Token:
    result = await db.execute(select(User).where(User.email == form.username))
    user = result.scalar_one_or_none()
    if user is None or not user.hashed_password or not verify_password(
        form.password, user.hashed_password
    ):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid credentials")
    if not user.is_active:
        raise HTTPException(status_code=403, detail="Inactive user")
    token = create_access_token(user.id)
    return Token(access_token=token)


@router.get("/me", response_model=UserOut)
async def me(user: CurrentUser) -> User:
    return user


@router.patch("/me/roles", response_model=UserOut)
async def update_roles(
    body: UserUpdateRoles,
    user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> User:
    if body.is_host is not None:
        user.is_host = body.is_host
    if body.is_driver is not None:
        user.is_driver = body.is_driver
    if not user.is_host and not user.is_driver:
        raise HTTPException(status_code=400, detail="At least one role required")
    await db.flush()
    await db.refresh(user)
    return user


@router.get("/oauth/google/start")
async def google_oauth_start() -> dict[str, str]:
    settings = get_settings()
    if not settings.google_client_id or not settings.google_redirect_uri:
        raise HTTPException(
            status_code=503,
            detail="Google OAuth not configured. Set GOOGLE_CLIENT_ID and GOOGLE_REDIRECT_URI.",
        )
    state = secrets.token_urlsafe(16)
    params = urlencode(
        {
            "client_id": settings.google_client_id,
            "redirect_uri": settings.google_redirect_uri,
            "response_type": "code",
            "scope": "openid email profile",
            "state": state,
            "access_type": "offline",
            "prompt": "consent",
        }
    )
    url = f"https://accounts.google.com/o/oauth2/v2/auth?{params}"
    return {"authorization_url": url, "state": state}


@router.get("/oauth/google/callback")
async def google_oauth_callback(
    db: Annotated[AsyncSession, Depends(get_db)],
    code: str = Query(...),
) -> RedirectResponse:
    settings = get_settings()
    if not settings.google_client_secret or not settings.google_redirect_uri:
        raise HTTPException(status_code=503, detail="Google OAuth not fully configured")
    async with httpx.AsyncClient() as client:
        token_res = await client.post(
            "https://oauth2.googleapis.com/token",
            data={
                "code": code,
                "client_id": settings.google_client_id,
                "client_secret": settings.google_client_secret,
                "redirect_uri": settings.google_redirect_uri,
                "grant_type": "authorization_code",
            },
            timeout=30.0,
        )
        if token_res.status_code != 200:
            raise HTTPException(status_code=400, detail="Google token exchange failed")
        tokens = token_res.json()
        access = tokens.get("access_token")
        user_res = await client.get(
            "https://www.googleapis.com/oauth2/v3/userinfo",
            headers={"Authorization": f"Bearer {access}"},
            timeout=30.0,
        )
        if user_res.status_code != 200:
            raise HTTPException(status_code=400, detail="Google userinfo failed")
        profile = user_res.json()
    email = profile.get("email")
    sub = profile.get("sub")
    name = profile.get("name") or email or "Google user"
    if not email or not sub:
        raise HTTPException(status_code=400, detail="Invalid Google profile")

    result = await db.execute(select(User).where(User.email == email))
    user = result.scalar_one_or_none()
    if user is None:
        user = User(
            email=email,
            hashed_password=None,
            full_name=name,
            is_host=False,
            is_driver=True,
            oauth_provider=OAuthProvider.google.value,
            oauth_sub=sub,
        )
        db.add(user)
        await db.flush()
    else:
        user.oauth_provider = OAuthProvider.google.value
        user.oauth_sub = sub

    await db.refresh(user)
    jwt_token = create_access_token(user.id)
    frontend = get_settings().cors_origin_list[0] if get_settings().cors_origin_list else "http://localhost:5173"
    return RedirectResponse(
        url=f"{frontend}/oauth/callback?token={jwt_token}",
        status_code=302,
    )


@router.get("/oauth/apple/start")
async def apple_oauth_start() -> dict[str, str]:
    settings = get_settings()
    if not settings.apple_client_id:
        raise HTTPException(
            status_code=501,
            detail="Sign in with Apple requires APPLE_CLIENT_ID, TEAM_ID, KEY_ID, and private key. "
            "Use email/password or Google for development.",
        )
    raise HTTPException(status_code=501, detail="Apple OAuth not implemented in this scaffold")
