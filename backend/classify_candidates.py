import sqlite3
import csv

conn = sqlite3.connect("destination_locations.db")

strong_types = {
    "city", "town", "village", "island", "forest",
    "lake", "waterfall", "beach", "peak", "mountain",
    "hamlet", "national_park", "nature_reserve"
}

rows = conn.execute("""
SELECT d.id, d.map_name, d.state, d.district,
       c.candidate_rank, c.display_name, c.latitude,
       c.longitude, c.category
FROM destination_locations d
LEFT JOIN geocoding_candidates c ON d.id = c.location_id
WHERE d.status = 'PENDING'
ORDER BY d.id, c.candidate_rank
""").fetchall()

groups = {}
for r in rows:
    groups.setdefault(r[0], []).append(r)

report = []

for location_id, candidates in groups.items():
    first = candidates[0]
    name, state, district = first[1], first[2], first[3]
    valid = [c for c in candidates if c[5]]

    if not valid:
        decision = "NO_RESULT"
        selected = None
    else:
        selected = None
        decision = "MANUAL_REVIEW"

        for c in valid:
            display = (c[5] or "").lower()
            category = (c[8] or "").lower()
            target = name.lower()

            name_match = target in display
            location_match = (
                state.lower() in display or
                district.lower() in display
            )

            if name_match and location_match and category in strong_types:
                decision = "LIKELY_MATCH"
                selected = c
                break

        if selected is None:
            selected = valid[0]

    report.append({
        "id": location_id,
        "destination": name,
        "state": state,
        "district": district,
        "decision": decision,
        "candidate": selected[5] if selected else "",
        "latitude": selected[6] if selected else "",
        "longitude": selected[7] if selected else "",
        "type": selected[8] if selected else "",
        "candidate_count": len(valid)
    })

with open("location_classification_report.csv", "w", newline="", encoding="utf-8") as f:
    writer = csv.DictWriter(f, fieldnames=report[0].keys())
    writer.writeheader()
    writer.writerows(report)

from collections import Counter
counts = Counter(r["decision"] for r in report)

print("\nCLASSIFICATION SUMMARY")
for key, value in counts.items():
    print(f"{key}: {value}")

print("\nDESTINATION REVIEW")
for r in report:
    print(
        f'{r["id"]:>2} | {r["destination"]:<20} | '
        f'{r["decision"]:<13} | {r["type"]}'
    )

print("\nReport saved: location_classification_report.csv")
print("No coordinates were approved or modified.")

conn.close()
