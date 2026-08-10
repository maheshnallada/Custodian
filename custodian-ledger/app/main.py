import os
from decimal import Decimal

import requests
from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from .db import engine, get_db
from .ledger import EntryRequest, LedgerError, dry_run, post_transaction
from .models import Account, AccountType, Base, Direction

LEDGER_API_KEY = os.environ["LEDGER_API_KEY"]
AUDIT_LOG_URL = os.environ.get("AUDIT_LOG_URL", "http://audit-log:8000")

app = FastAPI(title="custodian-ledger", version="1.0.0")


def _audit(event_type: str, payload: dict):
    try:
        requests.post(f"{AUDIT_LOG_URL}/append", json={
            "event_type": event_type, "source_service": "custodian-ledger", "payload": payload,
        }, timeout=5)
    except requests.RequestException:
        pass


@app.on_event("startup")
def on_startup():
    Base.metadata.create_all(bind=engine)
    from .db import SessionLocal
    db = SessionLocal()
    try:
        _seed_accounts(db)
    finally:
        db.close()


def _seed_accounts(db: Session):
    seed = [
        ("operating-cash", AccountType.asset, Decimal("500000.00"), False),
        ("accounts-payable", AccountType.liability, Decimal("0.00"), True),
        ("vendor-expense", AccountType.expense, Decimal("0.00"), True),
    ]
    for name, atype, opening_balance, allow_negative in seed:
        existing = db.execute(select(Account).where(Account.name == name)).scalar_one_or_none()
        if existing is None:
            db.add(Account(name=name, type=atype, balance=opening_balance, allow_negative=allow_negative))
    db.commit()


def require_api_key(authorization: str = Header(None)):
    if authorization != f"Bearer {LEDGER_API_KEY}":
        raise HTTPException(status_code=401, detail="invalid or missing ledger API key")


class EntryIn(BaseModel):
    account_name: str
    direction: Direction
    amount: Decimal


class PaymentRequest(BaseModel):
    idempotency_key: str
    description: str
    requested_by: str
    entries: list[EntryIn]


def _to_entry_requests(entries: list[EntryIn]) -> list[EntryRequest]:
    return [EntryRequest(account_name=e.account_name, direction=e.direction, amount=e.amount) for e in entries]


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/accounts/{name}/balance", dependencies=[Depends(require_api_key)])
def get_balance(name: str, db: Session = Depends(get_db)):
    account = db.execute(select(Account).where(Account.name == name)).scalar_one_or_none()
    if account is None:
        raise HTTPException(status_code=404, detail=f"no account named {name!r}")
    return {"account": name, "type": account.type.value, "balance": float(account.balance)}


@app.post("/transactions/dry-run", dependencies=[Depends(require_api_key)])
def dry_run_transaction(req: PaymentRequest, db: Session = Depends(get_db)):
    result = dry_run(db, _to_entry_requests(req.entries))
    return result


@app.post("/transactions", dependencies=[Depends(require_api_key)])
def create_transaction(req: PaymentRequest, db: Session = Depends(get_db)):
    try:
        txn = post_transaction(db, req.idempotency_key, req.description, req.requested_by,
                                _to_entry_requests(req.entries))
    except LedgerError as e:
        status = 409 if e.code == "duplicate_transaction" else 422
        raise HTTPException(status_code=status, detail={"code": e.code, "message": e.message})

    entries_out = [
        {"account": e.account.name, "direction": e.direction.value, "amount": float(e.amount)}
        for e in txn.entries
    ]
    _audit("ledger_execution", {
        "transaction_id": txn.id,
        "idempotency_key": txn.idempotency_key,
        "description": txn.description,
        "requested_by": txn.requested_by,
        "entries": entries_out,
    })

    return {
        "transaction_id": txn.id,
        "idempotency_key": txn.idempotency_key,
        "created_at": txn.created_at.isoformat(),
        "entries": entries_out,
    }
