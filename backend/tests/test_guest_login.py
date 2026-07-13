import unittest
from unittest.mock import AsyncMock, patch
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api.routes import session as session_route, path as path_route


class GuestLoginTests(unittest.TestCase):
    def setUp(self):
        app = FastAPI()
        app.include_router(session_route.router, prefix="/api/v1")
        app.include_router(path_route.router, prefix="/api/v1")
        self.client = TestClient(app)

    def test_guest_login_creates_session_without_credentials(self):
        class DummyAuthService:
            async def create_guest_user(self, ip: str, coords: list):
                return {
                    "uuid": "guest-uuid",
                    "username": "guest",
                    "email": "guest@example.com",
                    "full_name": "Guest User",
                    "role": "visitor",
                    "coords": [0.0, 0.0],
                }

            async def create_session(self, user, ip, coords):
                return "session-id", user

        with patch.object(session_route, "get_auth_service", return_value=DummyAuthService()), patch.object(
            session_route.rate_limiter, "check_rate_limit", new=AsyncMock()
        ):
            response = self.client.post("/api/v1/session/login")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["message"], "Guest login successful")
        self.assertEqual(response.json()["user"]["role"], "visitor")

    def test_locations_are_available_without_auth(self):
        response = self.client.get("/api/v1/locations")

        self.assertEqual(response.status_code, 200)
        self.assertIn("points", response.json())
        self.assertIn("lines", response.json())


if __name__ == "__main__":
    unittest.main()
