import sqlite3
import csv

conn = sqlite3.connect("destination_locations.db")
cur = conn.cursor()

with open("location_classification_report.csv", encoding="utf-8-sig") as f:
    report = list(csv.DictReader(f))

staged = 0
skipped = 0

for item in report:
    if item["decision"] != "LIKELY_MATCH":
        continue

    location_id = int(item["id"])

    location = cur.execute("""
        SELECT status FROM destination_locations WHERE id=?
    """, (location_id,)).fetchone()

    if not location or location[0] != "PENDING":
        skipped += 1
        continue

    candidate = cur.execute("""
        SELECT osm_type, osm_id, display_name, latitude, longitude
        FROM geocoding_candidates
        WHERE location_id=?
          AND display_name=?
          AND latitude=?
          AND longitude=?
        LIMIT 1
    """, (
        location_id,
        item["candidate"],
        float(item["latitude"]),
        float(item["longitude"])
    )).fetchone()

    if not candidate:
        print("Skipped - candidate not found:", item["destination"])
        skipped += 1
        continue

    osm_type, osm_id, address, lat, lon = candidate

    cur.execute("""
        UPDATE destination_locations
        SET latitude=?,
            longitude=?,
            formatted_address=?,
            place_id=?,
            source=?,
            status='REVIEW_REQUIRED'
        WHERE id=? AND status='PENDING'
    """, (
        lat, lon, address,
        f"{osm_type}/{osm_id}",
        "OpenStreetMap candidate - automatically shortlisted, awaiting verification",
        location_id
    ))

    if cur.rowcount == 1:
        staged += 1

conn.commit()

print("\nSTAGING COMPLETE")
print("Candidates staged:", staged)
print("Skipped:", skipped)
print("\nCurrent database status:")
for row in cur.execute("""
    SELECT status, COUNT(*)
    FROM destination_locations
    GROUP BY status ORDER BY status
"""):
    print(row)

print("\nNo VERIFIED coordinates were overwritten.")
conn.close()
