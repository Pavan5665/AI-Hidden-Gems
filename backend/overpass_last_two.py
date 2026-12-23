import requests
import time

queries = {
    "Neermahal": """
    [out:json][timeout:25];
    (
      node["name"~"Neermahal",i](22.5,90.5,24.5,92.5);
      way["name"~"Neermahal",i](22.5,90.5,24.5,92.5);
      relation["name"~"Neermahal",i](22.5,90.5,24.5,92.5);
    );
    out center tags;
    """,
    "Zuluk": """
    [out:json][timeout:25];
    (
      node["name"~"Zuluk|Dzuluk",i](27.0,88.0,28.0,89.5);
      way["name"~"Zuluk|Dzuluk",i](27.0,88.0,28.0,89.5);
      relation["name"~"Zuluk|Dzuluk",i](27.0,88.0,28.0,89.5);
    );
    out center tags;
    """
}

url = "https://overpass-api.de/api/interpreter"

for place, query in queries.items():
    print("\n" + "=" * 60)
    print(place)

    try:
        response = requests.post(url, data={"data": query}, timeout=60)
        response.raise_for_status()

        for item in response.json().get("elements", []):
            tags = item.get("tags", {})
            center = item.get("center", {})
            lat = item.get("lat", center.get("lat"))
            lon = item.get("lon", center.get("lon"))

            print("Name:", tags.get("name"))
            print("Type:", item.get("type"))
            print("Coordinates:", lat, lon)
            print("Tags:", tags)

    except Exception as error:
        print("Search error:", error)

    time.sleep(3)

print("\nSearch finished. No database changes.")
