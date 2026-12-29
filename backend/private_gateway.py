"""Private account API for isolated HTTPS verification. No hardware startup."""
import os
import re
import sqlite3
from pathlib import Path
from uuid import UUID

from fastapi import FastAPI, Response

from ai_ledger import ledger


def create_app():
    if os.getenv("PYTHON_DOTENV_DISABLED") != "1":
        raise ValueError("Disable dotenv before loading gateway routes")
    if any(os.getenv(key) for key in ("OPENAI_API_KEY", "PAWPLATE_AI_API_KEY",
                                      "PAWPLATE_AI_SUPABASE_SECRET_KEY", "PAWPLATE_UART_PORT",
                                      "PAWPLATE_SIM_SUPABASE_SECRET_KEY", "PAWPLATE_PUSH_SUPABASE_SECRET_KEY")):
        raise ValueError("Remove provider, privileged account and UART configuration")
    if not re.fullmatch(r"https://[a-z0-9]+\.supabase\.co", os.getenv("PAWPLATE_SUPABASE_URL", "")):
        raise ValueError("Expected the hosted Supabase project origin")
    if not os.getenv("PAWPLATE_SUPABASE_PUBLISHABLE_KEY", "").startswith("sb_publishable_"):
        raise ValueError("Missing Supabase publishable key")
    feeder = os.getenv("PAWPLATE_AI_FEEDER_ID", "")
    if str(UUID(feeder)) != feeder:
        raise ValueError("Expected a canonical feeder UUID")
    state = Path(os.getenv("PAWPLATE_GATEWAY_STATE", ""))
    if not state.is_absolute() or not (state / "ai-spend.sqlite3").is_file():
        raise ValueError("Missing persistent gateway ledger")
    try:
        with ledger(state, existing=True) as db:
            if db.execute("PRAGMA quick_check").fetchall() != [("ok",)]:
                raise ValueError("Gateway ledger integrity check failed")
            db.execute("SELECT owner,feeder,revision,enabled,grants FROM permissions LIMIT 0")
            db.execute("SELECT purpose,id,at,cost,halted,owner,feeder,settled FROM spend LIMIT 0")
    except sqlite3.Error as exc:
        raise ValueError("Invalid gateway ledger") from exc

    # The shared classifier module loads dotenv on import.
    import ai_history
    import ai_settings
    import bowl_analysis
    import feeder_assistant

    app = FastAPI(openapi_url=None, redirect_slashes=False)
    app.state.results_dir = state
    app.state.require_ledger = True
    app.state.ai_mode = "shadow"
    app.state.ai_provider = app.state.analysis_capture = None
    for module in (ai_settings, ai_history, feeder_assistant, bowl_analysis):
        app.include_router(module.router)

    @app.middleware("http")
    async def require_tls(request, call_next):
        if request.scope["scheme"] != "https":
            return Response(status_code=403)
        response = await call_next(request)
        response.headers["Cache-Control"] = "no-store"
        return response

    return app
