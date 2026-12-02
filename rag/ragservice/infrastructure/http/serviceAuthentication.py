from hmac import compare_digest

from fastapi import HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials
from pydantic import SecretStr

from ragservice.infrastructure.config.serviceTokens import hasDistinctServiceToken, serviceTokenBytes
from ragservice.infrastructure.http.apiErrors import apiError


def requireServiceToken(
    request: Request, credentials: HTTPAuthorizationCredentials | None,
    expected: SecretStr | None, other: SecretStr | None, unavailable: HTTPException, forbiddenMessage: str,
) -> None:
    expectedToken = serviceTokenBytes(expected)
    otherToken = serviceTokenBytes(other)
    if not hasDistinctServiceToken(expectedToken, otherToken):
        raise unavailable

    if credentials is not None and len(request.headers.getlist("authorization")) == 1:
        supplied = credentials.credentials.encode()
        if compare_digest(supplied, expectedToken):
            return
        if otherToken.strip() and compare_digest(supplied, otherToken):
            raise apiError(403, "forbidden", forbiddenMessage)
    raise apiError(401, "unauthorized", "Informe um token Bearer válido.", {"WWW-Authenticate": "Bearer"})
