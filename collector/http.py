"""Small bounded JSON HTTP client; never print URLs, headers or response bodies."""
import json
import http.client
import time
from urllib import request, error

MAX_BYTES = 16 * 1024 * 1024


class RequestFailure(RuntimeError):
    pass


class NoRedirect(request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def request_json(url, *, method="GET", headers=None, payload=None,
                 attempts=3, timeout=20, sleep=time.sleep, opener=None):
    opener = opener or request.build_opener(NoRedirect())
    body = None if payload is None else json.dumps(payload, allow_nan=False, separators=(",", ":")).encode()
    req = request.Request(url, data=body, method=method, headers={
        "Accept": "application/json", "User-Agent": "SpaceWeatherML/0.1",
        **({"Content-Type": "application/json"} if body is not None else {}),
        **(headers or {}),
    })
    for attempt in range(attempts):
        try:
            with opener.open(req, timeout=timeout) as response:
                raw = response.read(MAX_BYTES + 1)
            if len(raw) > MAX_BYTES:
                raise RequestFailure("response exceeds size limit")
            return json.loads(raw) if raw else None
        except error.HTTPError as exc:
            code = exc.code
            exc.close()
            message = f"HTTP {code}"
            if code not in (408, 429) and not 500 <= code <= 599:
                raise RequestFailure(message) from None
        except (OSError, http.client.HTTPException, ValueError) as exc:
            message = type(exc).__name__
        if attempt + 1 < attempts:
            sleep(2 ** attempt)
    raise RequestFailure(f"{message} after {attempts} attempts") from None
