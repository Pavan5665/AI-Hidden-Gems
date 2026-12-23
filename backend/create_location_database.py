import pandas as pd
import sqlite3
import re
from pathlib import Path

base = Path(__file__).resolve().parent if "__file__" in globals() else Path.cwd()
csv_path = base / "HIDDEN GEM DATASET (1).csv"
db_path = base / "destination_locations.db"

df = pd.read_csv(csv_path)

pattern = r"\s+(Explorer Route|Scenic Route|Adventure Route|Discovery Zone|Nature Circuit|Explorer Circuit|Nature Route|Discovery Route|Travel Route|Tourism Route|Travel Point|Weekend Escape|Adventure|Trail|Circuit|Explorer|Discovery)$"

df["MapName"] = (
    df["Destination"]
    .astype(str)
    .str.replace(pattern, "", regex=True, case=False)
    .str.strip()
)

locations = (
    df.groupby(["MapName", "State", "District"])
    .agg(
        original_names=("Destination", lambda x: " | ".join(sorted(set(x)))),
        dataset_rows=("ID", "count")
    )
    .reset_index()
)

with sqlite3.connect(db_path) as conn:
    conn.execute("""
        CREATE TABLE IF NOT EXISTS destination_locations (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            map_name TEXT NOT NULL,
            state TEXT NOT NULL,
            district TEXT NOT NULL,
            original_names TEXT,
            dataset_rows INTEGER DEFAULT 0,
            latitude REAL,
            longitude REAL,
            formatted_address TEXT,
            place_id TEXT,
            source TEXT,
            status TEXT DEFAULT 'PENDING',
            UNIQUE(map_name, state, district)
        )
    """)

    for _, row in locations.iterrows():
        conn.execute("""
            INSERT OR IGNORE INTO destination_locations
            (map_name, state, district, original_names, dataset_rows)
            VALUES (?, ?, ?, ?, ?)
        """, (
            row["MapName"],
            row["State"],
            row["District"],
            row["original_names"],
            int(row["dataset_rows"])
        ))

    total = conn.execute(
        "SELECT COUNT(*) FROM destination_locations"
    ).fetchone()[0]

print("LOCATION DATABASE CREATED")
print("Unique locations:", total)
print("Database:", db_path)
