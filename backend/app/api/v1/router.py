from fastapi import APIRouter

from app.api.v1 import (
    access_requests,
    analytics,
    audit_logs,
    auth,
    classifications,
    documents,
    mac,
    settings,
    users,
)

api_router = APIRouter(prefix="/api/v1")

api_router.include_router(auth.router)
api_router.include_router(users.router)
api_router.include_router(documents.router)
api_router.include_router(mac.router)
api_router.include_router(access_requests.router)
api_router.include_router(audit_logs.router)
api_router.include_router(analytics.router)
api_router.include_router(classifications.router)
api_router.include_router(settings.router)
