from hmac import compare_digest

from pydantic import SecretStr


def serviceTokenBytes(secret: SecretStr | None) -> bytes:
    return secret.get_secret_value().encode() if secret is not None else b""


def hasDistinctServiceToken(expected: bytes, other: bytes) -> bool:
    return bool(expected.strip()) and not compare_digest(expected, other)
