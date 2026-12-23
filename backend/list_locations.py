import sqlite3

conn = sqlite3.connect("destination_locations.db")

rows = conn.execute("""
SELECT id, map_name, state, district, status
FROM destination_locations
ORDER BY state, map_name
""").fetchall()

for row in rows:
    print(row)

conn.close()
