"""Supabase Data API adapter. The PostgreSQL RPC does conditional batch upserts."""
import re
from .http import request_json


class Store:
    def __init__(self, url, key, http=request_json):
        if not re.fullmatch(r"https://[a-z0-9-]+\.supabase\.co/?", url):
            raise ValueError("SUPABASE_URL must be the HTTPS project URL")
        if not key or not (key.startswith("sb_secret_") or key.startswith("eyJ")):
            raise ValueError("SUPABASE_KEY must be a backend secret or legacy service-role key")
        self.base = url.rstrip("/") + "/rest/v1/"
        self.headers = {"apikey": key}
        if key.startswith("eyJ"):
            self.headers["Authorization"] = "Bearer " + key
        self.http = http

    def log_run(self, record):
        self.http(self.base + "swml_pipeline_runs?on_conflict=run_id", method="POST",
                  headers={**self.headers, "Prefer": "resolution=merge-duplicates,return=minimal"},
                  payload=record)

    def ingest(self, rows):
        result = self.http(self.base + "rpc/swml_ingest_observations", method="POST",
                           headers=self.headers, payload={"p_rows": rows})
        if (not isinstance(result, dict) or type(result.get("changed")) is not int
                or type(result.get("database_bytes")) is not int
                or not 0 <= result["changed"] <= len(rows) or result["database_bytes"] < 0):
            raise RuntimeError("unexpected ingestion response")
        return result
