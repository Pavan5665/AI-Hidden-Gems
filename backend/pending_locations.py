import sqlite3

conn = sqlite3.connect("destination_locations.db")

rows = conn.execute("""
SELECT id, map_name, state, district
FROM destination_locations
WHERE status = 'PENDING'
ORDER BY state, map_name
""").fetchall()

for row in rows:
    print(row)

print("\nTOTAL PENDING:", len(rows))
conn.close()
