import requests
import time

queries = {
    "Neermahal": [
        "Neermahal Palace, Rudrasagar Lake, Melaghar, Tripura, India",
        "Neermahal, Rudrasagar, Tripura, India",
        "Neermahal Palace, Tripura, India"
    ],
    "Zuluk": [
        "Zuluk village, East Sikkim, India",
        "Zuluk, Old Silk Route, Sikkim, India",
        "Zuluk viewpoint, Sikkim, India",
        "Zuluk, Rongli, Sikkim, India"
    ]
}

url = "https://nominatim.openstreetmap.org/search"
headers = {"User-Agent": "HiddenGemMCAProject/1.0"}

for place, search_queries in queries.items():
    print("\n" + "=" * 60)
    print(place)

    for query in search_queries:
        try:
            response = requests.get(
                url,
                params={
                    "q": query,
                    "format": "jsonv2",
                    "limit": 3,
                    "addressdetails": 1,
                    "countrycodes": "in"
                },
                headers=headers,
                timeout=30
            )
            response.raise_for_status()

            for item in response.json():
                print("\n", item["display_name"])
                print("Coordinates:", item["lat"], item["lon"])
                print("Type:", item.get("type"))

        except Exception as error:
            print("Search error:", error)

        time.sleep(1.2)

print("\nSearch completed. No database coordinates changed.")
