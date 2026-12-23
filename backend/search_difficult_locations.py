import requests
import time

queries = {
    "Dooars": [
        "Dooars region West Bengal India",
        "Dooars tourism West Bengal India"
    ],
    "Malshej Ghat": [
        "Malshej Ghat mountain pass Maharashtra India",
        "Malshej Ghat viewpoint Maharashtra India"
    ],
    "Nubra Valley": [
        "Nubra Valley Ladakh India",
        "Diskit Nubra Valley Ladakh India"
    ],
    "Sundarbans": [
        "Sundarbans National Park West Bengal India",
        "Sundarbans Tiger Reserve India"
    ],
    "Unakoti": [
        "Unakoti rock carvings Tripura India",
        "Unakoti archaeological site Kailashahar India"
    ],
    "Valmiki Nagar": [
        "Valmiki Tiger Reserve Bihar India",
        "Valmikinagar Gandak Barrage Bihar India"
    ]
}

url = "https://nominatim.openstreetmap.org/search"
headers = {"User-Agent": "HiddenGemMCAProject/1.0"}

for destination, search_queries in queries.items():
    print("\n" + "=" * 65)
    print(destination)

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
            results = response.json()

            print("\nQuery:", query)

            if not results:
                print("  No results")
            else:
                for i, item in enumerate(results, 1):
                    print(
                        f"  {i}. {item['display_name']}\n"
                        f"     Coordinates: "
                        f"{item['lat']}, {item['lon']}\n"
                        f"     Type: {item.get('type')}"
                    )

        except Exception as e:
            print("  Error:", e)

        time.sleep(1.2)

print("\nSEARCH COMPLETE - Database unchanged.")
