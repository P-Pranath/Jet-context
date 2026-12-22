"""Supabase JWT verification and user extraction middleware."""
from functools import lru_cache
from typing import Optional

import jwt
from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.config import Settings, get_settings

security_scheme = HTTPBearer(auto_error=False)


@lru_cache(maxsize=4)
def _get_jwks_client(url: str) -> jwt.PyJWKClient:
    return jwt.PyJWKClient(f"{url}/auth/v1/.well-known/jwks.json", timeout=8)


def _decode_supabase_jwt(token: str, settings: Settings) -> dict:
    """Verify tokens using only the configured project's signing material."""
    try:
        alg = jwt.get_unverified_header(token).get("alg")
        if alg == "HS256":
            if not settings.supabase_jwt_secret or settings.supabase_jwt_secret in {
                "your-supabase-jwt-secret-here", "your-jwt-secret-here",
            }:
                raise jwt.InvalidTokenError()
            key = settings.supabase_jwt_secret
        elif alg in ("ES256", "RS256"):
            if not settings.supabase_url:
                raise HTTPException(status_code=503, detail="Supabase URL is missing on the API.")
            client = _get_jwks_client(settings.supabase_url)
            key = client.get_signing_key_from_jwt(token).key
        else:
            raise jwt.InvalidTokenError()
        return jwt.decode(
            token, key, algorithms=[alg], audience="authenticated",
            options={"require": ["exp", "sub"]},
        )
    except jwt.exceptions.PyJWKClientConnectionError as exc:
        raise HTTPException(status_code=503, detail="Sign-in verification unavailable.") from exc
    except jwt.PyJWTError as exc:
        raise HTTPException(status_code=401, detail="Invalid or expired session.") from exc


def get_current_user(
    request: Request,
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security_scheme),
    settings: Settings = Depends(get_settings),
) -> dict:
    """FastAPI dependency that extracts and validates the current user from the JWT.

    Returns the full decoded JWT payload with at minimum a ``sub`` (user id) field.
    """
    if credentials is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing authorization header",
        )

    payload = _decode_supabase_jwt(credentials.credentials, settings)
    user_id: Optional[str] = payload.get("sub")
    if user_id is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token missing 'sub' claim",
        )

    # Attach user context to request state for downstream usage
    request.state.user_id = user_id
    request.state.user_email = payload.get("email", "")

    return payload
