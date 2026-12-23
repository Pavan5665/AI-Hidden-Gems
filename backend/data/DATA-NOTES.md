# Catalog data notes

The catalog is supplied project data. Do not present its generated route variants or model scores as independently observed tourism facts.

- Rows: 5,000; normalized base destination names: 90.
- Existing categories: 1,169 Hidden Gem, 1,702 Popular, 2,129 Moderate.
- The requested 2,000 / 1,500 / 1,500 split is not present. This update does not invent rows or relabel records simply to satisfy a count.
- 9 base locations have reference entries in locations.json: 8 carried from the existing project audit, plus the user-confirmed Hogenakkal pin. The 8 inherited references were not independently reverified during this run.
- 81 locations still require geographic review. locations-pending-review.csv contains the prior candidates and decisions for review; candidate coordinates are not treated as verified.
- Existing VERIFIED records in destination_locations.db take precedence. The exact name/state/district join prevents an unrelated place receiving a similarly named location's pin.
- All 90 base catalog names map to readable local photos (93 keys including aliases). Attribution and nearby-view labels are retained.
- Distance filtering remains unimplemented because a trip origin and full verified coordinate coverage are not available. Distance is stored as a preference only.

To update geographic data, use a reliable place source, confirm the actual place rather than a nearby road/business, record source and coordinate accuracy, then add a VERIFIED record to locations.json. City/region coordinates should not be described as an exact attraction entrance. Avoid manually altering the user's account or Community databases for catalog fixes.
