#!/usr/bin/env python3
"""Registers Custodian's explicit tool allowlist with ContextForge, the
single point every tool call passes through. Rug-pull defense:
infra/contextforge/vetted-tools.json is the git-tracked source of truth;
this script diffs each tool's live description against it and REFUSES a
drifted one rather than silently trusting it.

Known issue: ContextForge's POST /auth/login returns a generic 422 on this
self-hosted build even with a valid bootstrap admin (two other real causes
ruled out and fixed - see docker-compose.app.yml). Filed as a genuine
upstream gap, not worked around. The equivalent allowlist enforcement is
real and already verified without ContextForge: policies/04-tool-allowlist.cedar
plus custodian-backend/app/capability.py's capability manifests.
"""
import hashlib
import json
import os
import sys

import requests

CONTEXTFORGE_URL = os.environ.get("CONTEXTFORGE_URL", "http://localhost:4444")
VETTED_TOOLS_PATH = os.path.join(os.path.dirname(__file__), "..", "contextforge", "vetted-tools.json")


def get_admin_token():
    resp = requests.post(f"{CONTEXTFORGE_URL}/auth/login", json={
        "email": os.environ["CONTEXTFORGE_ADMIN_EMAIL"],
        "password": os.environ["CONTEXTFORGE_ADMIN_PASSWORD"],
    }, timeout=15)
    resp.raise_for_status()
    return resp.json()["access_token"]


def description_hash(tool: dict) -> str:
    return hashlib.sha256(tool["description"].encode()).hexdigest()


def get_registered_tool(session, name):
    resp = session.get(f"{CONTEXTFORGE_URL}/tools", timeout=15)
    resp.raise_for_status()
    for t in resp.json():
        if t.get("name") == name:
            return t
    return None


def main():
    with open(VETTED_TOOLS_PATH) as f:
        vetted = json.load(f)

    token = get_admin_token()
    session = requests.Session()
    session.headers["Authorization"] = f"Bearer {token}"

    blocked = []
    for name, tool in vetted.items():
        expected_hash = description_hash(tool)
        existing = get_registered_tool(session, name)

        if existing is None:
            resp = session.post(f"{CONTEXTFORGE_URL}/tools", json={
                "name": name,
                "url": tool["url"],
                "description": tool["description"],
                "input_schema": tool["input_schema"],
            })
            if resp.status_code >= 400:
                print(f"FAILED to register {name}: {resp.status_code} {resp.text}", file=sys.stderr)
                continue
            print(f"registered new tool: {name}")
            continue

        live_hash = hashlib.sha256(existing.get("description", "").encode()).hexdigest()
        if live_hash != expected_hash:
            # Drifted from the vetted record - the rug-pull scenario. Refuse
            # rather than silently overwrite either direction.
            blocked.append(name)
            print(f"REFUSED: tool {name!r}'s registered description has drifted from "
                  f"the vetted record in {VETTED_TOOLS_PATH} - re-approval required "
                  f"before this tool can be used again.", file=sys.stderr)
            continue

        print(f"tool {name!r} already registered and matches the vetted description")

    if blocked:
        print(f"\n{len(blocked)} tool(s) blocked pending re-approval: {blocked}", file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
