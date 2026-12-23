"""Geographic trip filtering and transparent per-traveller planning allowances."""
import json
import math
from functools import lru_cache
from pathlib import Path


@lru_cache(maxsize=1)
def cities():
    return json.loads((Path(__file__).parent / "data/india-cities.json").read_text(encoding="utf-8"))["cities"]


def find_city(city_id):
    if not city_id:
        return None
    for city in cities():
        if city["id"] == city_id:
            return city
    raise ValueError("Select a starting city from the list.")


def distance_km(latitude, longitude, other_latitude, other_longitude):
    coordinates = [latitude, longitude, other_latitude, other_longitude]
    if not all(math.isfinite(float(value)) for value in coordinates):
        return float("nan")
    lat1, lon1, lat2, lon2 = map(math.radians, coordinates)
    arc = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin((lon2 - lon1) / 2) ** 2
    return 12742 * math.asin(math.sqrt(min(1, max(0, arc))))


def cost_breakdown(row, days, travel=0):
    accommodation = float(row["Stay Per Night"]) * max(0, days - 1)
    food = float(row["Food Per Day"]) * days
    local = float(row["Local Transport Per Day"]) * days
    subtotal = accommodation + food + local + travel
    contingency = round(subtotal * 0.15)
    return {
        "accommodation": round(accommodation), "food": round(food),
        "local_transport": round(local), "round_trip_travel": round(travel),
        "contingency": contingency, "total": round(subtotal) + contingency,
    }


def plan_trip(frame, days, city, max_distance, travel_rate):
    result = frame.copy()
    result["Trip Days"] = days
    result["Travel Rate"] = travel_rate
    result["Origin City"] = city["name"] if city else ""
    result["Distance km"] = float("nan")
    if city:
        result["Distance km"] = [
            distance_km(city["latitude"], city["longitude"], lat, lon)
            for lat, lon in zip(result["latitude"], result["longitude"])
        ]
        if max_distance > 0:
            result = result[result["Distance km"] <= max_distance].copy()
    # A configurable allowance, using a 30% detour factor and a return journey.
    travel = result["Distance km"].fillna(0) * 1.3 * 2 * travel_rate
    breakdowns = [
        cost_breakdown(row, days, round(amount))
        for (_, row), amount in zip(result.iterrows(), travel)
    ]
    result["Budget Breakdown"] = breakdowns
    result["Estimated Budget"] = [item["total"] for item in breakdowns]
    result["Budget Basis"] = result["Budget Basis"] + (
        f"; return travel allowance = straight-line km × 1.3 × 2 × ₹{travel_rate:g}/km; 15% contingency on all costs"
        if city else "; select a starting city to include return travel"
    )
    return result


def explain_matches(frame, budget):
    result = frame.copy()
    explanations = []
    for _, row in result.iterrows():
        reasons = [f"Estimated ₹{row['Estimated Budget']:,.0f} for {row['Trip Days']} days fits your ₹{budget:,.0f} budget."]
        interests = row.get("Matched Interests", [])
        if isinstance(interests, list) and interests:
            reasons.append("Matches your interests in " + ", ".join(interests) + ".")
        elif row.get("Activity Match", 0) == 1:
            reasons.append(f"Suggested activity {row['Primary Activity']} matches your selection.")
        if row["Origin City"]:
            reasons.append(f"About {row['Distance km']:.1f} km from {row['Origin City']} in a straight line.")
        if row["Hidden Gem Score"] >= 60:
            reasons.append("Lower online visibility contributes to its discovery ranking.")
        explanations.append(reasons)
    result["Match Reasons"] = explanations
    return result
