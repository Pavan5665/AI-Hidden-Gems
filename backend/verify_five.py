import sqlite3

conn = sqlite3.connect("destination_locations.db")

locations = [
    ("Araku Valley", "Andhra Pradesh", "Alluri Sitharama Raju"),
    ("Lambasingi", "Andhra Pradesh", "Alluri Sitharama Raju"),
    ("Ziro", "Arunachal Pradesh", "Lower Subansiri"),
    ("Chitrakote", "Chhattisgarh", "Bastar"),
    ("Coorg", "Karnataka", "Kodagu")
]

with conn:
    for name, state, district in locations:
        result = conn.execute("""
            UPDATE destination_locations
            SET status = 'VERIFIED'
            WHERE map_name = ?
              AND state = ?
              AND district = ?
              AND status = 'REVIEW_REQUIRED'
              AND latitude IS NOT NULL
              AND longitude IS NOT NULL
        """, (name, state, district))

        if result.rowcount != 1:
            raise Exception(f"Unexpected update count for {name}")

        print("VERIFIED:", name)

conn.close()
