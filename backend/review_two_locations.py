import requests
import time

queries = [
    "Chitrakote Falls, Bastar, Chhattisgarh, India",
    "Madikeri, Kodagu, Karnataka, India"
]

for query in queries:
    print(f"\n--- {query} ---")

    response = requests.get(
        "https://nominatim.openstreetmap.org/search",
        params={
            "q": query,
            "format": "jsonv2",
            "limit": 5,
            "addressdetails": 1
        },
        headers={"User-Agent": "HiddenGemMCAProject/1.0"},
        timeout=20
    )
    response.raise_for_status()

    for item in response.json():
        print(
            item["display_name"],
            "|", item["lat"], item["lon"],
            "|", item.get("type")
        )

    time.sleep(1.2)
