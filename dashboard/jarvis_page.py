"""Page de supervision JARVIS — état documentaire, sans exécution système."""
from __future__ import annotations

from pathlib import Path

from fastapi import APIRouter, Request
from fastapi.templating import Jinja2Templates

from api import API_VERSION
from auth import is_configured
import services

BASE_DIR = Path(__file__).resolve().parent
templates = Jinja2Templates(directory=str(BASE_DIR / "templates"))
router = APIRouter()


@router.get("/jarvis", include_in_schema=False)
def jarvis_page(request: Request):
    params = request.query_params
    context = {
        "request": request,
        "nav": "jarvis",
        "flash": params.get("msg"),
        "flash_kind": params.get("kind", "ok"),
        "api_configured": is_configured(),
        "api_version": API_VERSION,
        "actions": services.ACTIONS,
        "roots": services.ROOTS,
        "types": services.TYPES,
        "statuses": services.STATUSES,
        "priorities": services.PRIORITIES,
        "status_labels": services.STATUS_LABELS,
        "priority_labels": services.PRIORITY_LABELS,
    }
    return templates.TemplateResponse(request, "jarvis.html", context)
