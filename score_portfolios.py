#!/usr/bin/env python3
"""
Score Target_Region_Portfolios emails on three dimensions and combine them.

Dimensions (each normalized to 0-1, then combined with equal 1/3 weights):

  1. Risk Exposure  -> fraction of the company's properties whose
                       OPIIS_RISK_CATEGORY == "Low" (blanks excluded).
                       1.0 = 100% Low-Risk.

  2. Property Size  -> spectrum score on OPIIS_SIZE_CATEGORY:
                          Very Low   = 10
                          Low        =  8
                          Low-Medium =  6
                          High-Medium=  4
                          Large      =  2
                       Per-company = mean(points) over non-blank properties,
                       divided by 10 to land in 0-1. Smaller = better.

  3. Looking to Sell -> web search per company (via a search API). 1 if there
                        is online evidence the company is looking to sell /
                        divest / explore a sale, else 0. A supporting link is
                        recorded.

Output: a copy of the Target CSV with these appended columns:
    Risk_Score, Size_Score, Sell_Score, Sell_Evidence_Link, Combined_Score

USAGE
-----
  # Risk + Size only (no API key needed); Sell columns left as pending:
  python3 score_portfolios.py

  # Full run including the Sell scraper (Brave Search API -- recommended):
  export BRAVE_API_KEY=your_key_here
  python3 score_portfolios.py

  # Or SerpAPI:
  export SERPAPI_KEY=your_key_here
  python3 score_portfolios.py

Re-runs reuse a cache file (sell_cache.json) so the scraper never repeats a
company it already resolved -- safe to stop and resume.
"""

import csv
import json
import os
import re
import ssl
import sys
import time
import urllib.parse
import urllib.request
from collections import defaultdict, Counter

# macOS python.org builds ship without OS CA trust; use certifi's bundle so
# HTTPS to the search API verifies correctly instead of raising
# CERTIFICATE_VERIFY_FAILED.
try:
    import certifi
    _SSL_CTX = ssl.create_default_context(cafile=certifi.where())
except Exception:
    _SSL_CTX = ssl.create_default_context()

# ---------------------------------------------------------------------------
# Config
# ---------------------------------------------------------------------------
MAIN_CSV   = "MULTIFAMILY_PROPERTIES_ASSISTED_-6116785671502235079.csv"
TARGET_CSV = "MULTIFAMILY_PROPERTIES_ASSISTED_-6116785671502235079 - Target_Region_Portfolios.csv"
OUT_CSV    = "Target_Region_Portfolios_SCORED.csv"
CACHE_FILE = "sell_cache.json"

EMAIL_COL = "MGMT_CONTACT_EMAIL_TEXT"
RISK_COL  = "OPIIS_RISK_CATEGORY"
SIZE_COL  = "OPIIS_SIZE_CATEGORY"
ORG_COL   = "MGMT_AGENT_ORG_NAME"
STATE_COL = "MGMT_CONTACT_STATE_CODE"

SIZE_POINTS = {
    "Very Low":    10,
    "Low":          8,
    "Low-Medium":   6,
    "High-Medium":  4,
    "Large":        2,
}
SIZE_MAX = 10.0  # for normalizing to 0-1

# Equal weights, 1/3 each
W_RISK = 1 / 3
W_SIZE = 1 / 3
W_SELL = 1 / 3

# Keywords that, when found near a company in search results, signal a sale.
SELL_KEYWORDS = [
    "for sale", "selling", "to sell", "sells", "sold", "divest", "divestiture",
    "exploring strategic alternatives", "strategic alternatives", "acquisition",
    "acquired by", "acquires", "merger", "portfolio sale", "listed for sale",
    "seeking buyer", "put up for sale", "disposition", "exit", "wind down",
]
SELL_QUERY_TERMS = (
    'selling OR "for sale" OR divest OR acquisition OR '
    '"strategic alternatives" OR "portfolio sale"'
)


# ---------------------------------------------------------------------------
# Step 1+2: aggregate per-email risk/size + company metadata from the main CSV
# ---------------------------------------------------------------------------
def build_aggregates(target_emails):
    risk = defaultdict(lambda: [0, 0])   # email -> [low_count, nonblank_total]
    size = defaultdict(lambda: [0.0, 0]) # email -> [points_sum, nonblank_total]
    org  = defaultdict(Counter)
    state = defaultdict(Counter)

    tset = set(target_emails)
    with open(MAIN_CSV, encoding="utf-8-sig") as fh:
        for row in csv.DictReader(fh):
            e = (row.get(EMAIL_COL) or "").strip().lower()
            if e not in tset:
                continue

            rc = (row.get(RISK_COL) or "").strip()
            if rc:
                risk[e][1] += 1
                if rc == "Low":
                    risk[e][0] += 1

            sc = (row.get(SIZE_COL) or "").strip()
            if sc in SIZE_POINTS:
                size[e][0] += SIZE_POINTS[sc]
                size[e][1] += 1

            # Only real management-company names are usable as search queries.
            # The CLIENT_GROUP_NAME fallback holds HUD program descriptors
            # ("Indv. families - not eld/ handicap", "Elderly", ...), not
            # companies -- searching those wastes quota and yields noise, so an
            # email with no MGMT_AGENT_ORG_NAME is left unscored on Sell (0).
            o = (row.get(ORG_COL) or "").strip()
            if o:
                org[e][o] += 1
            st = (row.get(STATE_COL) or "").strip()
            if st:
                state[e][st] += 1

    return risk, size, org, state


def risk_score(email, risk):
    low, total = risk[email]
    if total == 0:
        return None
    return low / total


def size_score(email, size):
    pts, total = size[email]
    if total == 0:
        return None
    return (pts / total) / SIZE_MAX


# ---------------------------------------------------------------------------
# Step 3: the "looking to sell" web scraper
# ---------------------------------------------------------------------------
def search_brave(query, key):
    url = "https://api.search.brave.com/res/v1/web/search?" + urllib.parse.urlencode(
        {"q": query, "count": 10}
    )
    req = urllib.request.Request(url, headers={
        "Accept": "application/json",
        "X-Subscription-Token": key,
    })
    with urllib.request.urlopen(req, timeout=30, context=_SSL_CTX) as r:
        data = json.load(r)
    out = []
    for item in data.get("web", {}).get("results", []):
        out.append({
            "title": item.get("title", ""),
            "snippet": item.get("description", ""),
            "link": item.get("url", ""),
        })
    return out


def search_serpapi(query, key):
    url = "https://serpapi.com/search.json?" + urllib.parse.urlencode(
        {"engine": "google", "q": query, "num": 10, "api_key": key}
    )
    with urllib.request.urlopen(url, timeout=30, context=_SSL_CTX) as r:
        data = json.load(r)
    out = []
    for item in data.get("organic_results", []):
        out.append({
            "title": item.get("title", ""),
            "snippet": item.get("snippet", ""),
            "link": item.get("link", ""),
        })
    return out


def search_google_cse(query, key, cx):
    url = "https://www.googleapis.com/customsearch/v1?" + urllib.parse.urlencode(
        {"key": key, "cx": cx, "q": query, "num": 10}
    )
    with urllib.request.urlopen(url, timeout=30, context=_SSL_CTX) as r:
        data = json.load(r)
    out = []
    for item in data.get("items", []):
        out.append({
            "title": item.get("title", ""),
            "snippet": item.get("snippet", ""),
            "link": item.get("link", ""),
        })
    return out


def get_searcher():
    """Return (search_fn, label, delay) or (None, reason, 0) if no key configured.

    `delay` is the per-request pause needed to respect the backend's rate limit
    (Brave's free plan allows ~1 request/second).
    """
    brave = os.environ.get("BRAVE_API_KEY")
    if brave:
        return (lambda q: search_brave(q, brave)), "brave", 1.1
    serp = os.environ.get("SERPAPI_KEY")
    if serp:
        return (lambda q: search_serpapi(q, serp)), "serpapi", 0.5
    gkey = os.environ.get("GOOGLE_CSE_KEY")
    gcx = os.environ.get("GOOGLE_CSE_CX")
    if gkey and gcx:
        return (lambda q: search_google_cse(q, gkey, gcx)), "google_cse", 0.5
    return None, "no API key (set BRAVE_API_KEY, or SERPAPI_KEY)", 0


def evaluate_sell(org_name, state_name, search_fn):
    """Return (score 0/1, link). Looks for sale signals tied to the company."""
    query = f'"{org_name}" {state_name} ({SELL_QUERY_TERMS})'.strip()
    try:
        results = search_fn(query)
    except Exception as ex:
        print(f"    ! search failed for {org_name!r}: {ex}", file=sys.stderr)
        return 0, ""

    org_tokens = [t for t in re.findall(r"[a-z]+", org_name.lower()) if len(t) > 3]
    for res in results:
        hay = (res["title"] + " " + res["snippet"]).lower()
        has_kw = any(kw in hay for kw in SELL_KEYWORDS)
        # require at least one distinctive company token in the result text
        has_org = any(tok in hay for tok in org_tokens) if org_tokens else True
        if has_kw and has_org:
            return 1, res["link"]
    return 0, ""


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------
def main():
    # read target rows
    with open(TARGET_CSV, encoding="utf-8-sig") as fh:
        reader = csv.DictReader(fh)
        base_fields = reader.fieldnames
        rows = list(reader)
    target_emails = [(r["Email"] or "").strip().lower() for r in rows]

    print(f"Loaded {len(rows)} target rows. Aggregating from main CSV...")
    risk, size, org, state = build_aggregates(target_emails)

    search_fn, label, delay = get_searcher()
    if search_fn:
        print(f"Sell scraper: ENABLED ({label})")
    else:
        print(f"Sell scraper: DISABLED -> {label}")
        print("  Risk + Size will be computed; Sell columns left as 'PENDING'.")

    # sell cache keyed by company name
    cache = {}
    if os.path.exists(CACHE_FILE):
        with open(CACHE_FILE) as fh:
            cache = json.load(fh)

    out_fields = base_fields + [
        "Risk_Score", "Size_Score", "Sell_Score",
        "Sell_Evidence_Link", "Combined_Score",
    ]

    n = len(rows)
    for i, (row, email) in enumerate(zip(rows, target_emails), 1):
        rs = risk_score(email, risk)
        ss = size_score(email, size)

        org_name = org[email].most_common(1)[0][0] if org[email] else ""
        st_name = state[email].most_common(1)[0][0] if state[email] else ""

        if search_fn:
            if org_name and org_name in cache:
                sell_score, link = cache[org_name]
            elif org_name:
                sell_score, link = evaluate_sell(org_name, st_name, search_fn)
                cache[org_name] = [sell_score, link]
                if i % 25 == 0:
                    with open(CACHE_FILE, "w") as fh:
                        json.dump(cache, fh)
                time.sleep(delay)  # respect the backend's rate limit
            else:
                sell_score, link = 0, ""
            sell_for_combine = sell_score
            sell_cell = sell_score
        else:
            sell_cell = "PENDING"
            link = ""
            sell_for_combine = None  # excluded from combine until scraped

        # combined score over available components, renormalized weights
        parts = []
        if rs is not None: parts.append((W_RISK, rs))
        if ss is not None: parts.append((W_SIZE, ss))
        if sell_for_combine is not None: parts.append((W_SELL, sell_for_combine))
        if parts:
            wsum = sum(w for w, _ in parts)
            combined = sum(w * v for w, v in parts) / wsum
            combined_cell = round(combined, 4)
        else:
            combined_cell = ""

        row["Risk_Score"] = "" if rs is None else round(rs, 4)
        row["Size_Score"] = "" if ss is None else round(ss, 4)
        row["Sell_Score"] = sell_cell
        row["Sell_Evidence_Link"] = link
        row["Combined_Score"] = combined_cell

        if search_fn and i % 50 == 0:
            print(f"  {i}/{n} scored...")

    if search_fn:
        with open(CACHE_FILE, "w") as fh:
            json.dump(cache, fh)

    with open(OUT_CSV, "w", newline="", encoding="utf-8") as fh:
        w = csv.DictWriter(fh, fieldnames=out_fields)
        w.writeheader()
        w.writerows(rows)

    print(f"\nWrote {OUT_CSV} ({len(rows)} rows).")
    # quick summary
    rsv = [r["Risk_Score"] for r in rows if r["Risk_Score"] != ""]
    ssv = [r["Size_Score"] for r in rows if r["Size_Score"] != ""]
    print(f"  Risk_Score populated: {len(rsv)}/{n}")
    print(f"  Size_Score populated: {len(ssv)}/{n}")
    if search_fn:
        sells = sum(1 for r in rows if r["Sell_Score"] == 1)
        print(f"  Companies flagged 'looking to sell': {sells}")


if __name__ == "__main__":
    main()
