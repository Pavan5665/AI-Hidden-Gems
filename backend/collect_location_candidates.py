import sqlite3
import requests
import time
import json
from datetime import datetime

DB = "destination_locations.db"
URL = "https://nominatim.openstreetmap.org/search"

conn = sqlite3.connect(DB)

conn.execute("""
CREATE TABLE IF NOT EXISTS geocoding_queries (
    location_id INTEGER PRIMARY KEY,
    query_text TEXT,
    result_status TEXT,
    candidate_count INTEGER,
    fetched_at TEXT
)
""")

conn.execute("""
CREATE TABLE IF NOT EXISTS geocoding_candidates (
    location_id INTEGER,
    candidate_rank INTEGER,
    osm_type TEXT,
    osm_id TEXT,
    display_name TEXT,
    latitude REAL,
    longitude REAL,
    category TEXT,
    address_json TEXT,
    PRIMARY KEY (location_id, candidate_rank)
)
""")
conn.commit()

locations = conn.execute("""
SELECT id, map_name, state, district
FROM destination_locations
WHERE status = 'PENDING'
ORDER BY id
""").fetchall()

session = requests.Session()
session.headers.update({
    "User-Agent": "HiddenGemMCAProject/1.0"
})

completed = 0

try:
    for location_id, name, state, district in locations:

        existing = conn.execute("""
            SELECT result_status
            FROM geocoding_queries
            WHERE location_id = ?
        """, (location_id,)).fetchone()

        if existing and existing[0] in ("COMPLETE", "NO_RESULTS"):
            continue

        query = f"{name}, {district}, {state}, India"

        if completed > 0:
            time.sleep(1.2)

        print(f"\nSearching: {query}", flush=True)

        try:
            response = session.get(
                URL,
                params={
                    "q": query,
                    "format": "jsonv2",
                    "limit": 5,
                    "addressdetails": 1,
                    "countrycodes": "in"
                },
                timeout=30
            )

            if response.status_code in (429, 503):
                print("Server requested reduced traffic. Stopping safely.")
                break

            response.raise_for_status()
            results = response.json()

            with conn:
                conn.execute("""
                    DELETE FROM geocoding_candidates
                    WHERE location_id = ?
                """, (location_id,))

                for rank, item in enumerate(results, start=1):
                    conn.execute("""
                        INSERT INTO geocoding_candidates
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """, (
                        location_id,
                        rank,
                        item.get("osm_type"),
                        str(item.get("osm_id")),
                        item.get("display_name"),
                        float(item["lat"]),
                        float(item["lon"]),
                        item.get("type"),
                        json.dumps(item.get("address", {}))
                    ))

                status = "COMPLETE" if results else "NO_RESULTS"

                conn.execute("""
                    INSERT OR REPLACE INTO geocoding_queries
                    VALUES (?, ?, ?, ?, ?)
                """, (
                    location_id,
                    query,
                    status,
                    len(results),
                    datetime.now().isoformat()
                ))

            print(f"Candidates found: {len(results)}", flush=True)
            completed += 1

        except requests.RequestException as error:
            print("Request error:", error)
            break

finally:
    conn.close()
    print("\nGeocoding session finished.")
    print("Saved results are preserved.")
