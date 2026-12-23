import sqlite3

conn = sqlite3.connect("destination_locations.db")

rows = conn.execute("""
SELECT
    d.id,
    d.map_name,
    d.state,
    c.candidate_rank,
    c.display_name,
    c.latitude,
    c.longitude,
    c.category
FROM destination_locations d
LEFT JOIN geocoding_candidates c
    ON d.id = c.location_id
WHERE d.status = 'PENDING'
ORDER BY d.id, c.candidate_rank
""").fetchall()

last_id = None

for row in rows:
    if row[0] != last_id:
        print("\n" + "=" * 65)
        print(f"ID {row[0]} | {row[1]} | {row[2]}")
        last_id = row[0]

    if row[4]:
        print(
            f"  Candidate {row[3]}: {row[4]}\n"
            f"  Coordinates: {row[5]}, {row[6]} | Type: {row[7]}"
        )
    else:
        print("  NO CANDIDATES FOUND")

    if row[0] >= 18:
        break

conn.close()
