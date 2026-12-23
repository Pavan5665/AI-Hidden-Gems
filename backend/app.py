from fastapi import FastAPI, Query, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse, Response, FileResponse
from pydantic import BaseModel, Field, ConfigDict, field_validator
from fastapi.exceptions import RequestValidationError
from typing import Literal

from auth import router as auth_router
from auth import get_current_user, get_db
from admin import router as admin_router
from activity import router as activity_router

import pandas as pd
import os
import hashlib
import io
import threading
from PIL import Image, ImageOps
import sqlite3
import math
import re
import json
from catalog_data import load_catalog, CATALOG_PATH
from trip_planning import cities, find_city, cost_breakdown, plan_trip, explain_matches
from settings import DATA_DIR
from pathlib import Path
from fastapi.staticfiles import StaticFiles
import requests
from functools import lru_cache
from urllib.parse import urlencode


# ============================================================
# FASTAPI APPLICATION
# ============================================================

app = FastAPI(
    title="AI Hidden Gem Discovery API",
    version="1.0"
)


# ============================================================
# CORS
# ============================================================

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ============================================================
# AUTH ROUTES
# ============================================================

app.add_middleware(GZipMiddleware, minimum_size=1000)

app.include_router(auth_router)
app.include_router(admin_router)
app.include_router(activity_router)


# ============================================================
# PATHS
# ============================================================

BASE_DIR = os.path.dirname(
    os.path.abspath(__file__)
)

DATASET_PATH = str(CATALOG_PATH)

COMMUNITY_DB_PATH = str(DATA_DIR / "community_places.db")
LOCATION_DB_PATH = os.path.join(
    BASE_DIR,
    "destination_locations.db"
)


PHOTO_DIR = Path(BASE_DIR).parent / "frontend" / "public" / "destinations"
if PHOTO_DIR.is_dir():
    app.mount("/photos", StaticFiles(directory=str(PHOTO_DIR)), name="photos")


@lru_cache(maxsize=1)
def catalog_photo_index():
    index = {}
    for record in df.to_dict("records"):
        index.setdefault(normalize_destination_name(record["Destination"]), []).append(record)
    return index


def catalog_record(destination, state="", district=""):
    matches = catalog_photo_index().get(normalize_destination_name(destination), [])
    for record in matches:
        if state and record["State"].strip().casefold() != state.strip().casefold():
            continue
        if district and record["District"].strip().casefold() != district.strip().casefold():
            continue
        return record
    return None


def local_catalog_photo(destination, state="", district=""):
    record = catalog_record(destination, state, district)
    if record is None:
        return None
    cached = PHOTO_DIR / "real" / (str(record["ID"]) + ".jpg")
    if cached.is_file():
        return "/photos/real/" + cached.name
    manifest_path = PHOTO_DIR / "catalog-photos.json"
    if not manifest_path.exists():
        return None
    mapping = json.loads(manifest_path.read_text(encoding="utf-8"))
    photo = mapping.get(str(record["ID"]))
    if photo:
        relative = photo.removeprefix("/destinations/")
        file_path = (PHOTO_DIR / relative).resolve()
        if file_path.is_relative_to(PHOTO_DIR.resolve()) and file_path.is_file():
            return "/photos/" + relative
    return None


# ============================================================
# COMMUNITY DATABASE
# ============================================================

def initialize_community_database():

    connection = sqlite3.connect(
        COMMUNITY_DB_PATH
    )

    cursor = connection.cursor()

    cursor.execute(
        """
        CREATE TABLE IF NOT EXISTS contributed_places (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            destination TEXT NOT NULL,
            state TEXT NOT NULL,
            district TEXT NOT NULL,
            place_type TEXT NOT NULL,
            category TEXT NOT NULL,
            primary_activity TEXT NOT NULL,
            best_season TEXT NOT NULL,
            description TEXT NOT NULL,
            estimated_budget REAL DEFAULT 0,
            hidden_gem_score REAL DEFAULT 75,
            crowd_level REAL DEFAULT 30,
            popularity_score REAL DEFAULT 10,
            recommendation_score REAL DEFAULT 75,
            contributor_name TEXT DEFAULT 'Community',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            approval_status TEXT NOT NULL DEFAULT 'PENDING',
            reviewed_by INTEGER,
            reviewed_at TEXT,
            rejection_reason TEXT
        )
        """
    )

    # Add review fields for databases created before approval was introduced.
    # Never reset or delete existing community submissions.
    columns = {
        row[1] for row in cursor.execute("PRAGMA table_info(contributed_places)")
    }
    migrations = {
        "approval_status": "TEXT NOT NULL DEFAULT 'PENDING'",
        "reviewed_by": "INTEGER",
        "reviewed_at": "TEXT",
        "rejection_reason": "TEXT",
        "contributor_user_id": "INTEGER",
        "latitude": "REAL",
        "longitude": "REAL",
    }
    for column, definition in migrations.items():
        if column not in columns:
            cursor.execute(
                f"ALTER TABLE contributed_places ADD COLUMN {column} {definition}"
            )

    connection.commit()
    connection.close()


initialize_community_database()


# ============================================================
# DATASET
# ============================================================

try:

    df = load_catalog()

except Exception as e:

    raise RuntimeError(
        f"Unable to load dataset: {e}"
    )


# ============================================================
# ENSURE REQUIRED COLUMNS
# ============================================================

required_columns = {

    "Destination": "",
    "State": "",
    "District": "",
    "Type": "",
    "2-Day Budget": None,
    "3-Day Budget": None,
    "4-Day Budget": None,
    "Popularity Score": 0,
    "Hidden Gem Score": 0,
    "Recommendation Score": 0,
    "Crowd Level": 50,
    "Best Season": "",
    "Primary Activity": "",
    "Category": ""

}


for column, default_value in required_columns.items():

    if column not in df.columns:

        df[column] = default_value


# ============================================================
# DATA CLEANING
# ============================================================

numeric_columns = [

    "2-Day Budget",
    "3-Day Budget",
    "4-Day Budget",
    "Popularity Score",
    "Hidden Gem Score",
    "Recommendation Score",
    "Crowd Level"

]


for column in numeric_columns:

    if column in df.columns:

        if "Budget" in column:

            df[column] = (
                df[column]
                .astype(str)
                .str.replace(
                    "₹",
                    "",
                    regex=False
                )
                .str.replace(
                    ",",
                    "",
                    regex=False
                )
                .str.strip()
            )

        df[column] = pd.to_numeric(
            df[column],
            errors="coerce"
        )


text_columns = [

    "Destination",
    "State",
    "District",
    "Type",
    "Best Season",
    "Primary Activity",
    "Category"

]


for column in text_columns:

    if column in df.columns:

        df[column] = (
            df[column]
            .fillna("")
            .astype(str)
            .str.strip()
        )


# ============================================================
# JSON CLEANING
# ============================================================

def clean_for_json(value):

    if isinstance(value, dict):

        return {
            key: clean_for_json(val)
            for key, val in value.items()
        }

    if isinstance(value, list):

        return [
            clean_for_json(item)
            for item in value
        ]

    if isinstance(value, float):

        if math.isnan(value):
            return None

        if math.isinf(value):
            return None

    if isinstance(value, BaseException):
        return str(value)

    return value


def dataframe_to_json(dataframe):

    records = dataframe.to_dict(
        orient="records"
    )

    # Match exact dataset aliases plus region so similarly named places
    # never inherit another destination's coordinates.
    # The source archive excludes SQLite files; the app must still run when
    # the optional verification database has not yet been created.
    locations = []
    if os.path.isfile(LOCATION_DB_PATH):
        with sqlite3.connect(LOCATION_DB_PATH) as connection:
            connection.row_factory = sqlite3.Row
            table = connection.execute(
                "SELECT name FROM sqlite_master WHERE type='table' "
                "AND name='destination_locations'"
            ).fetchone()
            if table:
                locations = connection.execute(
                    "SELECT * FROM destination_locations WHERE status = 'VERIFIED'"
                ).fetchall()
    lookup = {}
    for location in locations:
        names = (location["original_names"] or "").split("|") + [location["map_name"]]
        for name in names:
            key = (name.strip().casefold(), location["state"].strip().casefold(),
                   location["district"].strip().casefold())
            lookup[key] = location
    seed_path = Path(BASE_DIR) / "data" / "locations.json"
    seeds = json.loads(seed_path.read_text(encoding="utf-8")) if seed_path.exists() else []
    seeded = {(normalize_destination_name(x["destination"]), x["state"].casefold(), x["district"].casefold()): x for x in seeds if x.get("status") == "VERIFIED"}
    for record in records:
        if str(record.get("Source URL", "")).startswith("https://www.wikidata.org/wiki/"):
            # Preserve the linked entity's own reference, not an old name-geocoding guess.
            record["photo_cached"] = (PHOTO_DIR / "real" / (str(record["ID"]) + ".jpg")).is_file()
            record.update(latitude=record["Latitude"], longitude=record["Longitude"], location_status="SOURCE_REFERENCE", location_source=record["Source URL"], **{"Crowd Status":"Not measured", "Season Status":"Not sourced"})
            continue
        key = tuple(str(record.get(field, "")).strip().casefold()
                    for field in ("Destination", "State", "District"))
        location = lookup.get(key)
        if location is not None:
            record.update(
                latitude=location["latitude"], longitude=location["longitude"],
                location_status=location["status"],
                location_address=location["formatted_address"],
            )
        else:
            base_key = (normalize_destination_name(record.get("Destination", "")), key[1], key[2])
            seed = seeded.get(base_key)
            if seed:
                record.update(latitude=seed["latitude"], longitude=seed["longitude"], location_status="VERIFIED", location_address=seed["address"], location_source=seed["source"])
            else:
                record.update(latitude=None, longitude=None, location_status="UNVERIFIED")
        if not record.get("Description"):
            record["Description"] = (
                f"{normalize_destination_name(record.get('Destination', '')).title()} is listed in "
                f"{record.get('District', '')}, {record.get('State', '')}. "
                f"The catalog lists {record.get('Primary Activity', 'local exploration')} as its primary activity "
                f"and {record.get('Best Season', 'not specified')} as its season. "
                "Trip costs are catalog estimates; check current local conditions before travel."
            )
    return clean_for_json(records)


@app.exception_handler(RequestValidationError)
async def invalid_request_handler(request, exc):
    # Invalid NaN/Infinity input must produce a 422, not fail JSON serialization.
    return JSONResponse(status_code=422, content={"detail": clean_for_json(exc.errors())})


# ============================================================
# HELPER FUNCTIONS
# ============================================================

def normalize(value):

    if value is None:
        return ""

    return str(
        value
    ).strip().lower()


def safe_float(
    value,
    default=0.0
):

    try:

        if pd.isna(value):
            return default

        return float(value)

    except Exception:

        return default


def safe_int(
    value,
    default=0
):

    try:

        if pd.isna(value):
            return default

        return int(
            float(value)
        )

    except Exception:

        return default


# ============================================================
# DESTINATION NAME NORMALIZATION
# ============================================================

def normalize_destination_name(value):

    text = normalize(value)

    text = re.sub(
        r"\s+",
        " ",
        text
    ).strip()

    suffix_patterns = [

        r"\s+explorer route$",
        r"\s+scenic route$",
        r"\s+adventure route$",
        r"\s+discovery zone$",
        r"\s+nature circuit$",
        r"\s+explorer circuit$",
        r"\s+nature route$",
        r"\s+discovery route$",
        r"\s+travel route$",
        r"\s+tourism route$",
        r"\s+travel point$",
        r"\s+weekend escape$",
        r"\s+adventure$",
        r"\s+trail$",
        r"\s+circuit$",
        r"\s+explorer$",
        r"\s+discovery$"

    ]

    changed = True

    while changed:

        changed = False

        for pattern in suffix_patterns:

            new_text = re.sub(
                pattern,
                "",
                text
            ).strip()

            if new_text != text:

                text = new_text
                changed = True
                break

    return text


# ============================================================
# SEASON MATCHING
# ============================================================

def season_matches(
    best_season,
    requested_season
):

    if normalize(best_season) in ["not sourced", "unknown", ""]:
        return True  # Do not invent seasonal suitability; API/UI explain this limitation.
    if not requested_season:
        return True

    best = normalize(
        best_season
    )

    requested = normalize(
        requested_season
    )

    if not requested:
        return True

    if requested in best:
        return True

    if "year-round" in best:
        return True

    if "year round" in best:
        return True

    month_map = {

        "january": "jan",
        "february": "feb",
        "march": "mar",
        "april": "apr",
        "may": "may",
        "june": "jun",
        "july": "jul",
        "august": "aug",
        "september": "sep",
        "october": "oct",
        "november": "nov",
        "december": "dec"

    }

    short_month = month_map.get(
        requested,
        requested[:3]
    )

    return short_month in best


# ============================================================
# BUDGET CALCULATION
# ============================================================

def calculate_budget(
    row,
    duration
):

    duration = safe_int(
        duration,
        2
    )

    if "Stay Per Night" in row:
        return cost_breakdown(row, duration)["total"]

    if duration == 2:

        value = safe_float(
            row.get(
                "2-Day Budget",
                None
            ),
            0
        )

        if value > 0:
            return value

    elif duration == 3:

        value = safe_float(
            row.get(
                "3-Day Budget",
                None
            ),
            0
        )

        if value > 0:
            return value

    elif duration == 4:

        value = safe_float(
            row.get(
                "4-Day Budget",
                None
            ),
            0
        )

        if value > 0:
            return value

    budget_2 = safe_float(
        row.get(
            "2-Day Budget",
            None
        ),
        0
    )

    budget_3 = safe_float(
        row.get(
            "3-Day Budget",
            None
        ),
        0
    )

    budget_4 = safe_float(
        row.get(
            "4-Day Budget",
            None
        ),
        0
    )

    if duration <= 2 and budget_2 > 0:
        return budget_2 * duration / 2

    if duration == 3 and budget_3 > 0:
        return budget_3

    if duration == 4 and budget_4 > 0:
        return budget_4

    if duration > 4:

        if budget_4 > 0:

            return budget_4 * (
                duration / 4
            )

        if budget_3 > 0:

            return budget_3 * (
                duration / 3
            )

        if budget_2 > 0:

            return budget_2 * (
                duration / 2
            )

    hidden_gem = safe_float(
        row.get(
            "Hidden Gem Score",
            50
        ),
        50
    )

    popularity = safe_float(
        row.get(
            "Popularity Score",
            50
        ),
        50
    )

    crowd = safe_float(
        row.get(
            "Crowd Level",
            50
        ),
        50
    )

    base_budget = 2200.0

    popularity_adjustment = (
        popularity * 12.0
    )

    hidden_gem_adjustment = (
        100 - hidden_gem
    ) * 4.0

    crowd_adjustment = (
        crowd * 5.0
    )

    estimated_two_day_budget = (
        base_budget
        + popularity_adjustment
        + hidden_gem_adjustment
        + crowd_adjustment
    )

    estimated_two_day_budget = max(
        1500.0,
        min(
            estimated_two_day_budget,
            10000.0
        )
    )

    if duration <= 2:

        return round(
            estimated_two_day_budget,
            2
        )

    if duration == 3:

        return round(
            estimated_two_day_budget * 1.45,
            2
        )

    if duration == 4:

        return round(
            estimated_two_day_budget * 1.85,
            2
        )

    return round(
        estimated_two_day_budget
        * (
            duration / 2
        ),
        2
    )


# ============================================================
# INTEREST KEYWORDS
# ============================================================

INTEREST_KEYWORDS = {

    "nature": [
        "nature",
        "forest",
        "waterfall",
        "waterfalls",
        "cascade",
        "cascades",
        "valley",
        "lake",
        "hill",
        "mountain",
        "mountains",
        "greenery"
    ],

    "trekking": [
        "trekking",
        "trek",
        "hiking",
        "hike",
        "trail",
        "trails"
    ],

    "hiking": [
        "hiking",
        "hike",
        "trekking",
        "trek",
        "trail",
        "trails"
    ],

    "camping": [
        "camping",
        "camp"
    ],

    "rafting": [
        "rafting",
        "raft"
    ],

    "adventure": [
        "adventure",
        "trekking",
        "trek",
        "hiking",
        "hike",
        "camping",
        "rafting",
        "water sports"
    ],

    "photography": [
        "photography",
        "photo",
        "scenic",
        "viewpoint",
        "landscape"
    ],

    "food": [
        "food",
        "cuisine",
        "culinary"
    ],

    "art": [
        "art",
        "craft",
        "handicraft"
    ],

    "culture": [
        "culture",
        "cultural",
        "heritage",
        "temple",
        "historical"
    ],

    "beach": [
        "beach",
        "coast",
        "coastal",
        "sea"
    ],

    "wildlife": [
        "wildlife",
        "forest",
        "sanctuary",
        "safari",
        "national park"
    ]

}


# ============================================================
# INTEREST NORMALIZATION
# ============================================================

def normalize_interest(
    interest
):

    value = normalize(
        interest
    )

    aliases = {

        "nature": "nature",
        "waterfall": "nature",
        "waterfalls": "nature",
        "mountain": "nature",
        "mountains": "nature",

        "adventure": "adventure",
        "trek": "trekking",
        "treks": "trekking",
        "trekking": "trekking",
        "hike": "hiking",
        "hiking": "hiking",

        "camp": "camping",
        "camping": "camping",

        "raft": "rafting",
        "rafting": "rafting",

        "photography": "photography",
        "photo": "photography",

        "food": "food",
        "cuisine": "food",

        "art": "art",
        "craft": "art",

        "culture": "culture",
        "cultural": "culture",
        "heritage": "culture",

        "beach": "beach",

        "wildlife": "wildlife",
        "safari": "wildlife"

    }

    return aliases.get(
        value,
        value
    )


def normalize_interest_list(
    interests
):

    if not interests:
        return []

    normalized_list = []

    for interest in interests.split(","):

        normalized_interest = normalize_interest(
            interest
        )

        if normalized_interest:

            normalized_list.append(
                normalized_interest
            )

    return list(
        dict.fromkeys(
            normalized_list
        )
    )


# ============================================================
# INTEREST MATCHING
# ============================================================

def interest_matches_row(
    row,
    interest
):

    interest = normalize_interest(
        interest
    )

    if not interest:
        return False

    keywords = INTEREST_KEYWORDS.get(
        interest,
        [interest]
    )

    searchable_values = [

        row.get(
            "Destination",
            ""
        ),

        row.get(
            "Type",
            ""
        ),

        row.get(
            "Category",
            ""
        ),

        row.get(
            "Primary Activity",
            ""
        ),

        row.get(
            "State",
            ""
        ),

        row.get(
            "District",
            ""
        )

    ]

    searchable_text = " ".join(

        normalize(value)

        for value in searchable_values

    )

    for keyword in keywords:

        normalized_keyword = normalize(
            keyword
        )

        if normalized_keyword in searchable_text:
            return True

    return False


def get_matched_interests(
    row,
    interest_list
):

    matched = []

    for interest in interest_list:

        normalized_interest = normalize_interest(
            interest
        )

        if interest_matches_row(
            row,
            normalized_interest
        ):

            matched.append(
                normalized_interest
            )

    return list(
        dict.fromkeys(
            matched
        )
    )


# ============================================================
# CROWD SCORE
# ============================================================

def calculate_crowd_score(
    crowd_level,
    crowd_preference
):

    if crowd_level is None or pd.isna(crowd_level):
        return 50  # Unknown crowd is neutral, independent of the chosen preference.
    crowd = safe_float(crowd_level, 50)

    preference = normalize(
        crowd_preference
    )

    if preference == "low":

        if crowd <= 20:
            return 100

        if crowd <= 40:
            return 75

        if crowd <= 60:
            return 50

        if crowd <= 80:
            return 25

        return 10

    if preference == "medium":

        difference = abs(
            crowd - 50
        )

        return max(
            0,
            100 - difference * 2
        )

    if preference == "high":

        if crowd >= 80:
            return 100

        if crowd >= 60:
            return 75

        if crowd >= 40:
            return 50

        if crowd >= 20:
            return 25

        return 10

    return 50


# ============================================================
# AI RECOMMENDATION SCORE
# ============================================================

def calculate_ai_score(
    budget_score,
    hidden_gem_score,
    crowd_score,
    recommendation_score,
    interest_match_score
):

    return (

        budget_score * 0.20

        +

        hidden_gem_score * 0.25

        +

        crowd_score * 0.20

        +

        recommendation_score * 0.20

        +

        interest_match_score * 0.15

    )


# ============================================================
# REMOVE DUPLICATE DESTINATIONS
# ============================================================

def remove_duplicate_destinations(
    dataframe
):

    if dataframe.empty:
        return dataframe

    if "Destination" not in dataframe.columns:
        return dataframe

    result = dataframe.copy()

    result["_destination_key"] = result[
        "Destination"
    ].apply(
        normalize_destination_name
    )

    result["_state_key"] = (
        result["State"]
        .fillna("")
        .astype(str)
        .str.strip()
        .str.lower()
    )

    result["_district_key"] = (
        result["District"]
        .fillna("")
        .astype(str)
        .str.strip()
        .str.lower()
    )

    quality_columns = []

    for column in [

        "AI Score",
        "Recommendation Score",
        "Hidden Gem Score",
        "Popularity Score"

    ]:

        if column in result.columns:

            result[column] = pd.to_numeric(
                result[column],
                errors="coerce"
            ).fillna(0)

            quality_columns.append(
                column
            )

    if quality_columns:
        if "ID" in result.columns:
            result["_photo_cached"] = result["ID"].map(lambda qid: (PHOTO_DIR / "real" / (str(qid) + ".jpg")).is_file())
            quality_columns.append("_photo_cached")
        result = result.sort_values(quality_columns, ascending=False, kind="stable")

    result = result.drop_duplicates(

        subset=[
            "_destination_key",
            "_state_key",
            "_district_key"
        ],

        keep="first"

    )

    result = result.drop(

        columns=[
            "_destination_key",
            "_state_key",
            "_district_key",
            "_quality_score", "_photo_cached"
        ],

        errors="ignore"

    )

    return result


# ============================================================
# DESTINATION IMAGE SEARCH
# ============================================================

# Words that almost always indicate a generic/non-destination
# Wikimedia result.
GENERIC_IMAGE_WORDS = {

    "flag",
    "flags",
    "map",
    "maps",
    "logo",
    "logos",
    "symbol",
    "symbols",
    "coat of arms",
    "emblem",
    "emblems",
    "seal",
    "seals",
    "icon",
    "icons",
    "outline",
    "locator map",
    "location map",
    "blank map",
    "administrative map",
    "district map",
    "state map",
    "india map",
    "india flag",
    "national flag",
    "political map",
    "physical map",
    "svg",
    "pdf"
}


def is_generic_image_title(
    title
):

    title = normalize(
        title
    )

    if not title:
        return True

    for blocked_word in GENERIC_IMAGE_WORDS:

        if blocked_word in title:
            return True

    return False


def destination_tokens(
    destination
):

    text = normalize_destination_name(
        destination
    )

    words = re.findall(
        r"[a-z0-9]+",
        text
    )

    return [
        word
        for word in words
        if len(word) >= 3
    ]


def score_image_title(
    title,
    destination,
    state,
    district
):

    title_normalized = normalize(
        title
    )

    destination_normalized = normalize_destination_name(
        destination
    )

    state_normalized = normalize(
        state
    )

    district_normalized = normalize(
        district
    )

    if is_generic_image_title(
        title_normalized
    ):

        return -1000

    score = 0

    # --------------------------------------------------------
    # Exact destination name
    # --------------------------------------------------------

    if destination_normalized:

        if destination_normalized in title_normalized:

            score += 100

        else:

            destination_words = destination_tokens(
                destination_normalized
            )

            matched_words = sum(

                1

                for word in destination_words

                if word in title_normalized

            )

            if destination_words:

                match_ratio = (
                    matched_words
                    /
                    len(destination_words)
                )

                score += int(
                    match_ratio * 60
                )

    # --------------------------------------------------------
    # State
    # --------------------------------------------------------

    if state_normalized:

        if state_normalized in title_normalized:
            score += 25

    # --------------------------------------------------------
    # District
    # --------------------------------------------------------

    if district_normalized:

        if district_normalized in title_normalized:
            score += 25

    # --------------------------------------------------------
    # India
    # --------------------------------------------------------

    if "india" in title_normalized:

        score += 5

    # --------------------------------------------------------
    # Penalize unrelated generic files
    # --------------------------------------------------------

    unrelated_terms = [

        "template",
        "diagram",
        "chart",
        "graph",
        "screenshot",
        "document",
        "book",
        "person",
        "people",
        "portrait"

    ]

    for word in unrelated_terms:

        if word in title_normalized:

            score -= 30

    return score


def validate_image_url(
    image_url,
    headers
):

    if not image_url:
        return False

    try:

        response = requests.get(

            image_url,

            headers=headers,

            timeout=10,

            stream=True

        )

        if response.status_code != 200:

            return False

        content_type = normalize(
            response.headers.get(
                "content-type",
                ""
            )
        )

        if not content_type.startswith(
            "image/"
        ):

            return False

        return True

    except Exception:

        return False


@lru_cache(maxsize=500)
def find_wikimedia_image(
    destination,
    state,
    district
):

    destination = str(
        destination or ""
    ).strip()

    state = str(
        state or ""
    ).strip()

    district = str(
        district or ""
    ).strip()

    if not destination:
        return None

    # Convert names such as:
    #
    # "Kodaikanal Explorer Route"
    #
    # into:
    #
    # "kodaikanal"
    #
    clean_destination = normalize_destination_name(
        destination
    )

    if not clean_destination:
        clean_destination = normalize(
            destination
        )

    headers = {

        "User-Agent": (
            "AI-Hidden-Gem-Discovery/1.0 "
            "(educational travel recommendation project)"
        ),

        "Accept": (
            "image/avif,image/webp,image/apng,"
            "image/svg+xml,image/*,*/*;q=0.8"
        )

    }

    # ========================================================
    # 1. WIKIPEDIA EXACT DESTINATION FIRST
    # ========================================================

    # Wikipedia page titles retain capitalization after the first character.
    # Dataset route suffixes are removed before selecting a destination page.
    canonical_titles = {
        "paradise beach": "Paradise Beach (Puducherry)",
        "puri": "Puri",
        "talpona beach": "Talpona Beach",
        "lambasingi": "Lambasingi",
        "hundru falls": "Hundru Falls",
        "chitrakote": "Chitrakote Falls",
        "chitrakote falls": "Chitrakote Falls",
        "majuli": "Majuli",
        "hogenakkal falls": "Hogenakkal Falls",
    }
    page_title = canonical_titles.get(clean_destination.lower(), clean_destination.title())
    wikipedia_queries = list(dict.fromkeys([
        page_title,
        clean_destination.title(),
        f"{clean_destination.title()}, {district}",
        f"{clean_destination.title()}, {state}",
    ]))

    for title in wikipedia_queries:

        if not title.strip():
            continue

        try:

            response = requests.get(

                "https://en.wikipedia.org/w/api.php",

                params={

                    "action":
                        "query",

                    "prop":
                        "pageimages",

                    "piprop":
                        "original|thumbnail",

                    "pithumbsize":
                        1200,

                    "titles":
                        title,

                    "redirects":
                        1,

                    "format":
                        "json"

                },

                headers=headers,

                timeout=8

            )

            if response.status_code != 200:
                continue

            data = response.json()

            pages = (
                data
                .get("query", {})
                .get("pages", {})
            )

            for page in pages.values():

                if page.get("missing") is not None:
                    continue

                page_title = page.get(
                    "title",
                    ""
                )

                # Make sure Wikipedia page itself is relevant.
                page_score = score_image_title(

                    page_title,

                    clean_destination,

                    state,

                    district

                )

                if page_score < 0:
                    continue

                original = page.get(
                    "original"
                )

                if original:

                    image_url = original.get(
                        "source"
                    )

                    if validate_image_url(
                        image_url,
                        headers
                    ):

                        print(
                            f"Wikipedia destination image found: "
                            f"{clean_destination}"
                        )

                        return image_url

                thumbnail = page.get(
                    "thumbnail"
                )

                if thumbnail:

                    image_url = thumbnail.get(
                        "source"
                    )

                    if validate_image_url(
                        image_url,
                        headers
                    ):

                        print(
                            f"Wikipedia thumbnail found: "
                            f"{clean_destination}"
                        )

                        return image_url

        except Exception as e:

            print(
                f"Wikipedia search failed for "
                f"'{clean_destination}': {e}"
            )


    # ========================================================
    # 2. WIKIMEDIA COMMONS
    # ========================================================

    search_queries = [

        f'"{clean_destination}" "{district}" "{state}"',

        f'"{clean_destination}" "{state}" India',

        f'"{clean_destination}" India',

        f'"{clean_destination}"'

    ]

    destination_words = destination_tokens(
        clean_destination
    )

    all_candidates = []

    for search_text in search_queries:

        try:

            response = requests.get(

                "https://commons.wikimedia.org/w/api.php",

                params={

                    "action":
                        "query",

                    "generator":
                        "search",

                    "gsrsearch":
                        search_text,

                    "gsrnamespace":
                        6,

                    "gsrlimit":
                        50,

                    "prop":
                        "imageinfo",

                    "iiprop":
                        "url|mime",

                    "iiurlwidth":
                        1200,

                    "format":
                        "json"

                },

                headers=headers,

                timeout=8

            )

            if response.status_code != 200:
                continue

            data = response.json()

            pages = (
                data
                .get("query", {})
                .get("pages", {})
            )

            if not pages:
                continue

            for page in pages.values():

                title = page.get(
                    "title",
                    ""
                )

                title_normalized = normalize(
                    title
                )

                if is_generic_image_title(
                    title_normalized
                ):

                    continue

                imageinfo = page.get(
                    "imageinfo",
                    []
                )

                if not imageinfo:
                    continue

                info = imageinfo[0]

                mime = normalize(
                    info.get(
                        "mime",
                        ""
                    )
                )

                if mime and not mime.startswith(
                    "image/"
                ):

                    continue

                image_url = (

                    info.get(
                        "thumburl"
                    )

                    or

                    info.get(
                        "url"
                    )

                )

                if not image_url:
                    continue

                score = score_image_title(

                    title,

                    clean_destination,

                    state,

                    district

                )

                # Exact destination is required.
                #
                # This is the important fix that prevents
                # "Flag of India" from being accepted.
                if score < 50:
                    continue

                # Give extra priority when destination words
                # are actually present in the title.
                destination_match_count = sum(

                    1

                    for word in destination_words

                    if word in title_normalized

                )

                if destination_words:

                    if destination_match_count == 0:

                        continue

                all_candidates.append(

                    (
                        score,
                        destination_match_count,
                        title,
                        image_url

                    )

                )

        except Exception as e:

            print(
                f"Wikimedia search failed for "
                f"'{search_text}': {e}"
            )


    # ========================================================
    # SELECT BEST WIKIMEDIA RESULT
    # ========================================================

    if all_candidates:

        all_candidates.sort(

            key=lambda item: (

                item[0],

                item[1]

            ),

            reverse=True

        )

        for (
            score,
            match_count,
            title,
            image_url
        ) in all_candidates:

            if not validate_image_url(
                image_url,
                headers
            ):

                continue

            print(
                "Wikimedia destination image found: "
                f"{clean_destination} | "
                f"{title} | "
                f"score={score}"
            )

            return image_url


    # Missing destination photographs return no image.
    return None


# ============================================================
# IMAGE PROXY
# ============================================================

@app.get("/destination-image-file")
def destination_image_file(

    destination: str = Query(
        "",
        min_length=0
    ),

    state: str = Query(
        "",
        min_length=0
    ),

    district: str = Query(
        "",
        min_length=0
    )

):

    image_url = find_wikimedia_image(

        destination.strip(),

        state.strip(),

        district.strip()

    )

    if not image_url:

        return Response(
            content=b"",
            status_code=404
        )

    headers = {

        "User-Agent": (
            "AI-Hidden-Gem-Discovery/1.0 "
            "(educational travel recommendation project)"
        )

    }

    try:

        response = requests.get(

            image_url,

            headers=headers,

            timeout=20

        )

        if response.status_code != 200:

            print(
                f"Image source returned "
                f"{response.status_code}: "
                f"{image_url}"
            )

            return Response(
                content=b"",
                status_code=404
            )

        content_type = response.headers.get(
            "content-type",
            "image/jpeg"
        )

        if not content_type.startswith(
            "image/"
        ):

            content_type = "image/jpeg"

        return Response(

            content=response.content,

            media_type=content_type,

            headers={
                "Cache-Control":
                    "public, max-age=86400"
            }

        )

    except Exception as e:

        print(
            f"Image download failed for "
            f"'{destination}': {e}"
        )

        return Response(
            content=b"",
            status_code=404
        )


# Only fetch a source-linked Commons file for a known catalog identity.
# Cache decoded photographs locally; no name search or generated substitute.
PHOTO_FETCH_LIMIT = threading.BoundedSemaphore(4)

@app.get("/catalog-photo/{qid}")
def catalog_photo(qid: str):
    if not re.fullmatch(r"Q\d+", qid):
        raise HTTPException(status_code=404, detail="Unknown catalog identity")
    matches = df[df["ID"] == qid]
    if matches.empty:
        raise HTTPException(status_code=404, detail="Unknown catalog identity")
    cache = PHOTO_DIR / "real" / (qid + ".jpg")
    if cache.is_file():
        return FileResponse(cache, media_type="image/jpeg", headers={"Cache-Control":"public, max-age=86400"})
    url = str(matches.iloc[0]["Image URL"])
    from urllib.parse import urlsplit
    if urlsplit(url).hostname not in {"upload.wikimedia.org", "thumb.wikimedia.org"} or urlsplit(url).scheme != "https":
        raise HTTPException(status_code=502, detail="Unsupported source photo host")
    if not PHOTO_FETCH_LIMIT.acquire(timeout=10):
        raise HTTPException(status_code=503, detail="Photo service busy; retry shortly")
    try:
        if not cache.is_file():
            urls=list(dict.fromkeys([url,str(matches.iloc[0].get("Original Image URL", url))]))
            last_error=None
            for source_url in urls:
                if urlsplit(source_url).hostname not in {"upload.wikimedia.org", "thumb.wikimedia.org"} or urlsplit(source_url).scheme != "https":
                    continue
                try:
                    with requests.get(source_url, headers={"User-Agent":"HiddenGemCatalogPhotoCache/1.0 (educational project)"}, timeout=(5, 15), stream=True) as response:
                        response.raise_for_status()
                        raw=bytearray()
                        for chunk in response.iter_content(65536):
                            raw.extend(chunk)
                            if len(raw)>25000000:
                                raise ValueError("Photo exceeds the supported size")
                    break
                except (requests.RequestException,ValueError) as exc:
                    last_error=exc
            else:
                raise last_error or ValueError("No supported source photo URL")
            image=ImageOps.exif_transpose(Image.open(io.BytesIO(raw)))
            if image.width * image.height > 40000000:
                raise ValueError("Source photo exceeds decoded pixel limit")
            image.load()
            if image.width<400 or image.height<250:
                raise ValueError("Source photo is too small")
            image.thumbnail((960,960))
            cache.parent.mkdir(parents=True,exist_ok=True)
            # Unique temporary files prevent concurrent requests corrupting the cache.
            import tempfile
            with tempfile.NamedTemporaryFile(dir=cache.parent,suffix=".jpg",delete=False) as temporary:
                temp_path=Path(temporary.name)
            try:
                image.convert("RGB").save(temp_path,"JPEG",quality=80,optimize=True)
                os.replace(temp_path,cache)
            finally:
                temp_path.unlink(missing_ok=True)
        return FileResponse(cache,media_type="image/jpeg",headers={"Cache-Control":"public, max-age=86400"})
    except (requests.RequestException,ValueError,OSError) as exc:
        raise HTTPException(status_code=502,detail="Source photo temporarily unavailable; retry or open its Commons source") from exc
    finally:
        PHOTO_FETCH_LIMIT.release()

@app.get("/catalog/metadata")
def catalog_metadata():
    return {"count":len(df),"unique_source_ids":int(df.ID.nunique()),"states_and_uts":int(df.State.nunique()),"coordinates":"Source-provided references, not field-verified entrances","budget":{"status":"Planning assumptions, not observed prices","stay_per_night":[900,1200],"food_per_day":500,"local_transport_per_day":[400,600],"contingency_fraction":0.15,"round_trip_travel":"With a starting city: straight-line km × 1.3 × 2 × user allowance per km","excludes":["entry fees"],"cost_basis":"Allowances by attraction setting; accommodation uses days minus one nights"},"crowd_status":"Not measured; neutral contribution to ranking","season_status":"Not sourced; selected months are not checked for suitability","discovery_score":"Inverse Wikimedia sitelink percentile; not measured hidden-gem quality"}


# ============================================================
# DESTINATION IMAGE API
# ============================================================

@app.get("/destination-image")
def destination_image(

    destination: str = Query(
        "",
        min_length=0
    ),

    state: str = Query(
        "",
        min_length=0
    ),

    district: str = Query(
        "",
        min_length=0
    ),

    id: str = None,

    type: str = None,

    category: str = None,

    activity: str = None

):

    local_photo = local_catalog_photo(destination, state, district)
    if local_photo:
        return {"success": True, "image_url": local_photo, "source": "Local catalog photo; see photo credits", "destination": destination, "state": state, "district": district}

    row = catalog_record(destination, state, district)
    if row is not None:
        return {"success": True, "image_url": "/catalog-photo/" + str(row["ID"]), "source": row["Image Source URL"], "license": row["Image License"], "artist": row["Image Author"]}
    return {"success": False, "image_url": None, "source": None}


# ============================================================
# ROOT
# ============================================================

@app.get("/")
def root():

    return {

        "message":
            "AI Hidden Gem Discovery API",

        "status":
            "running",

        "version":
            "1.0"

    }


# ============================================================
# GET ALL DESTINATIONS
# ============================================================

@app.get("/trip/cities", dependencies=[Depends(get_current_user)])
def starting_cities():
    return {"results": cities(), "source": "GeoNames", "license": "CC BY 4.0"}


@app.get("/destinations", dependencies=[Depends(get_current_user)])
def get_destinations(

    limit: int = Query(
        20,
        ge=1,
        le=5000
    )

):

    result = remove_duplicate_destinations(df).head(limit).copy()

    return {

        "count":
            len(result),

        "results":
            dataframe_to_json(
                result
            )

    }


# ============================================================
# SEARCH DESTINATIONS
# ============================================================

@app.get("/destinations/search", dependencies=[Depends(get_current_user)])
def search_destinations(

    destination: str = None,

    state: str = None,

    district: str = None,

    category: str = None,

    destination_type: str = None,

    budget: float | None = Query(None, gt=0, allow_inf_nan=False),

    duration: int = Query(
        2,
        ge=1
    ),

    crowd_level: float | None = Query(None, ge=0, le=100, allow_inf_nan=False),

    season: str = None,

    activity: str = None,

    limit: int = Query(
        20,
        ge=1,
        le=5000
    )

):

    result = df.copy()

    if destination:

        result = result[
            result["Destination"]
            .str.lower()
            .str.contains(
                normalize(destination),
                na=False,
                regex=False
            )
        ]

    if state:

        result = result[
            result["State"]
            .str.lower()
            ==
            normalize(state)
        ]

    if district:

        result = result[
            result["District"]
            .str.lower()
            .str.contains(
                normalize(district),
                na=False,
                regex=False
            )
        ]

    if category:

        result = result[
            result["Category"]
            .str.lower()
            ==
            normalize(category)
        ]

    if destination_type:

        result = result[
            result["Type"]
            .str.lower()
            .str.contains(
                normalize(destination_type),
                na=False,
                regex=False
            )
        ]

    if budget is not None:

        result["Estimated Budget"] = result.apply(

            lambda row:
                calculate_budget(
                    row,
                    duration
                ),

            axis=1

        )

        result = result[
            result["Estimated Budget"]
            <= budget
        ]

    if crowd_level is not None:

        result = result[
            result["Crowd Level"]
            <= crowd_level
        ]

    if season:

        result = result[
            result["Best Season"].apply(

                lambda value:
                    season_matches(
                        value,
                        season
                    )

            )
        ]

    if activity:

        result = result[
            (result["Primary Activity"].str.lower().str.contains(normalize(activity), na=False, regex=False)
             | result["Type"].str.lower().eq(normalize(activity)))
        ]

    result = result.sort_values(

        by=[
            "Hidden Gem Score",
            "Recommendation Score"
        ],

        ascending=[
            False,
            False
        ]

    )

    result = remove_duplicate_destinations(
        result
    )

    result = result.head(
        limit
    )

    return {

        "count":
            len(result),

        "results":
            dataframe_to_json(
                result
            )

    }


# ============================================================
# RECOMMEND DESTINATIONS
# ============================================================

@app.get("/recommend", dependencies=[Depends(get_current_user)])
def recommend_destinations(

    budget: float = Query(
        ...,
        gt=0,
        allow_inf_nan=False
    ),

    duration: int = Query(
        2,
        ge=1
    ),

    interest: str = None,

    activity: str = None,

    destination_type: str = None,

    season: str = None,

    crowd_preference: Literal["low", "medium", "high"] = "low",

    origin_city: str = "",
    max_distance: float = Query(0, ge=0, le=20000, allow_inf_nan=False),
    travel_rate: float = Query(3, ge=0, le=100, allow_inf_nan=False),

    limit: int = Query(
        10,
        ge=1,
        le=100
    )

):

    try:
        city = find_city(origin_city)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    if max_distance > 0 and city is None:
        raise HTTPException(status_code=422, detail="Select a starting city to filter by distance.")
    result = plan_trip(df, duration, city, max_distance, travel_rate)

    result = result[
        result["Estimated Budget"]
        <= budget
    ].copy()

    def calculate_budget_score(
        estimated_budget
    ):

        estimated = safe_float(
            estimated_budget,
            0
        )

        if budget <= 0:
            return 50

        if estimated <= budget:

            difference = (
                budget
                -
                estimated
            )

            return min(
                100,
                80
                +
                (
                    difference
                    /
                    budget
                    *
                    20
                )
            )

        over_budget = (
            estimated
            -
            budget
        )

        penalty = (
            over_budget
            /
            budget
            *
            100
        )

        return max(
            0,
            100 - penalty
        )

    result["Budget Score"] = result[
        "Estimated Budget"
    ].apply(
        calculate_budget_score
    )

    if result.empty:
        return {
            "count": 0,
            "filters": {
                "budget": budget, "duration": duration,
                "interest": interest, "activity": activity,
                "destination_type": destination_type, "season": season,
                "crowd_preference": crowd_preference,
            },
            "results": [],
        }

    if (
        activity
        and
        normalize(activity)
        not in [
            "anything",
            "any"
        ]
    ):

        activity_value = normalize(activity)
        result = result[
            result["Primary Activity"].fillna("").astype(str).str.strip().str.lower().str.contains(activity_value, na=False, regex=False)
            | result["Type"].fillna("").astype(str).str.strip().str.lower().eq(activity_value)
        ].copy()

    if (
        destination_type
        and
        normalize(destination_type)
        not in [
            "surprise me",
            "anything",
            "any"
        ]
    ):

        destination_type_value = normalize(
            destination_type
        )

        result = result[
            result["Type"]
            .fillna("")
            .astype(str)
            .str.strip()
            .str.lower()
            .str.contains(
                destination_type_value,
                na=False,
                regex=False
            )
        ].copy()

    if result.empty:
        return {
            "count": 0,
            "filters": {
                "budget": budget, "duration": duration,
                "interest": interest, "activity": activity,
                "destination_type": destination_type, "season": season,
                "crowd_preference": crowd_preference,
            },
            "results": [],
        }

    if (
        season
        and
        normalize(season)
        not in [
            "any month",
            "anything",
            "any"
        ]
    ):

        result = result[
            result["Best Season"].apply(

                lambda value:
                    season_matches(
                        value,
                        season
                    )

            )
        ].copy()

    if result.empty:
        return {
            "count": 0,
            "filters": {
                "budget": budget, "duration": duration,
                "interest": interest, "activity": activity,
                "destination_type": destination_type, "season": season,
                "crowd_preference": crowd_preference,
            },
            "results": [],
        }

    if (
        interest
        and
        normalize(interest)
        not in [
            "anything",
            "any"
        ]
    ):

        interest_list = normalize_interest_list(
            interest
        )

        if interest_list:

            result["Matched Interests"] = result.apply(

                lambda row:
                    get_matched_interests(
                        row,
                        interest_list
                    ),

                axis=1

            )

            result["Preference Match Count"] = (
                result["Matched Interests"]
                .apply(len)
            )

            result = result[
                result[
                    "Preference Match Count"
                ] > 0
            ].copy()

    if (
        activity
        and
        normalize(activity)
        not in [
            "anything",
            "any"
        ]
    ):

        activity_interest = normalize_interest(
            activity
        )

        if activity_interest:

            result["Activity Match"] = result.apply(

                lambda row:

                    1

                    if activity_interest
                    in get_matched_interests(
                        row,
                        [activity_interest]
                    )

                    else 0,

                axis=1

            )

        else:

            result["Activity Match"] = 0

    else:

        result["Activity Match"] = 0

    result["Crowd Preference Score"] = result.apply(

        lambda row:

            calculate_crowd_score(

                row.get(
                    "Crowd Level",
                    50
                ),

                crowd_preference

            ),

        axis=1

    )

    if "Recommendation Score" not in result.columns:

        result["Recommendation Score"] = 0

    result["Recommendation Score"] = pd.to_numeric(

        result["Recommendation Score"],

        errors="coerce"

    ).fillna(0)

    result["Hidden Gem Score"] = pd.to_numeric(

        result["Hidden Gem Score"],

        errors="coerce"

    ).fillna(0)

    result["AI Score"] = result.apply(

        lambda row:

            calculate_ai_score(

                safe_float(
                    row.get(
                        "Budget Score",
                        50
                    ),
                    50
                ),

                safe_float(
                    row.get(
                        "Hidden Gem Score",
                        0
                    ),
                    0
                ),

                safe_float(
                    row.get(
                        "Crowd Preference Score",
                        50
                    ),
                    50
                ),

                safe_float(
                    row.get(
                        "Recommendation Score",
                        0
                    ),
                    0
                ),

                safe_float(
                    row.get(
                        "Activity Match",
                        0
                    ),
                    0
                ) * 100

            ),

        axis=1

    )

    if len(result) == 0:

        return {

            "count":
                0,

            "message":
                "No recommendations found for the selected preferences.",

            "results":
                []

        }

    result = result.sort_values(

        by=[
            "Activity Match",
            "AI Score",
            "Hidden Gem Score",
            "Recommendation Score"
        ],

        ascending=[
            False,
            False,
            False,
            False
        ]

    )

    result = remove_duplicate_destinations(
        result
    )

    result = result.head(
        limit
    )

    result = explain_matches(result, budget)

    return {

        "count":
            len(result),

        "filters": {

            "budget":
                budget,

            "duration":
                duration,

            "interest":
                interest,

            "activity":
                activity,

            "destination_type":
                destination_type,

            "season":
                season,

            "origin_city": origin_city,
            "max_distance": max_distance,
            "travel_rate": travel_rate,
            "crowd_preference":
                crowd_preference

        },

        "results":
            dataframe_to_json(
                result
            )

    }


# ============================================================
# PERSONALIZED RECOMMENDATIONS
# ============================================================

@app.get("/recommend/personalized")
def personalized_recommendations(

    current_user=Depends(
        get_current_user
    ),

    limit: int = Query(
        10,
        ge=1,
        le=100
    )

):

    user_id = current_user["id"]

    connection = get_db()

    cursor = connection.cursor()

    cursor.execute(
        """
        SELECT
            budget,
            duration,
            interests,
            distance,
            crowd_preference, origin_city, travel_rate
        FROM preferences
        WHERE user_id = ?
        """,
        (user_id,)
    )

    preference_row = cursor.fetchone()

    connection.close()

    if preference_row is None:

        return {

            "message":
                "Travel preferences not set yet",

            "results":
                []

        }

    saved_budget = safe_float(
        preference_row["budget"],
        0
    )

    saved_duration = safe_int(
        preference_row["duration"],
        2
    )

    saved_interests = (
        preference_row["interests"]
        or ""
    )

    saved_distance = safe_float(
        preference_row["distance"],
        0
    )

    saved_crowd_preference = (
        preference_row["crowd_preference"]
        or "low"
    )

    city = find_city(preference_row["origin_city"])
    travel_rate = preference_row["travel_rate"]
    result = plan_trip(df, saved_duration, city, saved_distance, travel_rate)
    result = result[result["Estimated Budget"] <= saved_budget].copy()
    if result.empty:
        return {"count": 0, "results": [], "message": "No destinations fit your saved budget and distance. Try a larger budget or radius."}

    def calculate_personal_budget_score(
        estimated_budget
    ):

        estimated = safe_float(
            estimated_budget,
            0
        )

        if saved_budget <= 0:
            return 50

        if estimated <= saved_budget:

            difference = (
                saved_budget
                -
                estimated
            )

            return min(
                100,
                80
                +
                (
                    difference
                    /
                    saved_budget
                    *
                    20
                )
            )

        over_budget = (
            estimated
            -
            saved_budget
        )

        penalty = (
            over_budget
            /
            saved_budget
            *
            100
        )

        return max(
            0,
            100 - penalty
        )

    result["Budget Score"] = result[
        "Estimated Budget"
    ].apply(
        calculate_personal_budget_score
    )

    interest_list = normalize_interest_list(
        saved_interests
    )

    if interest_list:

        result["Matched Interests"] = result.apply(

            lambda row:
                get_matched_interests(
                    row,
                    interest_list
                ),

            axis=1

        )

    else:

        result["Matched Interests"] = [
            []
            for _ in range(len(result))
        ]

    result["Preference Match Count"] = result[
        "Matched Interests"
    ].apply(len)

    if len(interest_list) > 0:

        result["Interest Match Score"] = (

            result[
                "Preference Match Count"
            ]

            /

            len(interest_list)

            *

            100

        )

    else:

        result["Interest Match Score"] = 50

    result["Hidden Gem Score"] = pd.to_numeric(

        result["Hidden Gem Score"],

        errors="coerce"

    ).fillna(0)

    if "Recommendation Score" not in result.columns:

        result["Recommendation Score"] = 0

    result["Recommendation Score"] = pd.to_numeric(

        result["Recommendation Score"],

        errors="coerce"

    ).fillna(0)

    result["Crowd Preference Score"] = result.apply(

        lambda row:

            calculate_crowd_score(

                row.get(
                    "Crowd Level",
                    50
                ),

                saved_crowd_preference

            ),

        axis=1

    )

    result["AI Score"] = result.apply(

        lambda row:

            calculate_ai_score(

                safe_float(
                    row.get(
                        "Budget Score",
                        0
                    ),
                    0
                ),

                safe_float(
                    row.get(
                        "Hidden Gem Score",
                        0
                    ),
                    0
                ),

                safe_float(
                    row.get(
                        "Crowd Preference Score",
                        0
                    ),
                    0
                ),

                safe_float(
                    row.get(
                        "Recommendation Score",
                        0
                    ),
                    0
                ),

                safe_float(
                    row.get(
                        "Interest Match Score",
                        0
                    ),
                    0
                )

            ),

        axis=1

    )

    result["Budget Status"] = result[
        "Estimated Budget"
    ].apply(

        lambda value:

            "Within Budget"

            if safe_float(value)
            <= saved_budget

            else "Above Budget"

    )

    def crowd_status(
        crowd_level
    ):

        crowd = safe_float(
            crowd_level,
            50
        )

        preference = normalize(
            saved_crowd_preference
        )

        if preference == "low":

            if crowd <= 20:
                return "Low Crowd"

            if crowd <= 40:
                return "Moderate Crowd"

            return "High Crowd"

        if preference == "high":

            if crowd >= 60:
                return "High Crowd"

            return "Lower Crowd"

        return "Moderate Crowd"

    result["Crowd Status"] = result[
        "Crowd Level"
    ].apply(
        crowd_status
    )

    result = result.sort_values(

        by=[
            "AI Score",
            "Preference Match Count",
            "Budget Score",
            "Hidden Gem Score",
            "Recommendation Score"
        ],

        ascending=[
            False,
            False,
            False,
            False,
            False
        ]

    )

    result = remove_duplicate_destinations(
        result
    )

    result = result.head(
        limit
    )

    result = explain_matches(result, saved_budget)

    return {

        "user": {

            "id":
                current_user["id"],

            "name":
                current_user["name"],

            "email":
                current_user["email"]

        },

        "saved_preferences": {
            "origin_city": preference_row["origin_city"],
            "travel_rate": travel_rate,

            "budget":
                saved_budget,

            "duration":
                saved_duration,

            "interests":
                saved_interests,

            "distance":
                saved_distance,

            "crowd_preference":
                saved_crowd_preference

        },

        "recommendation_model": {

            "budget":
                "20%",

            "hidden_gem":
                "25%",

            "crowd_preference":
                "20%",

            "dataset_recommendation":
                "20%",

            "interest_match":
                "15%"

        },

        "distance_note":
            "Distances use a straight-line radius from the selected city." if city else "Choose a starting city to apply your saved distance and include return travel.",

        "count":
            len(result),

        "results":
            dataframe_to_json(
                result
            )

    }


# ============================================================
# COMMUNITY PLACE MODEL
# ============================================================

class ContributedPlace(BaseModel):

    model_config = ConfigDict(str_strip_whitespace=True, allow_inf_nan=False)

    destination: str = Field(min_length=1, max_length=200)
    state: str = Field(min_length=1, max_length=200)
    district: str = Field(min_length=1, max_length=200)
    place_type: str = Field(min_length=1, max_length=200)
    category: str = Field(min_length=1, max_length=200)
    primary_activity: str = Field(min_length=1, max_length=200)
    best_season: str = Field(min_length=1, max_length=200)
    description: str = Field(min_length=1, max_length=4000)
    estimated_budget: float = Field(default=0, ge=0)
    contributor_name: str = "Community"
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)


# ============================================================
# CONTRIBUTE A PLACE
# ============================================================

@app.post("/community/places")
def contribute_place(
    place: ContributedPlace,
    current_user=Depends(get_current_user)
):

    if not (-90 <= place.latitude <= 90 and -180 <= place.longitude <= 180):
        raise HTTPException(status_code=422, detail="Enter valid latitude and longitude.")

    destination = place.destination.strip()
    state = place.state.strip()
    district = place.district.strip()

    if not destination:

        return {
            "success": False,
            "message":
                "Destination name is required."
        }

    if not state:

        return {
            "success": False,
            "message":
                "State is required."
        }

    if not district:

        return {
            "success": False,
            "message":
                "District is required."
        }

    connection = sqlite3.connect(
        COMMUNITY_DB_PATH
    )

    cursor = connection.cursor()

    connection.execute("BEGIN IMMEDIATE")

    cursor.execute(
        """
        SELECT id
        FROM contributed_places
        WHERE LOWER(destination) = LOWER(?)
        AND LOWER(state) = LOWER(?)
        AND LOWER(district) = LOWER(?)
        """,
        (
            destination,
            state,
            district
        )
    )

    existing = cursor.fetchone()

    if existing:

        connection.close()

        return {

            "success": False,

            "message":
                "This place has already been contributed."

        }

    cursor.execute(
        """
        INSERT INTO contributed_places (
            destination,
            state,
            district,
            place_type,
            category,
            primary_activity,
            best_season,
            description,
            estimated_budget,
            hidden_gem_score,
            crowd_level,
            popularity_score,
            recommendation_score,
            contributor_name, latitude, longitude, contributor_user_id
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            destination,
            state,
            district,
            place.place_type.strip(),
            place.category.strip(),
            place.primary_activity.strip(),
            place.best_season.strip(),
            place.description.strip(),
            max(
                0,
                float(place.estimated_budget)
            ),
            85,
            25,
            10,
            80,
            current_user["name"],
            place.latitude,
            place.longitude,
            current_user["id"]
        )
    )

    connection.commit()

    new_id = cursor.lastrowid

    connection.close()

    return {

        "success": True,

        "message":
            "Place successfully contributed to the community.",

        "id":
            new_id

    }


# ============================================================
# GET COMMUNITY PLACES
# ============================================================

@app.get("/community/places")
def get_community_places(

    limit: int = Query(
        50,
        ge=1,
        le=500
    )

):

    connection = sqlite3.connect(
        COMMUNITY_DB_PATH
    )

    connection.row_factory = sqlite3.Row

    cursor = connection.cursor()

    cursor.execute(
        """
        SELECT
            id,
            destination,
            state,
            district,
            place_type,
            category,
            primary_activity,
            best_season,
            description,
            estimated_budget,
            hidden_gem_score,
            crowd_level,
            popularity_score,
            recommendation_score,
            contributor_name,
            created_at, latitude, longitude
        FROM contributed_places
        WHERE approval_status = 'APPROVED'
        ORDER BY id DESC
        LIMIT ?
        """,
        (limit,)
    )

    rows = cursor.fetchall()

    connection.close()

    results = []

    for row in rows:

        results.append({

            "ID":
                f"community-{row['id']}",

            "location_status": (
                "VERIFIED"
                if row["latitude"] is not None and row["longitude"] is not None
                else "UNVERIFIED"
            ),
            "latitude": row["latitude"],
            "longitude": row["longitude"],

            "Destination":
                row["destination"],

            "State":
                row["state"],

            "District":
                row["district"],

            "Type":
                row["place_type"],

            "Category":
                row["category"],

            "Primary Activity":
                row["primary_activity"],

            "Best Season":
                row["best_season"],

            "Description":
                row["description"],

            "Estimated Budget":
                row["estimated_budget"],

            "2-Day Budget":
                row["estimated_budget"],

            "3-Day Budget":
                row["estimated_budget"] * 1.45,

            "4-Day Budget":
                row["estimated_budget"] * 1.85,

            "Hidden Gem Score":
                row["hidden_gem_score"],

            "Crowd Level":
                row["crowd_level"],

            "Popularity Score":
                row["popularity_score"],

            "Recommendation Score":
                row["recommendation_score"],

            "Contributor":
                row["contributor_name"],

            "Created At":
                row["created_at"]

        })

    return {

        "count":
            len(results),

        "results":
            results

    }


# ============================================================
# COMMUNITY SEARCH
# ============================================================

@app.get("/community/places/search")
def search_community_places(

    query: str,

    limit: int = Query(
        20,
        ge=1,
        le=100
    )

):

    search = normalize(
        query
    )

    connection = sqlite3.connect(
        COMMUNITY_DB_PATH
    )

    connection.row_factory = sqlite3.Row

    cursor = connection.cursor()

    pattern = f"%{search}%"

    cursor.execute(
        """
        SELECT
            id,
            destination,
            state,
            district,
            place_type,
            category,
            primary_activity,
            best_season,
            description,
            estimated_budget,
            hidden_gem_score,
            crowd_level,
            popularity_score,
            recommendation_score,
            contributor_name,
            created_at, latitude, longitude
        FROM contributed_places
        WHERE approval_status = 'APPROVED'
        AND (
            LOWER(destination) LIKE ?
            OR LOWER(state) LIKE ?
            OR LOWER(district) LIKE ?
            OR LOWER(category) LIKE ?
            OR LOWER(place_type) LIKE ?
        )
        ORDER BY id DESC
        LIMIT ?
        """,
        (
            pattern,
            pattern,
            pattern,
            pattern,
            pattern,
            limit
        )
    )

    rows = cursor.fetchall()

    connection.close()

    results = []

    for row in rows:

        results.append({

            "ID":
                f"community-{row['id']}",

            "location_status": (
                "VERIFIED"
                if row["latitude"] is not None and row["longitude"] is not None
                else "UNVERIFIED"
            ),
            "latitude": row["latitude"],
            "longitude": row["longitude"],

            "Destination":
                row["destination"],

            "State":
                row["state"],

            "District":
                row["district"],

            "Type":
                row["place_type"],

            "Category":
                row["category"],

            "Primary Activity":
                row["primary_activity"],

            "Best Season":
                row["best_season"],

            "Description":
                row["description"],

            "Estimated Budget":
                row["estimated_budget"],

            "2-Day Budget":
                row["estimated_budget"],

            "3-Day Budget":
                row["estimated_budget"] * 1.45,

            "4-Day Budget":
                row["estimated_budget"] * 1.85,

            "Hidden Gem Score":
                row["hidden_gem_score"],

            "Crowd Level":
                row["crowd_level"],

            "Popularity Score":
                row["popularity_score"],

            "Recommendation Score":
                row["recommendation_score"],

            "Contributor":
                row["contributor_name"],

            "Created At":
                row["created_at"]

        })

    return {

        "count":
            len(results),

        "results":
            results

    }


# ============================================================
# STARTUP INFORMATION
# ============================================================

print(
    "=================================================="
)

print(
    "AI Hidden Gem Discovery API"
)

print(
    f"Dataset loaded: {len(df)} destinations"
)

print(
    f"Community database: {COMMUNITY_DB_PATH}"
)

print(
    "API ready"
)

print(
    "=================================================="
)