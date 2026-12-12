"""Isolated transaction fixtures for unit tests."""

from unittest.mock import AsyncMock, MagicMock

import pytest

from backend.app.database import mongodb


@pytest.fixture(autouse=True)
def isolated_mongodb(monkeypatch):
    session = MagicMock()
    session.in_transaction = True
    session.__aenter__ = AsyncMock(return_value=session)
    session.__aexit__ = AsyncMock(return_value=False)

    transaction = MagicMock()
    transaction.__aenter__ = AsyncMock(
        return_value=transaction
    )
    transaction.__aexit__ = AsyncMock(return_value=False)

    session.start_transaction.return_value = transaction

    client = MagicMock()
    client.start_session = AsyncMock(return_value=session)

    monkeypatch.setattr(mongodb, "client", client)

    return session
