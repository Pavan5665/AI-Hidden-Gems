import sqlite3

conn = sqlite3.connect("destination_locations.db")

rows = conn.execute("""
SELECT d.id, d.map_name, d.state, d.district,
       c.candidate_rank, c.display_name,
       c.latitude, c.longitude, c.category
FROM destination_locations d
LEFT JOIN geocoding_candidates c ON d.id = c.location_id
WHERE d.status = 'PENDING'
ORDER BY d.id, c.candidate_rank
""").fetchall()

uncertain = {
    9,22,23,25,26,27,42,48,49,50,55,58,59,
    61,63,64,66,68,71,75,78,79,84,86,90
}

last_id = None
for r in rows:
    if r[0] not in uncertain:
        continue
    if r[0] != last_id:
        print("\n" + "="*65)
        print(f"ID {r[0]} | {r[1]} | {r[2]} | {r[3]}")
        last_id = r[0]
    if r[4] is None:
        print("NO CANDIDATES")
    else:
        print(f"Candidate {r[4]}: {r[5]}")
        print(f"Coordinates: {r[6]}, {r[7]} | Type: {r[8]}")

conn.close()
