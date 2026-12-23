import sqlite3
import csv

conn = sqlite3.connect("destination_locations.db")

locations = conn.execute("""
SELECT id, map_name, state, district, status,
       latitude, longitude, formatted_address
FROM destination_locations
ORDER BY id
""").fetchall()

with open("master_location_audit.csv", "w", newline="", encoding="utf-8-sig") as f:
    writer = csv.writer(f)
    writer.writerow([
        "ID", "Destination", "State", "District", "Status",
        "Latitude", "Longitude", "Formatted Address",
        "Candidate Count", "All Candidates"
    ])

    for loc in locations:
        candidates = conn.execute("""
        SELECT candidate_rank, display_name, latitude, longitude, category
        FROM geocoding_candidates
        WHERE location_id=?
        ORDER BY candidate_rank
        """, (loc[0],)).fetchall()

        details = " || ".join(
            f"#{c[0]} {c[1]} [{c[2]}, {c[3]}] ({c[4]})"
            for c in candidates
        )

        writer.writerow(list(loc) + [len(candidates), details])

from collections import Counter
counts = Counter(r[4] for r in locations)

print("MASTER AUDIT SUMMARY")
print("Total destinations:", len(locations))
for status, count in sorted(counts.items()):
    print(status, ":", count)

print("\nDestinations with no coordinates:")
for loc in locations:
    if loc[5] is None or loc[6] is None:
        print(loc[0], loc[1], "-", loc[2])

print("\nCreated: master_location_audit.csv")
print("Database unchanged.")
conn.close()
