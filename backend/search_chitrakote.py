import requests

queries = [
    "Chitrakot Waterfall, Bastar, India",
    "Chitrakote Water Falls, Jagdalpur, India"
]

for query in queries:
    print("\n---", query, "---")
    r = requests.get(
        "https://nominatim.openstreetmap.org/search",
        params={"q": query, "format": "jsonv2", "limit": 5},
        headers={"User-Agent": "HiddenGemMCAProject/1.0"},
        timeout=20
    )
    r.raise_for_status()

    for x in r.json():
        print(x["display_name"], "|", x["lat"], x["lon"])

    import time
    time.sleep(1.2)
