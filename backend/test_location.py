import requests

url = "https://nominatim.openstreetmap.org/search"

params = {
    "q": "Agatti, Agatti, Lakshadweep, India",
    "format": "jsonv2",
    "limit": 5,
    "addressdetails": 1,
    "countrycodes": "in"
}

headers = {
    "User-Agent": "HiddenGemMCAProject/1.0"
}

try:
    response = requests.get(
        url,
        params=params,
        headers=headers,
        timeout=20
    )
    response.raise_for_status()
    results = response.json()

    print("SEARCH RESULTS:", len(results))

    for i, place in enumerate(results, 1):
        print(f"\nCandidate {i}")
        print("Name:", place.get("name"))
        print("Address:", place.get("display_name"))
        print("Latitude:", place.get("lat"))
        print("Longitude:", place.get("lon"))
        print("Type:", place.get("type"))
        print("Class:", place.get("class"))

except Exception as e:
    print("ERROR:", str(e))
