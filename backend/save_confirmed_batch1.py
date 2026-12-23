import sqlite3

conn = sqlite3.connect("destination_locations.db")

conn.execute("""
UPDATE destination_locations
SET latitude = (
    SELECT latitude FROM geocoding_candidates
    WHERE location_id = destination_locations.id AND candidate_rank = 1
),
longitude = (
    SELECT longitude FROM geocoding_candidates
    WHERE location_id = destination_locations.id AND candidate_rank = 1
),
formatted_address = (
    SELECT display_name FROM geocoding_candidates
    WHERE location_id = destination_locations.id AND candidate_rank = 1
),
source = 'OpenStreetMap - manually map-confirmed',
status = 'VERIFIED'
WHERE id IN (1, 2, 3) AND status = 'PENDING'
""")

conn.commit()

print("Confirmed locations saved:")
for row in conn.execute("""
    SELECT map_name, latitude, longitude, status
    FROM destination_locations WHERE id IN (1, 2, 3)
"""):
    print(row)

conn.close()
