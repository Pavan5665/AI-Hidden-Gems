import sqlite3
import pandas as pd

ids = [9, 22, 23, 42, 48, 49, 50, 58, 59, 61, 63, 64, 66, 71, 78, 84, 86]

conn = sqlite3.connect("destination_locations.db")

query = """
SELECT
    d.id,
    d.map_name,
    d.state,
    d.district,
    c.candidate_rank,
    c.display_name,
    c.latitude,
    c.longitude,
    c.category
FROM destination_locations d
LEFT JOIN geocoding_candidates c
    ON d.id = c.location_id
WHERE d.id IN ({})
ORDER BY d.id, c.candidate_rank
""".format(",".join("?" for _ in ids))

df = pd.read_sql_query(query, conn, params=ids)
df.to_csv("manual_review_candidates.csv", index=False)

print("Created: manual_review_candidates.csv")
print("Candidate rows:", len(df))
print("\nCandidates by destination:")
for _, group in df.groupby(["id", "map_name"]):
    print(f"\n{group.iloc[0]['id']}. {group.iloc[0]['map_name']}")
    for _, row in group.iterrows():
        if pd.notna(row["latitude"]):
            print(
                f"  #{int(row['candidate_rank'])} "
                f"{row['category']} | "
                f"{row['latitude']}, {row['longitude']} | "
                f"{row['display_name']}"
            )
        else:
            print("  No candidate found")

conn.close()
