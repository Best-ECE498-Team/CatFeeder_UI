"""Verify the current Supabase owner with the caller's token and publishable key."""
import asyncio
import os
import re
from contextlib import asynccontextmanager
from time import monotonic
from uuid import UUID

import httpx
from fastapi import HTTPException
from fastapi.security.utils import get_authorization_scheme_param


def bearer(request, response, feeder):
    response.headers["Cache-Control"] = "no-store"
    scheme, token = get_authorization_scheme_param(request.headers.get("authorization"))
    if scheme.lower() != "bearer" or not token:
        raise HTTPException(401, "Sign in required.")
    if feeder != os.getenv("PAWPLATE_AI_FEEDER_ID"):
        raise HTTPException(403, "Feeder unavailable.")
    return token


@asynccontextmanager
async def owner_session(token, feeder):
    url = os.getenv("PAWPLATE_SUPABASE_URL", "").rstrip("/")
    key = os.getenv("PAWPLATE_SUPABASE_PUBLISHABLE_KEY", "")
    if not url.startswith("https://") or not key.startswith("sb_publishable_"):
        raise HTTPException(503, "Account check unavailable.")
    headers = {"Authorization": "Bearer " + token, "apikey": key}
    try:
        async with asyncio.timeout(5), httpx.AsyncClient(trust_env=False, headers=headers) as client:
            user = await client.get(url + "/auth/v1/user")
            if user.status_code != 200:
                raise HTTPException(403, "Account unavailable.")
            owner = str(UUID(user.json()["id"]))
            rest = url + "/rest/v1/"
            rows = await client.get(rest + "feeders", params={
                "select": "id,owner_id", "id": "eq." + feeder, "owner_id": "eq." + owner})
            if rows.status_code != 200 or rows.json() != [{"id": feeder, "owner_id": owner}]:
                raise HTTPException(403, "Feeder unavailable.")
            yield owner, client, rest
    except (httpx.HTTPError, OSError, ValueError, KeyError, AttributeError, TypeError):
        raise HTTPException(503, "Feeder data unavailable.") from None


async def current_owner(token, feeder):
    async with owner_session(token, feeder) as (owner, _, _):
        return owner


async def still_owner(session, feeder, owner, deadline):
    if not session:
        return False
    try:
        async with asyncio.timeout(deadline - monotonic()):
            return await current_owner(session, feeder) == owner
    except (HTTPException, TimeoutError):
        return False


def routine_credentials():
    url = os.getenv("PAWPLATE_SUPABASE_URL", "").rstrip("/")
    key = os.getenv("PAWPLATE_AI_SUPABASE_SECRET_KEY", "")
    if re.fullmatch(r"https://[a-z0-9]+\.supabase\.co", url) and key.startswith("sb_secret_"):
        return url, key
    return None


async def routine_owner(feeder, owner, deadline):
    # Automatic fallback has no interactive user session. Check for ownership transfer.
    config = routine_credentials()
    if not config:
        return False
    url, key = config
    try:
        async with asyncio.timeout(deadline - monotonic()), httpx.AsyncClient(trust_env=False) as client:
            response = await client.get(url + "/rest/v1/feeders", headers={"apikey": key}, params={
                "select": "id,owner_id", "id": "eq." + feeder, "owner_id": "eq." + owner})
            return response.status_code == 200 and response.json() == [{"id": feeder, "owner_id": owner}]
    except (httpx.HTTPError, OSError, ValueError):
        return False
