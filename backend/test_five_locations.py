import requests

places = [
    ("Araku Valley", "Alluri Sitharama Raju", "Andhra Pradesh"),
    ("Lambasingi", "Alluri Sitharama Raju", "Andhra Pradesh"),
    ("Ziro", "Lower Subansiri", "Arunachal Pradesh"),
    ("Chitrakote", "Bastar", "Chhattisgarh"),
    ("Coorg", "Kodagu", "Karnataka")
]

url = "https://nominatim.openstreetmap.org/search"
headers = {"User-Agent": "HiddenGemMCAProject/1.0"}

for name, district, state in places:
    query = f"{name}, {district}, {state}, India"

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
            timeout=20
        )
        response.raise_for_status()
        results = response.json()

        print(f"\n--- {name} ---")

        if not results:
            print("NO MATCH FOUND")
            continue

        for item in results:
            print(
                item.get("display_name"),
                "|",
                item.get("lat"),
                item.get("lon"),
                "|",
                item.get("type")
            )

    except Exception as error:
        print(f"ERROR: {error}")
        break
