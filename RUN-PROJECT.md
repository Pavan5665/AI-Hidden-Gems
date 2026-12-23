# Run Hidden Gem on Windows

## Your original project

Your updated working folder is `C:\Users\babup\ai-hidden-gem`.
It retains your existing local accounts and community submissions. The ZIP is a clean copy for moving to another computer and deliberately excludes private databases, passwords, signing secrets and installed dependencies.

## First-time setup on another computer

1. Install Python 3.11 or newer and Node.js 22 LTS. Enable “Add Python to PATH” during installation.
2. Extract the complete ZIP to a writable folder, for example `C:\Projects\HiddenGem`. Do not run files from inside the ZIP.
3. Open PowerShell in the extracted `Hidden_Gem_Project` folder (the one containing Setup-Project.ps1).
4. Run this once. Internet is required to install dependencies:

```powershell
powershell -ExecutionPolicy Bypass -File .\Setup-Project.ps1
```

## Start the website

Open two PowerShell windows in the project folder.

Window 1:

```powershell
powershell -ExecutionPolicy Bypass -File .\Start-Backend.ps1
```

Window 2:

```powershell
powershell -ExecutionPolicy Bypass -File .\Start-Frontend.ps1
```

Keep both windows open. Visit **http://localhost:3000** and create an account or sign in. Stop each server with Ctrl+C when finished. The backend runs at http://127.0.0.1:8000 and its API documentation is at http://127.0.0.1:8000/docs.

For the existing original folder, setup is already installed. Start the two scripts directly unless you move the project or change dependencies.

## Administrator account

Register your account through the website first. In a third PowerShell window, from the project folder, promote your own registered email:

```powershell
.\backend\.venv\Scripts\python.exe .\backend\manage_admin.py 'YOUR_REGISTERED_EMAIL'
```

Sign out and sign in again. No default administrator password ships in the ZIP.

- Your activity: user menu → **My history**, or http://localhost:3000/history.
- Administrator history and notifications: http://localhost:3000/admin/activity.
- Review submitted places: http://localhost:3000/admin.

Activity history starts when the feature records an event. It cannot reconstruct old visits. Administrators receive in-app submission notices while the page is open, refreshed approximately every 15 seconds. Email and push notifications are not implemented.

## Presentation demo

1. Sign in and enter ₹12,000 for 3 days.
2. Explain that the current catalog estimate is ₹6,210 per traveler for 3 days, based on a documented ₹2,070 daily assumption.
3. Open a result, inspect the image attribution and reference-location map, and save the place.
4. Show My history.
5. Submit a place with a confirmed coordinate pin.
6. Sign in as administrator, inspect the notification and review the submission.
7. Explain that this is a discovery/planning application, with no bookings, payments or live price feed.

## Common startup problems

- “python not found” or “npm not found”: install Python / Node.js and reopen PowerShell.
- “Address already in use”: the backend or frontend may already be running. Use the open website or stop the earlier server before starting another copy.
- Login or recommendations cannot reach the server: check that the backend window shows port 8000 and remains open.
- Missing external pictures or directions: connect to the internet. Included cached images work locally, but uncached Commons images and map services require internet and can be rate-limited.
- A place pin is not a guaranteed accessible road entrance. Check the actual navigation route before travel.

## Verification commands

```powershell
.\backend\.venv\Scripts\python.exe -m pytest .\backend\tests -q
cd frontend
npm.cmd run lint
npm.cmd run build
```

See VERIFICATION.md in the delivery folder for the recorded checks and remaining limits.
