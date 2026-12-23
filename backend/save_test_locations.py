import sqlite3

conn = sqlite3.connect("destination_locations.db")

locations = [
    (
        "Araku Valley", "Andhra Pradesh", "Alluri Sitharama Raju",
        18.3234420, 82.8805825,
        "Araku Valley, Alluri Sitharama Raju District, Andhra Pradesh, India",
        "picnic_site"
    ),
    (
        "Lambasingi", "Andhra Pradesh", "Alluri Sitharama Raju",
        17.8181813, 82.4927166,
        "Lambasingi, Chintapalle Mandal, Andhra Pradesh, India",
        "village"
    ),
    (
        "Ziro", "Arunachal Pradesh", "Lower Subansiri",
        27.5386680, 93.8153550,
        "Ziro, Lower Subansiri, Arunachal Pradesh, India",
        "city"
    ),
    (
        "Chitrakote", "Chhattisgarh", "Bastar",
        19.2064044, 81.7002831,
        "Chitrakot Waterfalls, Madkadobra, Bastar, Chhattisgarh, India",
        "waterfall"
    ),
    (
        "Coorg", "Karnataka", "Kodagu",
        12.4214900, 75.7387543,
        "Madikeri, Kodagu, Karnataka, India",
        "town_reference"
    )
]

try:
    with conn:
        for name, state, district, lat, lon, address, feature in locations:
            cursor = conn.execute("""
                UPDATE destination_locations
                SET latitude = ?,
                    longitude = ?,
                    formatted_address = ?,
                    source = ?,
                    status = 'REVIEW_REQUIRED'
                WHERE map_name = ?
                  AND state = ?
                  AND district = ?
                  AND status = 'PENDING'
                  AND latitude IS NULL
                  AND longitude IS NULL
            """, (
                lat, lon, address,
                f"OpenStreetMap Nominatim candidate ({feature})",
                name, state, district
            ))

            if cursor.rowcount != 1:
                raise Exception(
                    f"Update stopped for {name}: expected one pending record, "
                    f"updated {cursor.rowcount}"
                )

            print("SAVED:", name)

    print("\n5 candidate locations saved successfully.")

except Exception as e:
    print("\nERROR:", e)
    raise

finally:
    conn.close()
