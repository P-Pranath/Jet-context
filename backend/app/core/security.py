"""Supabase JWT verification and user extraction middleware."""
import logging
from typing import Optional

import jwt
from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.config import Settings, get_settings

logger = logging.getLogger(__name__)

security_scheme = HTTPBearer(auto_error=False)



# In-memory cache for JWK client
_jwks_client = None

def _get_jwks_client(settings: Settings):
    global _jwks_client
    if _jwks_client is None:
        # Construct JWKS URL from Supabase URL (if available) or assume user provides full URL
        # For standard Supabase projects: {SUPABASE_URL}/auth/v1/.well-known/jwks.json
        # However, settings currently lacks SUPABASE_URL, only JWT_SECRET.
        # Fallback logic: If secret is NOT a secret but a URL or if we add SUPABASE_URL to settings.
        
        # Simplify: If secret looks like a secret (HMAC), use it.
        # If algorithm is ES256/RS256, we need JWKS.
        pass
    return _jwks_client

# In-memory cache for JWK client
_jwks_client = None

def _get_jwks_client(settings: Settings):
    global _jwks_client
    if _jwks_client is None:
        if not settings.supabase_url:
             # Try to infer from potential URL in secret field if user made a mistake, or return None
             return None
        
        jwks_url = f"{settings.supabase_url}/auth/v1/.well-known/jwks.json"
        _jwks_client = jwt.PyJWKClient(jwks_url)
    return _jwks_client

def _decode_supabase_jwt(token: str, settings: Settings) -> dict:
    """Decode and verify a Supabase JWT. Returns the payload dict."""
    try:
        # Default symmetric verification (HS256) using the secret
        # We try this first as it's faster and covers legacy/standard projects
        return jwt.decode(
            token,
            settings.supabase_jwt_secret,
            algorithms=["HS256"],
            audience="authenticated",
        )
    except (jwt.InvalidAlgorithmError, jwt.InvalidSignatureError, jwt.DecodeError) as hs256_error:
        # If HS256 fails, check if we should try JWKS (ES256/RS256)
        try:
             unverified_header = jwt.get_unverified_header(token)
             alg = unverified_header.get('alg')
        except:
             raise hs256_error # If we can't read header, original error is likely correct

        if alg in ['RS256', 'ES256']:
            jwks_client = _get_jwks_client(settings)
            if not jwks_client:
                 logger.error(f"Token uses {alg} but SUPABASE_URL is not set in backend/.env for JWKS verification.")
                 raise HTTPException(
                     status_code=status.HTTP_401_UNAUTHORIZED,
                     detail="Configuration Error: SUPABASE_URL required for ES256 verification.",
                 )
            
            try:
                signing_key = jwks_client.get_signing_key_from_jwt(token)
                return jwt.decode(
                    token,
                    signing_key.key,
                    algorithms=["RS256", "ES256"],
                    audience="authenticated",
                )
            except Exception as jwks_error:
                 logger.error(f"JWKS Verification Failed: {jwks_error}")
                 raise HTTPException(
                     status_code=status.HTTP_401_UNAUTHORIZED,
                     detail=f"Invalid token (JWKS): {jwks_error}",
                 )
        
        # If not RS256/ES256, raise the original HS256 error
        raise hs256_error

    except jwt.ExpiredSignatureError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token has expired",
        )
    except jwt.InvalidTokenError as exc:
        logger.error(f"JWT Verification Failed: {exc}")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Invalid token: {exc}",
        )


async def get_current_user(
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

    # Pass settings object instead of just the secret, to allow JWKS access if needed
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

    logger.info("Authenticated user %s", user_id)
    return payload
