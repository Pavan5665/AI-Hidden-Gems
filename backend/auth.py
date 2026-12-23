from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm
from pydantic import BaseModel, Field, EmailStr, ConfigDict, field_validator, model_validator
from jose import JWTError, jwt
from passlib.context import CryptContext
from datetime import datetime, timedelta, timezone
import os
from pathlib import Path
import sqlite3
from trip_planning import find_city


# ============================================================
# ROUTER
# ============================================================

router = APIRouter(
    prefix="/auth",
    tags=["Authentication"]
)


# ============================================================
# CONFIGURATION
# ============================================================

from settings import DATA_DIR
DATABASE = DATA_DIR / "users.db"

# Keep the signing secret stable across terminal sessions; never ship it in a ZIP.
from settings import load_local_secret
SECRET_KEY = os.environ.get("JWT_SECRET_KEY") or load_local_secret()
if len(SECRET_KEY.encode("utf-8")) < 32:
    raise RuntimeError("Set JWT_SECRET_KEY to a random secret of at least 32 bytes.")

ALGORITHM = "HS256"

ACCESS_TOKEN_EXPIRE_MINUTES = 60 * 24


# ============================================================
# PASSWORD HASHING
# ============================================================

pwd_context = CryptContext(
    schemes=["bcrypt"],
    deprecated="auto"
)


# ============================================================
# OAUTH2
# ============================================================

oauth2_scheme = OAuth2PasswordBearer(
    tokenUrl="/auth/login"
)


# ============================================================
# DATABASE CONNECTION
# ============================================================

def get_db():
    conn = sqlite3.connect(DATABASE, timeout=10)
    conn.execute("PRAGMA foreign_keys = ON")
    conn.row_factory = sqlite3.Row
    return conn


# ============================================================
# CREATE DATABASE TABLES
# ============================================================

def create_tables():

    conn = get_db()
    cursor = conn.cursor()

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            email TEXT UNIQUE NOT NULL,
            password TEXT NOT NULL,
            created_at TEXT NOT NULL,
            role TEXT NOT NULL DEFAULT 'user'
        )
    """)

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS preferences (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER UNIQUE NOT NULL,
            budget REAL NOT NULL,
            duration INTEGER NOT NULL,
            interests TEXT NOT NULL,
            distance REAL NOT NULL,
            crowd_preference TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            FOREIGN KEY (user_id) REFERENCES users(id)
        )
    """)

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS user_activity (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL REFERENCES users(id),
            event_id TEXT NOT NULL,
            action TEXT NOT NULL,
            details TEXT NOT NULL,
            created_at TEXT NOT NULL,
            UNIQUE(user_id, event_id)
        )
    """)
    cursor.execute("CREATE INDEX IF NOT EXISTS activity_user_id ON user_activity(user_id, id)")
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS notification_reads (
            user_id INTEGER PRIMARY KEY REFERENCES users(id),
            last_submission_id INTEGER NOT NULL DEFAULT 0
        )
    """)

    # Existing installations predate the administrator role.
    # Migrate in place without overwriting current users or their roles.
    columns = {row[1] for row in cursor.execute("PRAGMA table_info(users)")}
    if "role" not in columns:
        cursor.execute(
            "ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user'"
        )

    preference_columns = {row[1] for row in cursor.execute("PRAGMA table_info(preferences)")}
    for name, definition in {
        "origin_city": "TEXT NOT NULL DEFAULT ''",
        "travel_rate": "REAL NOT NULL DEFAULT 3",
    }.items():
        if name not in preference_columns:
            cursor.execute(f"ALTER TABLE preferences ADD COLUMN {name} {definition}")

    conn.commit()
    conn.close()


create_tables()


# ============================================================
# PYDANTIC MODELS
# ============================================================

class RegisterRequest(BaseModel):

    name: str = Field(
        min_length=2,
        max_length=100
    )

    email: EmailStr

    @field_validator("name", "email", mode="before")
    @classmethod
    def clean_identity(cls, value):
        return value.strip().lower() if isinstance(value, str) and "@" in value else value.strip() if isinstance(value, str) else value

    password: str = Field(
        min_length=6,
        max_length=72
    )


class UserResponse(BaseModel):

    id: int
    name: str
    email: str


class RegisterResponse(BaseModel):

    message: str
    user: UserResponse


class LoginResponse(BaseModel):

    access_token: str
    token_type: str


class MeResponse(BaseModel):

    id: int
    name: str
    email: str
    role: str


class PreferenceRequest(BaseModel):

    model_config = ConfigDict(allow_inf_nan=False)

    @field_validator("interests")
    @classmethod
    def meaningful_interests(cls, value):
        value = value.strip()
        if not value or not any(x.strip() for x in value.split(",")):
            raise ValueError("Select at least one interest")
        return value

    budget: float = Field(
        gt=0
    )

    duration: int = Field(
        ge=1
    )

    interests: str = Field(
        min_length=1
    )

    distance: float = Field(
        ge=0, le=20000
    )

    crowd_preference: str
    origin_city: str = ""
    travel_rate: float = Field(default=3, ge=0, le=100)

    @model_validator(mode="after")
    def valid_trip_origin(self):
        city = find_city(self.origin_city)
        if self.distance > 0 and city is None:
            raise ValueError("Select a starting city to filter by distance.")
        return self


class PreferenceResponse(BaseModel):

    budget: float
    duration: int
    interests: str
    distance: float
    crowd_preference: str
    updated_at: str
    origin_city: str = ""
    travel_rate: float = 3


class UpdatePreferenceResponse(BaseModel):

    message: str
    preferences: PreferenceResponse


class GetPreferenceResponse(BaseModel):

    message: str
    preferences: PreferenceResponse | None


# ============================================================
# PASSWORD FUNCTIONS
# ============================================================

def hash_password(password: str) -> str:

    password_bytes = password.encode("utf-8")

    if len(password_bytes) > 72:
        raise HTTPException(
            status_code=400,
            detail="Password must not exceed 72 bytes"
        )

    return pwd_context.hash(password)


def verify_password(
    plain_password: str,
    hashed_password: str
) -> bool:

    # bcrypt rejects passwords exceeding 72 UTF-8 bytes; invalid login
    # attempts should return HTTP 401 rather than an internal server error.
    if len(plain_password.encode("utf-8")) > 72:
        return False

    try:
        return pwd_context.verify(plain_password, hashed_password)
    except (ValueError, TypeError):
        return False


# ============================================================
# JWT FUNCTION
# ============================================================

def create_access_token(
    data: dict,
    expires_delta: timedelta | None = None
):

    to_encode = data.copy()

    if expires_delta:

        expire = datetime.now(timezone.utc) + expires_delta

    else:

        expire = datetime.now(timezone.utc) + timedelta(
            minutes=15
        )

    to_encode.update({
        "exp": expire
    })

    return jwt.encode(
        to_encode,
        SECRET_KEY,
        algorithm=ALGORITHM
    )


# ============================================================
# GET CURRENT USER
# ============================================================

def get_current_user(
    token: str = Depends(oauth2_scheme)
):

    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={
            "WWW-Authenticate": "Bearer"
        }
    )

    try:

        payload = jwt.decode(
            token,
            SECRET_KEY,
            algorithms=[ALGORITHM]
        )

        user_id = payload.get("sub")

        if user_id is None:
            raise credentials_exception

    except JWTError:

        raise credentials_exception

    try:
        user_id = int(user_id)
    except (TypeError, ValueError, OverflowError):
        raise credentials_exception

    conn = get_db()

    cursor = conn.cursor()

    cursor.execute(
        """
        SELECT id, name, email, role
        FROM users
        WHERE id = ?
        """,
        (user_id,)
    )

    user = cursor.fetchone()

    conn.close()

    if user is None:
        raise credentials_exception

    return user


# ============================================================


# ============================================================
# ADMIN AUTHORIZATION
# ============================================================

def get_current_admin(
    current_user=Depends(get_current_user)
):
    if current_user["role"] != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrator access required"
        )

    return current_user

# REGISTER
# ============================================================

@router.post(
    "/register",
    response_model=RegisterResponse
)
def register(
    request: RegisterRequest
):

    # Hash before opening a database transaction; invalid passwords cannot leak a connection.
    hashed_password = hash_password(request.password)
    created_at = datetime.now(timezone.utc).isoformat()
    conn = get_db()
    try:
        conn.execute("BEGIN IMMEDIATE")
        existing = conn.execute("SELECT id FROM users WHERE LOWER(TRIM(email))=LOWER(TRIM(?))", (str(request.email),)).fetchone()
        if existing:
            raise HTTPException(status_code=400, detail="Email already registered")
        cursor = conn.execute("INSERT INTO users(name,email,password,created_at) VALUES(?,?,?,?)", (request.name,str(request.email),hashed_password,created_at))
        user_id = cursor.lastrowid
        conn.commit()
    except sqlite3.IntegrityError:
        conn.rollback()
        raise HTTPException(status_code=409, detail="Email already registered")
    finally:
        conn.close()
    return {"message": "User registered successfully", "user": {"id": user_id, "name": request.name, "email": str(request.email)}}


# ============================================================
# LOGIN
# ============================================================

@router.post(
    "/login",
    response_model=LoginResponse
)
def login(
    form_data: OAuth2PasswordRequestForm = Depends()
):

    conn = get_db()

    cursor = conn.cursor()

    cursor.execute(
        """
        SELECT *
        FROM users
        WHERE LOWER(TRIM(email)) = LOWER(TRIM(?))
        """,
        (form_data.username,)
    )

    user = cursor.fetchone()

    conn.close()

    if user is None:

        raise HTTPException(
            status_code=401,
            detail="Invalid email or password",
            headers={
                "WWW-Authenticate": "Bearer"
            }
        )

    # Verify password

    if not verify_password(
        form_data.password,
        user["password"]
    ):

        raise HTTPException(
            status_code=401,
            detail="Invalid email or password",
            headers={
                "WWW-Authenticate": "Bearer"
            }
        )

    # Create JWT token

    access_token_expires = timedelta(
        minutes=ACCESS_TOKEN_EXPIRE_MINUTES
    )

    access_token = create_access_token(
        data={
            "sub": str(user["id"])
        },
        expires_delta=access_token_expires
    )

    return {
        "access_token": access_token,
        "token_type": "bearer"
    }


# ============================================================
# GET CURRENT USER
# ============================================================

@router.get(
    "/me",
    response_model=MeResponse
)
def get_me(
    current_user = Depends(get_current_user)
):

    return {
        "id": current_user["id"],
        "name": current_user["name"],
        "email": current_user["email"],
        "role": current_user["role"]
    }


# ============================================================
# UPDATE TRAVEL PREFERENCES
# ============================================================

@router.put(
    "/preferences/me",
    response_model=UpdatePreferenceResponse
)
def update_preferences(
    request: PreferenceRequest,
    current_user = Depends(get_current_user)
):

    crowd = request.crowd_preference.lower().strip()

    # Validate crowd preference

    if crowd not in ["low", "medium", "high"]:

        raise HTTPException(
            status_code=400,
            detail="crowd_preference must be low, medium, or high"
        )

    conn = get_db()

    cursor = conn.cursor()

    updated_at = datetime.now(timezone.utc).isoformat()

    # Check existing preferences

    cursor.execute(
        """
        SELECT id
        FROM preferences
        WHERE user_id = ?
        """,
        (current_user["id"],)
    )

    existing = cursor.fetchone()

    if existing:

        # Update existing preferences

        cursor.execute(
            """
            UPDATE preferences
            SET
                budget = ?,
                duration = ?,
                interests = ?,
                distance = ?,
                crowd_preference = ?,
                updated_at = ?,
                origin_city = ?,
                travel_rate = ?
            WHERE user_id = ?
            """,
            (
                request.budget,
                request.duration,
                request.interests,
                request.distance,
                crowd,
                updated_at,
                request.origin_city,
                request.travel_rate,
                current_user["id"]
            )
        )

    else:

        # Create new preferences

        cursor.execute(
            """
            INSERT INTO preferences
            (
                user_id,
                budget,
                duration,
                interests,
                distance,
                crowd_preference,
                updated_at, origin_city, travel_rate
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                current_user["id"],
                request.budget,
                request.duration,
                request.interests,
                request.distance,
                crowd,
                updated_at,
                request.origin_city,
                request.travel_rate
            )
        )

    conn.commit()

    conn.close()

    return {
        "message": "Travel preferences updated successfully",
        "preferences": {
            "budget": request.budget,
            "duration": request.duration,
            "interests": request.interests,
            "distance": request.distance,
            "crowd_preference": crowd,
            "origin_city": request.origin_city,
            "travel_rate": request.travel_rate,
            "updated_at": updated_at
        }
    }


# ============================================================
# GET TRAVEL PREFERENCES
# ============================================================

@router.get(
    "/preferences/me",
    response_model=GetPreferenceResponse
)
def get_preferences(
    current_user = Depends(get_current_user)
):

    conn = get_db()

    cursor = conn.cursor()

    cursor.execute(
        """
        SELECT
            budget,
            duration,
            interests,
            distance,
            crowd_preference,
            updated_at, origin_city, travel_rate
        FROM preferences
        WHERE user_id = ?
        """,
        (current_user["id"],)
    )

    preference = cursor.fetchone()

    conn.close()

    if preference is None:

        return {
            "message": "Travel preferences not set yet",
            "preferences": None
        }

    return {
        "message": "Travel preferences retrieved successfully",
        "preferences": {
            "budget": preference["budget"],
            "duration": preference["duration"],
            "interests": preference["interests"],
            "distance": preference["distance"],
            "crowd_preference": preference["crowd_preference"],
            "origin_city": preference["origin_city"],
            "travel_rate": preference["travel_rate"],
            "updated_at": preference["updated_at"]
        }
    }
