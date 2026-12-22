import unittest
import uuid
from unittest.mock import AsyncMock

from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.core.datasets import owned_dataset
from app.models.models import Dataset, User


class DatasetAccessTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        engine = create_engine("sqlite://")
        self.addCleanup(engine.dispose)
        User.__table__.create(engine)
        Dataset.__table__.create(engine)
        session = Session(engine)
        self.addCleanup(session.close)
        owner = User(supabase_id="owner")
        self.dataset_id = uuid.uuid4()
        session.add_all([owner, User(supabase_id="other"),
                         Dataset(id=self.dataset_id, user=owner, filename="test.csv",
                                 file_path="test.csv", file_size_bytes=1)])
        session.commit()
        self.db = AsyncMock()
        self.db.execute.side_effect = session.execute

    async def test_owner_can_access(self):
        dataset = await owned_dataset(self.dataset_id, {"sub": "owner"}, self.db)
        self.assertEqual(dataset.id, self.dataset_id)

    async def test_other_user_and_missing_dataset_return_same_404(self):
        for dataset_id in (self.dataset_id, uuid.uuid4()):
            with self.assertRaises(HTTPException) as error:
                await owned_dataset(dataset_id, {"sub": "other"}, self.db)
            self.assertEqual(error.exception.status_code, 404)
            self.assertEqual(error.exception.detail, "Dataset not found")
