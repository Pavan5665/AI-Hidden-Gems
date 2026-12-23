import sqlite3

conn = sqlite3.connect("destination_locations.db")
cur = conn.cursor()

updates = [
    (34.8249525, 77.4848745, "Nubra, Ladakh, 194401, India",
     "Nominatim regional reference - Nubra administrative area", 58),

    (24.3167458, 92.0665022, "Unakoti, Panisagar, North Tripura, Tripura, India",
     "Nominatim candidate - Unakoti park, awaiting verification", 84),

    (27.3710108, 84.2935616, "Valmiki WLS/Tiger Reserve, Ramnagar, West Champaran, Bihar, India",
     "Nominatim candidate - Valmiki Tiger Reserve, awaiting verification", 86)
]

for lat, lon, address, source, location_id in updates:
    cur.execute("""
        UPDATE destination_locations
        SET latitude=?, longitude=?, formatted_address=?,
            source=?, status='REVIEW_REQUIRED'
        WHERE id=? AND status='PENDING'
    """, (lat, lon, address, source, location_id))

    print("Updated ID", location_id, "rows:", cur.rowcount)

conn.commit()

print("\nDatabase status:")
for row in cur.execute("""
    SELECT status, COUNT(*) FROM destination_locations
    GROUP BY status ORDER BY status
"""):
    print(row)

conn.close()
print("\nDatabase updated. No VERIFIED records changed.")
