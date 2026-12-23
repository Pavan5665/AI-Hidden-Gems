import sqlite3

conn = sqlite3.connect("destination_locations.db")

rows = conn.execute("""
SELECT id, map_name, latitude, longitude, formatted_address, status
FROM destination_locations
WHERE latitude IS NOT NULL
ORDER BY id
""").fetchall()

for row in rows:
    print(row)

print("\nTOTAL WITH COORDINATES:", len(rows))
print("PENDING:", conn.execute(
    "SELECT COUNT(*) FROM destination_locations WHERE status='PENDING'"
).fetchone()[0])
print("REVIEW REQUIRED:", conn.execute(
    "SELECT COUNT(*) FROM destination_locations WHERE status='REVIEW_REQUIRED'"
).fetchone()[0])

conn.close()
