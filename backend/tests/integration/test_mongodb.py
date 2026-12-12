"""Pruebas de integración con MongoDB."""

import pytest

from pymongo import AsyncMongoClient
from backend.app.core.config import settings
from backend.app.database.mongodb import database


@pytest.mark.asyncio
async def test_mongodb_connection():
    async with AsyncMongoClient(
        settings.MONGODB_URI,
        serverSelectionTimeoutMS=5000,
    ) as test_client:
        result = await test_client.admin.command("ping")

    assert result["ok"] == 1
    assert database.name == settings.MONGODB_DATABASE
