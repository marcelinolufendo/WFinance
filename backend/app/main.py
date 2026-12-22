import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.config import settings
from app.database import engine, Base
from app.routes import webhook, messages, ws, media, suggest, catalog, orders, customers, dashboard, knowledge
from app.services.evolution import EvolutionError

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        await _run_migrations(conn)
    from app.database import AsyncSessionLocal
    from app.seeds import run_seeds
    async with AsyncSessionLocal() as session:
        await run_seeds(session)
    yield


async def _run_migrations(conn) -> None:
    from sqlalchemy import text
    migrations = [
        "ALTER TABLE contacts ADD COLUMN IF NOT EXISTS email VARCHAR(255)",
        "ALTER TABLE contacts ADD COLUMN IF NOT EXISTS address TEXT",
        "ALTER TABLE contacts ADD COLUMN IF NOT EXISTS segment VARCHAR(50) NOT NULL DEFAULT 'regular'",
        "ALTER TABLE contacts ADD COLUMN IF NOT EXISTS internal_notes TEXT",
        "ALTER TABLE conversations ADD COLUMN IF NOT EXISTS resolved_at TIMESTAMP",
        "ALTER TABLE conversations ADD COLUMN IF NOT EXISTS internal_notes VARCHAR(2000)",
        "ALTER TABLE conversations ADD COLUMN IF NOT EXISTS last_message_preview VARCHAR(120)",
        "ALTER TABLE products ADD COLUMN IF NOT EXISTS stock_min INTEGER",
        "DO $$ BEGIN CREATE TYPE returnstatus AS ENUM ('none', 'requested', 'approved', 'refunded', 'rejected'); "
        "EXCEPTION WHEN duplicate_object THEN null; END $$",
        "ALTER TABLE orders ADD COLUMN IF NOT EXISTS return_status returnstatus NOT NULL DEFAULT 'none'",
        # versões anteriores criaram a coluna como VARCHAR
        "DO $$ BEGIN IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() "
        "AND table_name = 'orders' AND column_name = 'return_status' AND udt_name = 'varchar') THEN "
        "ALTER TABLE orders ALTER COLUMN return_status DROP DEFAULT; "
        "ALTER TABLE orders ALTER COLUMN return_status TYPE returnstatus USING return_status::returnstatus; "
        "ALTER TABLE orders ALTER COLUMN return_status SET DEFAULT 'none'; END IF; END $$",
        "ALTER TABLE orders ADD COLUMN IF NOT EXISTS return_notes TEXT",
        "ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS template_name VARCHAR(100)",
        "ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS template_language VARCHAR(20) DEFAULT 'pt_BR'",
        "ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS sent_count INTEGER DEFAULT 0",
        "ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS target_segment VARCHAR(50)",
        "ALTER TABLE products ADD COLUMN IF NOT EXISTS deposit_percent INTEGER",
        "ALTER TABLE deliveries ADD COLUMN IF NOT EXISTS contact_name VARCHAR(200)",
        "ALTER TABLE deliveries ADD COLUMN IF NOT EXISTS contact_phone VARCHAR(50)",
        # PostgreSQL enum: adicionar novos valores com tratamento de duplicados
        "DO $$ BEGIN ALTER TYPE orderstatus ADD VALUE IF NOT EXISTS 'awaiting_deposit'; EXCEPTION WHEN duplicate_object THEN null; END $$",
        "DO $$ BEGIN ALTER TYPE orderstatus ADD VALUE IF NOT EXISTS 'completed'; EXCEPTION WHEN duplicate_object THEN null; END $$",
    ]
    for sql in migrations:
        await conn.execute(text(sql))


app = FastAPI(title="WFinance WhatsApp API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ---------------------------------------------------------------------------
# Auth middleware — protege todas as rotas HTTP excepto as públicas abaixo
# (os WebSockets fazem a sua própria verificação em routes/ws.py)
# ---------------------------------------------------------------------------

_PUBLIC_PATHS = {"/webhook", "/webhook/evolution", "/health", "/auth/login", "/auth/change-password"}


@app.middleware("http")
async def auth_middleware(request: Request, call_next):
    path = request.url.path
    if path.rstrip("/") in _PUBLIC_PATHS:
        return await call_next(request)

    token = None
    auth_header = request.headers.get("Authorization", "")
    if auth_header.startswith("Bearer "):
        token = auth_header[7:]

    if not token:
        return JSONResponse({"detail": "Não autenticado"}, status_code=401)

    from app.services.auth import decode_token
    username = decode_token(token)
    if not username:
        return JSONResponse({"detail": "Token inválido ou expirado"}, status_code=401)

    return await call_next(request)


# ---------------------------------------------------------------------------
# Routers
# ---------------------------------------------------------------------------

from app.routes import auth, quick_replies, export, tags, reports  # noqa: E402

app.include_router(webhook.router)
app.include_router(auth.router)
app.include_router(messages.router)
app.include_router(ws.router)
app.include_router(media.router)
app.include_router(suggest.router)
app.include_router(catalog.router)
app.include_router(orders.router)
app.include_router(customers.router)
app.include_router(dashboard.router)
app.include_router(knowledge.router)
app.include_router(quick_replies.router)
app.include_router(export.router)
app.include_router(tags.router)
app.include_router(reports.router)


@app.exception_handler(EvolutionError)
async def evolution_error(request: Request, exc: EvolutionError):
    logger.error("%s", exc)
    return JSONResponse({"detail": "Não foi possível falar com o WhatsApp. Confirme que o telemóvel está ligado."}, status_code=502)


@app.get("/whatsapp/info")
async def whatsapp_info():
    return {"provider": settings.whatsapp_provider}


@app.get("/health")
async def health():
    return {"status": "ok"}
