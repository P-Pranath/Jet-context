import time
import unittest
from unittest.mock import patch

import jwt
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi import HTTPException

from app.core.config import Settings
from app.core.security import _decode_supabase_jwt


class AuthTests(unittest.TestCase):
    def setUp(self):
        self.claims = {"sub": "user", "aud": "authenticated", "exp": int(time.time()) + 60}
        self.settings = Settings(_env_file=None, supabase_url="https://project.supabase.co/",
                                 supabase_jwt_secret="a" * 40)

    def test_legacy_session(self):
        token = jwt.encode(self.claims, self.settings.supabase_jwt_secret, algorithm="HS256")
        self.assertEqual(_decode_supabase_jwt(token, self.settings), self.claims)

    def test_invalid_sessions(self):
        for token in ("invalid", jwt.encode(self.claims, "b" * 40),
                      jwt.encode(dict(self.claims, exp=1), self.settings.supabase_jwt_secret)):
            with self.assertRaises(HTTPException) as error:
                _decode_supabase_jwt(token, self.settings)
            self.assertEqual(error.exception.status_code, 401)

    @patch("app.core.security._get_jwks_client")
    def test_project_signing_key(self, client):
        self.settings.supabase_jwt_secret = None
        private = ec.generate_private_key(ec.SECP256R1())
        token = jwt.encode(self.claims, private, algorithm="ES256")
        lookup = client.return_value.get_signing_key_from_jwt
        lookup.return_value.key = private.public_key()
        self.assertEqual(_decode_supabase_jwt(token, self.settings), self.claims)
        client.assert_called_once_with("https://project.supabase.co")
        lookup.side_effect = jwt.exceptions.PyJWKClientConnectionError("offline")
        with self.assertRaises(HTTPException) as error:
            _decode_supabase_jwt(token, self.settings)
        self.assertEqual(error.exception.status_code, 503)
