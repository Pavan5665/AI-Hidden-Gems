# Hidden Gem — integrated 2,500-place catalog

This is the runnable project update, not just a reference CSV. The backend loads `backend/data/real-destinations/India_2500_Real_Destinations.csv` through a source-aware adapter. Do not overwrite the old catalog filename manually.

## Run the updated project

Read **RUN-PROJECT.md** for first-time installation, daily startup, administrator setup and a presentation demo. The original working folder is `C:\Users\babup\ai-hidden-gem`. Start `Start-Backend.ps1` and `Start-Frontend.ps1` in separate PowerShell windows, then open http://localhost:3000.

The latest clean source package is a complete project, not an incremental installer. Extract it into a new folder and run Setup-Project.ps1 there. It excludes private databases and signing secrets. Register a new account in a clean copy. Your existing original folder retains its local accounts.

Login is required for discovery. Use the profile menu → My history to see recorded activity. Administrators use /admin/activity for user activity and submission notifications, and /admin to review places. Notices are in-app, refreshed approximately every 15 seconds while visible.

## Earlier incremental update workflow

1. Stop both current servers with Ctrl+C. Extract this ZIP into a separate folder under Downloads.
2. In that extracted folder, run `powershell -ExecutionPolicy Bypass -File .\Install-Update.ps1`.
3. Change to `C:\Users\babup\ai-hidden-gem` and run `powershell -ExecutionPolicy Bypass -File .\Setup-Project.ps1`.
4. In separate PowerShell windows run `.\Start-Backend.ps1` and `.\Start-Frontend.ps1`.
5. Open http://localhost:3000. API metadata is at http://127.0.0.1:8000/catalog/metadata.

The installer backs up every replaced file. It preserves existing users.db, community_places.db, destination_locations.db, .jwt-secret and .env files. This ZIP ships no private databases or signing secrets. The old unused CSV may remain on your disk; the backend now uses the source-aware catalog path above.

## What is integrated

- 2,500 distinct Wikidata identities, names and source-coordinate references across 35 states/UTs.
- Map previews and directions preserve each source record's coordinates. Source references and admin-verified Community pins are labeled differently.
- Source-linked Commons images with per-image author/license links. Local featured-image cache is included; uncached images need internet on first use. Downloads are decoded, cached and reused; temporary upstream failures offer Retry photo.
- Accounts, preferences, saved destinations, Community pending/approve/reject and administrator role checks are retained. Old D-prefixed saved IDs are kept, with a notice to re-save corresponding places from the new catalog.
- Existing interface layout and navigation are retained. Visible text now identifies estimates, unknown data and discovery proxies accurately.

## Planning estimates and missing measurements

Budgets use planning allowances per traveller. Accommodation is ₹900–₹1,200 per night for days minus one nights, food is ₹500 per day, and local transport is ₹400–₹600 per day. Accommodation and local transport allowances vary by attraction setting in backend/catalog_data.py. These are assumptions that users should check against actual prices. Attraction fees are excluded.

Choosing a starting city adds an estimated return-travel allowance of straight-line distance × 1.3 for detours × 2 × the traveller's selected ₹/km allowance (default ₹3). A 15% contingency applies to all included costs. The destination dialog shows the component amounts. Both ordinary and saved-preference recommendations enforce the total budget.

The starting-city selector uses an offline Indian extract of GeoNames cities15000, retrieved 13 November 2026 and licensed under CC BY 4.0. Attribution and source metadata are in backend/data/india-cities.json and the selector. Maximum distance is a straight-line radius from the city centre, with 0 meaning unrestricted. Existing saved preferences remain available. A previously saved distance needs a selected city to take effect.

Each recommendation explains its budget fit, matched interests when available, and distance from the selected city. Discovery score remains inverse Wikimedia sitelink percentile. Crowd data is unknown and contributes a neutral score. Selected months do not establish seasonal suitability.

## Photographs

Run `.\Warm-Photos.ps1` after Setup-Project.ps1 to cache the full catalog in advance. It can be stopped and resumed; cached files are skipped. It reports IDs that need retry in backend/photo-cache-report.json. Wikimedia may temporarily rate-limit downloads; retry later rather than repeatedly refreshing. Having a licensed source link is not a guarantee of continuous external availability or a field verification of photographic identity.

## Tests

```powershell
.\backend\.venv\Scripts\python.exe -m pytest .\backend\tests -q
cd frontend
npm run lint
npm run build
```

Optional desktop/mobile browser checks are in tests/browser. Start both servers, then run `npm ci`, `npx playwright install chromium`, and `npm test` there. The browser checks create test accounts and review records, so run them on a development database copy. The API suite isolates all mutable databases in temporary directories.

Existing administrator accounts remain administrators. To promote an account you registered locally, run `.\backend\.venv\Scripts\python.exe .\backend\manage_admin.py 'YOUR_REGISTERED_EMAIL'` from the project root.

See AUDIT-REPORT.md and backend/data/real-destinations/SOURCE-NOTES.md for provenance, selection changes and verification limits.

## Isolated verification

Set HG_DATA_DIR to a separate directory before starting the backend and running manage_admin.py to isolate account/community data and the local signing secret. The default remains backend/. Browser checks accept HG_BASE_URL, HG_API_URL, HG_PYTHON and HG_CHROME_PATH. Use the same HG_DATA_DIR for the test backend and browser process.

The 5 November Windows verification results and known limitations are recorded in audit/2026-11-05/REPORT.md.
