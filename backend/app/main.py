from fastapi import FastAPI, APIRouter

from api.routes import index, qr, session

def create_app():
    app = FastAPI(
        title="College Navigation System",
        version="1.0.0"
    )

    api_router = APIRouter(prefix="/api/v1")

    api_router.include_router(index.router)
    api_router.include_router(qr.router)     
    api_router.include_router(session.router)
    app.include_router(api_router)

    print(api_router.routes)
    return app

app = create_app()
