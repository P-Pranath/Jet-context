"""Authenticated model discovery with the user's own key."""
from fastapi import APIRouter, Depends, HTTPException, Response

from app.core.security import get_current_user
from app.services.openai_service import Provider, ProviderError, list_models, provider_credentials

router = APIRouter(prefix="/api/ai", tags=["AI"], dependencies=[Depends(get_current_user)])


@router.post("/models")
async def models(response: Response, provider: Provider = Depends(provider_credentials)):
    response.headers["Cache-Control"] = "no-store"
    try:
        return {"models": await list_models(provider)}
    except ProviderError as exc:
        raise HTTPException(502, str(exc)) from None
