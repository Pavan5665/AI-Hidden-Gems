import sqlite3
import requests
import time

conn = sqlite3.connect("destination_locations.db")
cur = conn.cursor()

alternatives = {
    25: ["Dzukou Valley, Nagaland, India",
         "Dzukou Valley, Viswema, Kohima, India"],
    26: ["Galgibaga Beach, Canacona, Goa, India",
         "Galgibaga, South Goa, India"],
    27: ["Gangtok, Sikkim, India"],
    55: ["Neermahal Palace, Melaghar, Tripura, India",
         "Rudrasagar Lake, Tripura, India"],
    68: ["Lal Qila, Delhi, India",
         "Red Fort, Chandni Chowk, Delhi, India"],
    75: ["Spiti Valley, Himachal Pradesh, India",
         "Kaza, Spiti, Himachal Pradesh, India"],
    79: ["Talpona Beach, Canacona, Goa, India",
         "Talpona, South Goa, India"],
    90: ["Zuluk, Rongli, Sikkim, India",
         "Zuluk, Pakyong, Sikkim, India"]
}

headers = {"User-Agent": "HiddenGemMCAProject/1.0"}
url = "https://nominatim.openstreetmap.org/search"

for location_id, queries in alternatives.items():
    name = cur.execute(
        "SELECT map_name FROM destination_locations WHERE id=?",
        (location_id,)
    ).fetchone()[0]

    print(f"\n{'='*55}\n{name}")

    for query in queries:
        response = requests.get(
            url,
            params={
                "q": query,
                "format": "jsonv2",
                "limit": 3,
                "addressdetails": 1,
                "countrycodes": "in"
            },
            headers=headers,
            timeout=30
        )
        response.raise_for_status()
        results = response.json()

        for result in results:
            osm_type = result.get("osm_type", "")
            osm_id = str(result.get("osm_id", ""))

            exists = cur.execute("""
                SELECT 1 FROM geocoding_candidates
                WHERE location_id=? AND osm_type=? AND osm_id=?
            """, (location_id, osm_type, osm_id)).fetchone()

            if exists:
                continue

            rank = cur.execute("""
                SELECT COALESCE(MAX(candidate_rank), 0)+1
                FROM geocoding_candidates WHERE location_id=?
            """, (location_id,)).fetchone()[0]

            cur.execute("""
                INSERT INTO geocoding_candidates
                (location_id,candidate_rank,osm_type,osm_id,
                 display_name,latitude,longitude,category,address_json)
                VALUES (?,?,?,?,?,?,?,?,?)
            """, (
                location_id, rank, osm_type, osm_id,
                result.get("display_name"),
                float(result["lat"]), float(result["lon"]),
                result.get("type"),
                str(result.get("address", {}))
            ))

            print(
                f"  Candidate {rank}: {result.get('display_name')}\n"
                f"  {result['lat']}, {result['lon']} | "
                f"{result.get('type')}"
            )

        time.sleep(1.2)

    conn.commit()

print("\nAlternate search finished. No coordinates approved.")
conn.close()
