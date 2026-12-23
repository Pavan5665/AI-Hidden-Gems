import sqlite3

conn = sqlite3.connect("destination_locations.db")

print("TABLES:")
print(conn.execute(
    "SELECT name FROM sqlite_master WHERE type='table'"
).fetchall())

print("\nCOLUMNS:")
print(conn.execute(
    "PRAGMA table_info(destination_locations)"
).fetchall())

print("\nTOTAL LOCATIONS:")
print(conn.execute(
    "SELECT COUNT(*) FROM destination_locations"
).fetchone()[0])

conn.close()
