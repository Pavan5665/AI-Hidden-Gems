"use client";

import {
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { useRouter } from "next/navigation";
import Link from "next/link";

import { ACCESS_TOKEN_KEY, API_URL, authenticatedFetch, apiErrorMessage } from "./api-config";
import SubmissionNotifications from "./components/SubmissionNotifications";
import DestinationMap from "./components/DestinationMap";
import catalogPhotos from "../public/destinations/catalog-photos.json";

// Preserve the original approved hero photograph, bundled for offline use.
const HERO_IMAGE = "/destinations/hero-original.jpg";
const HERO_IMAGE_FALLBACK = "/destinations/kodaikanal.jpg";
type Destination = {
  ID: number | string;
  photo_cached?: boolean;
  latitude?: number | null;
  longitude?: number | null;
  has_coordinates?: boolean;
  location_status?: string;
  location_address?: string | null;
  Destination: string;
  State: string;
  District: string;
  Type: string;
  Category: string;
  "Primary Activity": string;
  "Crowd Level"?: number;
  "Hidden Gem Score"?: number;
  "Popularity Score"?: number;
  "AI Score"?: number;
  Budget?: number;
  "Estimated Budget"?: number;
  "2-Day Budget"?: number;
  "3-Day Budget"?: number;
  "4-Day Budget"?: number;
  Description?: string;
  "Image URL"?: string;
  "Image Source URL"?: string;
  "Image Author"?: string;
  "Image License"?: string;
  "Image License URL"?: string;
  "Source URL"?: string;
  "Source Type"?: string;
  "Budget Basis"?: string;
  "Budget Status"?: string;
  "Administrative Area"?: string;
  Contributor?: string;
  "Trip Days"?: number;
  "Distance km"?: number | null;
  "Origin City"?: string;
  "Match Reasons"?: string[];
  "Stay Per Night"?: number;
  "Food Per Day"?: number;
  "Local Transport Per Day"?: number;
  "Budget Breakdown"?: {
    accommodation: number; food: number; local_transport: number;
    round_trip_travel: number; contingency: number; total: number;
  };
};

const imageCache = new Map<string, string | null>();
const pendingImages = new Map<string, Promise<string | null>>();

function requestDestinationImage(key: string, endpoint: string) {
  const existing = pendingImages.get(key);
  if (existing) return existing;
  const request = fetch(endpoint, { signal: AbortSignal.timeout(60000) })
    .then(async (response) => {
      if (!response.ok) throw new Error("Image service unavailable");
      const data = await response.json();
      const url = typeof data.image_url === "string"
        ? new URL(data.image_url, API_URL + "/").href
        : null;
      if (url) imageCache.set(key, url);
      return url;
    })
    .finally(() => pendingImages.delete(key));
  pendingImages.set(key, request);
  return request;
}

const destinationImages: Record<string, string> = {
  "kodaikanal": "/destinations/kodaikanal.jpg",
  "paradise beach": "/destinations/paradise.jpg",
  "lambasingi": "/destinations/lambasingi.jpg",
  "hundru falls": "/destinations/hundru.jpg",
  "chitrakote": "/destinations/chitrakote.jpg",
  "chitrakote falls": "/destinations/chitrakote.jpg",
  "majuli": "/destinations/majuli.jpg",
  "talpona beach": "/destinations/talpona.jpg",
};

function getImage(destination: string) {
  const name = destination.replace(/ (Adventure Route|Discovery Zone|Explorer Route|Nature Circuit|Scenic Route|Travel Point|Weekend Escape|Circuit|Trail)$/i, "").trim().toLowerCase();
  return (catalogPhotos as Record<string, string>)[name] || destinationImages[name];
}

function destinationKey(destination: Destination) {
  const name = destination.Destination
    .replace(/ (Adventure Route|Discovery Zone|Explorer Route|Nature Circuit|Scenic Route|Travel Point|Weekend Escape|Circuit|Trail)$/i, "")
    .trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ");
  return [name, destination.State.trim().toLowerCase()].join("|");
}

function uniquePlaces(places: Destination[], excluded: Destination[] = []) {
  const seen = new Set(excluded.map(destinationKey));
  return places.filter((place) => {
    const key = destinationKey(place);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function scoreValue(value: number | undefined, fallback: number) {
  return typeof value === "number" ? value : fallback;
}

function hasMapPin(place: Destination): place is Destination & { latitude: number; longitude: number } {
  return ["VERIFIED", "SOURCE_REFERENCE"].includes(place.location_status || "") &&
    typeof place.latitude === "number" && Math.abs(place.latitude) <= 90 &&
    typeof place.longitude === "number" && Math.abs(place.longitude) <= 180;
}

function nearbyPopularPlaces(catalog: Destination[], picks: Destination[]) {
  const anchors = picks.filter(hasMapPin);
  if (!anchors.length) return [];

  const radians = Math.PI / 180;
  const candidates = catalog.filter(place => scoreValue(place["Popularity Score"], 0) >= 75);
  const matches = uniquePlaces(candidates, picks).filter(hasMapPin).flatMap(place => {
    let nearest = anchors[0];
    let distance = Infinity;
    for (const pick of anchors) {
      const latitudeGap = (pick.latitude - place.latitude) * radians;
      const longitudeGap = (pick.longitude - place.longitude) * radians;
      const arc = Math.sin(latitudeGap / 2) ** 2 +
        Math.cos(place.latitude * radians) * Math.cos(pick.latitude * radians) *
        Math.sin(longitudeGap / 2) ** 2;
      const km = 6371 * 2 * Math.asin(Math.sqrt(Math.min(1, arc)));
      if (km < distance) {
        nearest = pick;
        distance = km;
      }
    }
    return distance <= 50 ? [{ place, nearest, distance }] : [];
  });
  return matches.sort((a, b) => a.distance - b.distance).slice(0, 6);
}

function tripBudget(destination: Destination, days: number) {
  if (destination["Trip Days"] && typeof destination["Estimated Budget"] === "number") {
    return Math.round(destination["Estimated Budget"]).toLocaleString("en-IN");
  }
  if (!Number.isSafeInteger(days) || days < 1) return "—";
  if (typeof destination["Stay Per Night"] === "number") {
    const subtotal = destination["Stay Per Night"] * Math.max(0, days - 1) +
      ((destination["Food Per Day"] || 0) + (destination["Local Transport Per Day"] || 0)) * days;
    return Math.round(subtotal * 1.15).toLocaleString("en-IN");
  }
  const rates = [
    { days: 2, amount: destination["2-Day Budget"] },
    { days: 3, amount: destination["3-Day Budget"] },
    { days: 4, amount: destination["4-Day Budget"] },
  ].filter((rate) => typeof rate.amount === "number" && Number.isFinite(rate.amount) && rate.amount > 0);
  const rate = rates.find((rate) => rate.days === days) || (days === 1 ? rates.find((rate) => rate.days === 2) : undefined) || rates.at(-1);
  if (!rate) return "—";
  return Math.round(rate.amount! * days / rate.days).toLocaleString("en-IN");
}

function DestinationImage({
  destination,
  large = false,
  dark = false,
}: {
  destination: Destination;
  large?: boolean;
  dark?: boolean;
}) {
  const { ID: imageId, Destination: imageName, State: imageState, District: imageDistrict, Type: imageType, Category: imageCategory, "Primary Activity": imageActivity } = destination;
  const cacheKey = [
    imageName,
    destination.State,
    destination.District,
  ].join("|");

  const staticImage = (catalogPhotos as Record<string,string>)[String(destination.ID)] || (destination["Source URL"] ? `${API_URL}/catalog-photo/${destination.ID}` : undefined) || getImage(destination.Destination) || (
    /\bjibhi\b/i.test(destination.Destination)
      ? "/destinations/jibhi.jpg"
      : /\bkodaikanal\b/i.test(destination.Destination)
        ? "/destinations/kodaikanal.jpg"
        : undefined
  );
  const cachedImage = imageCache.get(cacheKey);

  const [image, setImage] = useState<string | null>(
    staticImage || cachedImage || null
  );

  const [loading, setLoading] = useState(
    !staticImage && !imageCache.has(cacheKey)
  );

  const [imageError, setImageError] = useState(false);
  const [retryImage, setRetryImage] = useState(0);

  useEffect(() => {
    if (staticImage || imageCache.has(cacheKey)) return;

    let active = true;
    const params = new URLSearchParams({
      id: String(imageId),
      destination: imageName,
      state: imageState,
      district: imageDistrict,
      type: imageType,
      category: imageCategory,
      activity: imageActivity,
    });

    const imageEndpoint =
      `${API_URL}/destination-image?${params.toString()}`;

    Promise.resolve().then(() => {
      if (!active) return null;
      setLoading(true);
      setImageError(false);
      return requestDestinationImage(cacheKey, imageEndpoint);
    })
      .then((url) => {
        if (active) {
          setImage(url);
          setImageError(!url);
        }
      })
      .catch(() => {
        if (active) {
          setImage(null);
          setImageError(true);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [
    retryImage,
    staticImage,
    cacheKey,
    imageId,
    imageName,
    imageState,
    imageDistrict,
    imageType,
    imageCategory,
    imageActivity,
  ]);

  if (loading) {
    return (
      <div
        className={`relative ${
          large ? "h-[360px]" : "h-64"
        } overflow-hidden ${
          dark
            ? "bg-[#284632]"
            : "bg-gradient-to-br from-[#dcecc0] via-[#cbd8bd] to-[#f0e6d5]"
        }`}
      >
        <div className="absolute inset-0 animate-pulse bg-white/10" />

        <div className="absolute right-5 top-20">
          <span
            className={`rounded-full px-3 py-1 text-[8px] font-black uppercase tracking-[0.14em] ${
              dark
                ? "bg-white/10 text-white/50"
                : "bg-white/70 text-[#526452]"
            }`}
          >
            Loading destination image...
          </span>
        </div>
      </div>
    );
  }

  if (!image || imageError) {
    return (
      <div className="relative">
        <ImageFallback large={large} dark={dark} />
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            imageCache.delete(cacheKey);
            setImage(staticImage || null);
            setImageError(false);
            setLoading(!staticImage);
            setRetryImage((attempt) => attempt + 1);
          }}
          className="absolute left-4 top-20 z-10 rounded-full bg-white/90 px-3 py-2 text-xs font-semibold text-[#173026]"
        >
          Retry photo
        </button>
      </div>
    );
  }

  return (
    <div
      className={`relative ${
        large ? "h-[360px]" : "h-64"
      } overflow-hidden bg-black/10`}
    >
      <img
        src={image}
        alt={destination.Destination}
        className="image-zoom h-full w-full object-cover"
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => {
          imageCache.delete(cacheKey);
          setImage(null);
          setImageError(true);
        }}
      />

      <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent" />

      <div className="absolute right-5 top-20">
        <span className="rounded-full bg-white/85 px-3 py-1 text-[8px] font-black uppercase tracking-[0.14em] text-[#1d3525]">
          {destination["Source URL"] ? "Source-linked photo" : /talpona/i.test(destination.Destination) ? "Talpona jetty · nearby view" : "Destination photo"}
          {(destination["Image Source URL"] || getImage(destination.Destination)) && (
            <a href={destination["Image Source URL"] || "/destinations/photo-credits.html"} target="_blank" rel="noreferrer"
              onClick={(event) => event.stopPropagation()} className="ml-2 underline">
              Credits
            </a>
          )}
        </span>
      </div>
    </div>
  );
}

function ImageFallback({
  large = false,
  dark = false,
}: {
  large?: boolean;
  dark?: boolean;
}) {
  return (
    <div
      className={`relative ${
        large ? "h-[360px]" : "h-64"
      } overflow-hidden ${
        dark
          ? "bg-[#284632]"
          : "bg-gradient-to-br from-[#dcecc0] via-[#cbd8bd] to-[#f0e6d5]"
      }`}
    >
      <div className="absolute inset-0 flex items-center justify-center">
        <div className="text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-white/30 text-3xl">
            🌿
          </div>

          <p
            className={`text-xs font-black uppercase tracking-[0.15em] ${
              dark ? "text-white/70" : "text-[#536555]"
            }`}
          >
            Hidden Gem
          </p>

          <p
            className={`mt-1 text-[10px] ${
              dark ? "text-white/40" : "text-[#758276]"
            }`}
          >
            Destination image unavailable
          </p>
        </div>
      </div>
    </div>
  );
}

function ModalStat({
  label,
  value,
}: {
  label: string;
  value: string | number;
}) {
  return (
    <div className="min-w-0 rounded-2xl bg-[#f6f2e9] p-4">
      <p className="text-[8px] font-black uppercase tracking-[0.16em] text-[#738074]">
        {label}
      </p>

      <p className="mt-2 break-words text-lg font-black tabular-nums text-[#1d3525]">
        {typeof value === "number" ? (Number.isFinite(value) ? Math.round(value) : "—") : value}
      </p>
    </div>
  );
}


function DestinationCard({
  destination,
  onOpen,
  onSave,
  saved,
  tripDays,
  nearbyLabel,
}: {
  destination: Destination;
  onOpen: (destination: Destination) => void;
  onSave: (destination: Destination) => void;
  saved: boolean;
  tripDays: number;
  nearbyLabel?: string;
}) {
  const estimateDays = destination["Trip Days"] || tripDays;
  const gem = Math.round(scoreValue(destination["Hidden Gem Score"], 80));
  const ai = typeof destination["AI Score"] === "number" ? Math.round(destination["AI Score"]) : "—";
  const crowd = scoreValue(destination["Crowd Level"], 15);

  return (
    <article className="destination-card reveal-item group relative overflow-hidden rounded-[26px] border border-[#d7ded5] bg-[#fffefa] shadow-[0_10px_40px_rgba(24,37,28,.045)] transition-all duration-500 hover:-translate-y-2 hover:shadow-[0_25px_70px_rgba(24,37,28,.14)]">
      <div className="destination-cover relative overflow-hidden">
        <DestinationImage destination={destination} />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0a1b16]/65 via-transparent to-[#0a1b16]/10" />
        <div className="absolute left-5 top-5 flex items-center gap-2 rounded-full border border-white/35 bg-[#10261e]/45 px-3 py-2 text-[9px] font-bold uppercase tracking-[0.16em] text-white backdrop-blur-lg">
          <span className="h-1.5 w-1.5 rounded-full bg-[#dbfa8b]" /> AI CURATED
        </div>
        <button
          type="button"
          onClick={() => onSave(destination)}
          aria-label={saved ? "Remove saved destination" : "Save destination"}
          className="absolute right-4 top-4 flex h-11 w-11 items-center justify-center rounded-full border border-white/50 bg-white/90 text-xl text-[#183126] shadow-lg backdrop-blur transition hover:scale-110"
        >
          {saved ? "♥" : "♡"}
        </button>
        <div className="destination-location absolute bottom-5 left-5 right-5 flex items-end justify-between gap-3 text-white">
          <div>
            <p className="text-[9px] font-semibold uppercase tracking-[0.17em] text-white/75">
              {destination.District || destination["Administrative Area"] || "Region not recorded"}, {destination.State}
            </p>
            <p className="mt-1 text-[10px] uppercase tracking-[0.17em] text-white/70">
              {destination.Category}
            </p>
          </div>
          <span className="shrink-0 whitespace-nowrap rounded-full border border-white/40 bg-white/20 px-3 py-1.5 text-xs font-bold backdrop-blur">
            {gem} discovery
          </span>
        </div>
      </div>
      <div className="destination-body p-5 md:p-6">
        <h3 className="destination-name" title={destination.Destination}>
          {destination.Destination}
        </h3>
        {nearbyLabel && (
          <p className="mt-3 text-sm font-semibold leading-6">{nearbyLabel}</p>
        )}
        <p className="mt-3 line-clamp-2 min-h-[44px] text-[13px] leading-[1.7] text-[#718077]">
          {destination.Description ||
            "A remarkable place, chosen for travellers who want a different kind of journey."}
        </p>
        <div className="destination-scores mt-6 grid grid-cols-2 gap-3 border-t border-[#e8ece5] pt-5">
          <div>
            <p className="text-[9px] font-semibold uppercase tracking-[0.15em] text-[#8a978d]">AI match</p>
            <p className="mt-1 flex flex-wrap items-baseline gap-x-1 text-xl font-bold tabular-nums text-[#173026]">{ai}<span className="ml-1 text-xs text-[#8a978d]">/ 100</span></p>
          </div>
          <div>
            <p className="text-[9px] font-semibold uppercase tracking-[0.15em] text-[#8a978d]">Crowd data</p>
            <p className="mt-1 flex flex-wrap items-baseline gap-x-1 text-xl font-bold tabular-nums text-[#173026]">{destination["Source URL"] ? "Not measured" : Math.round(Math.max(0, 100 - crowd))}<span className="ml-1 text-xs text-[#8a978d]">{destination["Source URL"] ? "" : "/ 100"}</span></p>
          </div>
        </div>
        <div className="destination-booking mt-5 flex items-center justify-between gap-2">
          <div>
            <p className="text-[9px] uppercase tracking-[0.15em] text-[#8a978d]">Planning estimate{estimateDays > 0 ? ` · ${estimateDays} days` : " · choose days"}</p>
            <p className="mt-1 text-xl font-bold tracking-tight text-[#173026]">
              ₹{tripBudget(destination, tripDays)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpen(destination)}
            className="flex h-11 items-center gap-3 rounded-full bg-[#173026] px-5 text-[10px] font-bold uppercase tracking-[0.13em] text-white transition hover:bg-[#355743]"
          >
            Explore <span className="text-lg font-normal">↗</span>
          </button>
        </div>
      </div>
    </article>
  );
}

function PlannerField({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div>
      <label className="mb-2 block text-[8px] font-black uppercase tracking-[0.15em] text-white/55">
        {label}
      </label>

      {children}
    </div>
  );
}

function PlannerSelect({
  value,
  onChange,
  children,
}: {
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="planner-input w-full rounded-xl border border-white/10 bg-white/10 px-4 py-3 text-sm font-semibold text-white outline-none transition focus:border-[#c8ef6a]"
    >
      {children}
    </select>
  );
}

function CommunityPlaceCard({
  destination,
  onOpen,
}: {
  destination: Destination;
  onOpen: (destination: Destination) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onOpen(destination)}
      className="w-full rounded-2xl border border-[#dfe5d9] bg-white p-5 text-left transition hover:-translate-y-1 hover:shadow-lg"
    >
      <p className="text-[8px] font-black uppercase tracking-[0.15em] text-[#819080]">
        Community discovery
      </p>

      <h3 className="mt-2 text-lg font-black text-[#1d3525]">
        {destination.Destination}
      </h3>

      <p className="mt-1 text-sm text-[#718071]">
        {destination.District || destination["Administrative Area"] || "Region not recorded"} · {destination.State}
      </p>
      {destination.Contributor && (
        <p className="mt-2 text-xs font-semibold text-[#415d47]">Shared by {destination.Contributor}</p>
      )}
    </button>
  );
}

export default function Home() {
  const router = useRouter();
  const [accessReady, setAccessReady] = useState(false);
  const [accessError, setAccessError] = useState("");

  const heroPhotoRef = useRef<HTMLImageElement | null>(null);
  const [heroImage, setHeroImage] = useState(HERO_IMAGE);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    if (!accessReady) return;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reducedMotion) return;

    if (!("IntersectionObserver" in window)) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            if (!entry.target.classList.contains("section-stage")) {
              observer.unobserve(entry.target);
            }
          } else if (entry.target.classList.contains("section-stage")) {
            entry.target.classList.remove("is-visible");
          }
        });
      },
      { rootMargin: "0px 0px -45px 0px", threshold: 0.08 },
    );

    const watchRevealItems = () => {
      document.querySelectorAll<HTMLElement>(".reveal-item:not(.is-visible), .section-stage:not(.is-visible)")
        .forEach((item) => observer.observe(item));
    };
    watchRevealItems();
    document.documentElement.classList.add("reveal-ready");

    // Results arrive from FastAPI after the first render. Watch them too,
    // otherwise newly loaded destination cards would remain invisible.
    const changes = new MutationObserver(watchRevealItems);
    changes.observe(document.querySelector("main") || document.body, {
      childList: true,
      subtree: true,
    });

    let frame = 0;
    const updateParallax = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        if (heroPhotoRef.current) {
          heroPhotoRef.current.style.transform =
            `translate3d(0, ${Math.min(window.scrollY * 0.21, 190)}px, 0) scale(1.07)`;
        }
        frame = 0;
      });
    };
    window.addEventListener("scroll", updateParallax, { passive: true });
    return () => {
      observer.disconnect();
      changes.disconnect();
      window.removeEventListener("scroll", updateParallax);
      if (frame) window.cancelAnimationFrame(frame);
      document.documentElement.classList.remove("reveal-ready");
    };
  }, [accessReady]);

  const [budget, setBudget] = useState("");
  const [days, setDays] = useState("");
  const [activity, setActivity] = useState("Any");
  const [month, setMonth] = useState("Any");
  const [destinationType, setDestinationType] = useState("Any");

  const [placeSearch, setPlaceSearch] = useState("");
  const [placeMessage, setPlaceMessage] = useState("");

  const [recommendations, setRecommendations] =
    useState<Destination[]>([]);

  const [popularDestinations, setPopularDestinations] =
    useState<Destination[]>([]);

  const [hiddenGems, setHiddenGems] = useState<Destination[]>([]);

  const [communityPlaces, setCommunityPlaces] = useState<Destination[]>([]);

  const [loading, setLoading] = useState(false);
  const [loadingDestinations, setLoadingDestinations] = useState(false);

  const [selectedDestination, setSelectedDestination] =
    useState<Destination | null>(null);

  const [savedPlaces, setSavedPlaces] = useState<string[]>([]);
  const [savedPlacesLoaded, setSavedPlacesLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      try {
        const stored = JSON.parse(localStorage.getItem("hidden-gem-saved") || "[]");
        if (Array.isArray(stored)) setSavedPlaces(stored.filter((id): id is string | number => typeof id === "string" || typeof id === "number").map(String));
      } catch { /* Malformed or unavailable storage must not block discovery. */ }
      setSavedPlacesLoaded(true);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!savedPlacesLoaded) return;
    try { localStorage.setItem("hidden-gem-saved", JSON.stringify(savedPlaces)); } catch { /* Keep in-memory saves when storage is disabled. */ }
  }, [savedPlaces, savedPlacesLoaded]);

  /* =========================
     AUTH STATES
  ========================= */

  const [showLogin, setShowLogin] = useState(false);

  const [authMode, setAuthMode] = useState<
    "login" | "register"
  >("login");

  const [authName, setAuthName] = useState("");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");

  const [currentUser, setCurrentUser] = useState<{
    id: number;
    role?: string;
    name: string;
    email: string;
  } | null>(null);

  const [authLoading, setAuthLoading] = useState(false);
  const [authMessage, setAuthMessage] = useState("");

  /* PROFILE DROPDOWN */

  const [showProfile, setShowProfile] = useState(false);

  const [showContribution, setShowContribution] = useState(false);

  const [communityName, setCommunityName] = useState("");
  const [communityState, setCommunityState] = useState("");
  const [communityDistrict, setCommunityDistrict] = useState("");
  const [communityType, setCommunityType] = useState("Nature");
  const [latitudeText, setLatitudeText] = useState("");
  const [longitudeText, setLongitudeText] = useState("");
  const [confirmedPin, setConfirmedPin] = useState("");
  const latitude = Number(latitudeText);
  const longitude = Number(longitudeText);
  const pin = latitudeText.trim() && longitudeText.trim() &&
    Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180
      ? `${latitude},${longitude}`
      : "";
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(pin)}`;

  const [communityActivity, setCommunityActivity] =
    useState("Relaxation");
  const [communityMessage, setCommunityMessage] = useState("");

  /* =========================
     LOGIN
  ========================= */

  async function handleLogin() {
    if (!authEmail.trim() || !authPassword) {
      setAuthMessage("Please enter your email and password.");
      return;
    }

    setAuthLoading(true);
    setAuthMessage("");

    try {
      const formData = new URLSearchParams();

      formData.append("username", authEmail.trim());
      formData.append("password", authPassword);

      const response = await fetch(`${API_URL}/auth/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: formData.toString(),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data?.detail || "Invalid email or password."
        );
      }

      localStorage.setItem(
        ACCESS_TOKEN_KEY,
        data.access_token
      );

      const userResponse = await fetch(`${API_URL}/auth/me`, {
        headers: {
          Authorization: `Bearer ${data.access_token}`,
        },
      });

      if (!userResponse.ok) {
        localStorage.removeItem(ACCESS_TOKEN_KEY);

        throw new Error(
          "Login successful, but user details could not be loaded."
        );
      }

      const user = await userResponse.json();

      setCurrentUser(user);
      setShowLogin(false);
      setShowProfile(false);

      setAuthName("");
      setAuthEmail("");
      setAuthPassword("");
      setAuthMessage("");
    } catch (error) {
      setAuthMessage(
        error instanceof Error
          ? error.message
          : "Login failed. Please try again."
      );
    } finally {
      setAuthLoading(false);
    }
  }

  /* =========================
     REGISTER
  ========================= */

  async function handleRegister() {
    if (!authName.trim() || !authEmail.trim() || !authPassword) {
      setAuthMessage("Please fill in all fields.");
      return;
    }

    if (authPassword.length < 6) {
      setAuthMessage(
        "Password must contain at least 6 characters."
      );
      return;
    }

    setAuthLoading(true);
    setAuthMessage("");

    try {
      const response = await fetch(
        `${API_URL}/auth/register`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            name: authName.trim(),
            email: authEmail.trim(),
            password: authPassword,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data?.detail || "Registration failed."
        );
      }

      setAuthMode("login");

      setAuthMessage(
        "Account created successfully. You can now login."
      );

      setAuthName("");
      setAuthPassword("");
    } catch (error) {
      setAuthMessage(
        error instanceof Error
          ? error.message
          : "Registration failed. Please try again."
      );
    } finally {
      setAuthLoading(false);
    }
  }

  /* =========================
     LOGOUT
  ========================= */

  function handleLogout() {
    localStorage.removeItem(ACCESS_TOKEN_KEY);

    setCurrentUser(null);
    setAccessReady(false);
    router.replace("/auth");
    setShowLogin(false);
    setShowProfile(false);

    setAuthName("");
    setAuthEmail("");
    setAuthPassword("");
    setAuthMessage("");
  }

  /* =========================
     LOAD LOGGED USER
  ========================= */

  function recordActivity(action: "visit" | "search" | "view" | "save" | "unsave", details: Record<string, string | number> = {}) {
    const token = localStorage.getItem(ACCESS_TOKEN_KEY);
    if (!token) return;
    void fetch(`${API_URL}/activity`, {
      method: "POST", keepalive: true,
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ event_id: crypto.randomUUID(), action, ...details }),
    }).catch(() => { /* History must not interrupt trip planning during an outage. */ });
  }

  function openDestination(destination: Destination) {
    recordActivity("view", { destination: destination.Destination, destination_id: String(destination.ID) });
    setSelectedDestination(destination);
  }

  async function loadLoggedInUser() {
    try {
      const response = await authenticatedFetch(`${API_URL}/auth/me`);
      if (!response.ok) throw new Error("Unable to verify your session.");
      setCurrentUser(await response.json());
      recordActivity("visit");
      setAccessError("");
      setAccessReady(true);
      await Promise.all([loadDestinations(), loadCommunityPlaces()]);
    } catch {
      setAccessError("Unable to verify your session. Please retry.");
    }
  }

  // The API applies the activity aliases and destination filters together.
  // Filtering again here could hide valid server-ranked matches.
  const filteredRecommendations = useMemo(
    () => uniquePlaces(recommendations),
    [recommendations],
  );

  // Show every returned match so the count matches the cards users can explore.
  const visibleAiPicks = filteredRecommendations;
  const nearbyPlaces = useMemo(
    () => nearbyPopularPlaces(popularDestinations, visibleAiPicks),
    [popularDestinations, visibleAiPicks],
  );
  const shownPlaces = [...visibleAiPicks, ...nearbyPlaces.map(({ place }) => place)];
  const visibleHiddenGems = uniquePlaces(hiddenGems.filter(item => !item["Source URL"] || item.photo_cached), shownPlaces).slice(0, 6);
  const visibleExplore = uniquePlaces(
    popularDestinations.filter(item => !item["Source URL"] || item.photo_cached), [...shownPlaces, ...visibleHiddenGems]
  ).slice(0, 6);

  async function findMyPlace(useSavedPreferences = false) {
    if (!useSavedPreferences && (
      !Number.isFinite(Number(budget)) || Number(budget) <= 0 ||
      !Number.isSafeInteger(Number(days)) || Number(days) < 1
    )) {
      setPlaceMessage("Enter your total budget and the number of days for your trip.");
      return;
    }
    setLoading(true);
    setPlaceMessage("");

    try {
      const params = new URLSearchParams({
        budget: String(Number(budget)),
        duration: String(Number(days)),
        interest: activity === "Any" ? "" : activity,
        activity: activity === "Any" ? "" : activity,
        destination_type:
          destinationType === "Any" ? "" : destinationType,
        season: month === "Any" ? "" : month,
        crowd_preference: "low",
        limit: "10",
      });

      const token = localStorage.getItem(ACCESS_TOKEN_KEY);
      if (useSavedPreferences && !token) {
        setPlaceMessage("Sign in to use your saved preferences.");
        return;
      }

      const response = useSavedPreferences
        ? await fetch(`${API_URL}/recommend/personalized`, {
            headers: { Authorization: `Bearer ${token}` },
          })
        : await authenticatedFetch(`${API_URL}/recommend?${params.toString()}`);

      if (!response.ok) {
        throw new Error(apiErrorMessage(await response.json(), "Recommendation API unavailable"));
      }

      const data = await response.json();

      recordActivity("search", {
        budget: useSavedPreferences ? Number(data.saved_preferences?.budget) : Number(budget),
        duration: useSavedPreferences ? Number(data.saved_preferences?.duration) : Number(days),
        activity: useSavedPreferences ? String(data.saved_preferences?.interests || "") : activity,
        month,
        destination_type: destinationType,
      });
      const results =
        data?.recommendations ||
        data?.results ||
        data;

      if (Array.isArray(results) && results.length) {
        if (useSavedPreferences) {
          setDays(String(data.saved_preferences.duration));
          setBudget(String(data.saved_preferences.budget));
          setDestinationType("Any");
          setActivity("Any");
        }
        setRecommendations(results);
        if (useSavedPreferences && !data.saved_preferences.origin_city && data.saved_preferences.distance > 0) {
          setPlaceMessage(data.distance_note);
        }
      } else if (useSavedPreferences) {
        setRecommendations([]);
        setPlaceMessage(data.message || "No recommendations for your saved preferences.");
        return;
      } else {
        setRecommendations([]);
        setPlaceMessage("No destinations match this trip. Try adjusting your preferences.");
      }

      document.getElementById("results")?.scrollIntoView({
        behavior: "smooth",
      });
    } catch (error) {
      setRecommendations([]);
      setPlaceMessage(
        error instanceof Error ? error.message : "We could not load your trip recommendations. Please try again."
      );

      document.getElementById("results")?.scrollIntoView({
        behavior: "smooth",
      });
    } finally {
      setLoading(false);
    }
  }

  function resetPlanner() {
    setBudget("");
    setDays("");
    setActivity("Any");
    setMonth("Any");
    setDestinationType("Any");
    setPlaceSearch("");
    setPlaceMessage("");
    setRecommendations([]);
  }

  function exploreSpecificPlace() {
    const query = placeSearch.trim().toLowerCase();

    if (!query) {
      setPlaceMessage("Enter a destination name to search.");
      return;
    }

    const found = [
      ...recommendations,
      ...popularDestinations,
      ...hiddenGems,
    ].find((destination) =>
      `${destination.Destination} ${destination.State} ${destination.District || destination["Administrative Area"] || "Region not recorded"}`
        .toLowerCase()
        .includes(query)
    );

    if (found) {
      openDestination(found);
      setPlaceMessage("");
      return;
    }

    setPlaceMessage(
      "We couldn't find that destination yet. Try another place name."
    );
  }

  function toggleSaved(destination: Destination) {
    recordActivity(savedPlaces.includes(String(destination.ID)) ? "unsave" : "save", {
      destination: destination.Destination, destination_id: String(destination.ID),
    });
    setSavedPlaces((current) => {
      if (current.includes(String(destination.ID))) {
        return current.filter(
          (id) => id !== String(destination.ID)
        );
      }

      return [...current, String(destination.ID)];
    });
  }

  async function loadDestinations() {
    setLoadingDestinations(true);

    try {
      const response = await authenticatedFetch(`${API_URL}/destinations?limit=5000`);

      if (!response.ok) {
        throw new Error("Destination API unavailable");
      }

      const data = await response.json();

      const results =
        data?.destinations ||
        data?.results ||
        data;

      if (Array.isArray(results) && results.length) {
        setPopularDestinations([...results].sort((a,b) => scoreValue(b["Popularity Score"],0)-scoreValue(a["Popularity Score"],0)));

        setHiddenGems(
          [...results]
            .sort(
              (a, b) =>
                scoreValue(b["Hidden Gem Score"], 0) -
                scoreValue(a["Hidden Gem Score"], 0)
            )

        );
      }
    } catch (error) {
      console.error(error);
    } finally {
      setLoadingDestinations(false);
    }
  }

  async function loadCommunityPlaces() {
    try {
      const response = await fetch(
        `${API_URL}/community/places?limit=50`,
        { cache: "no-store" }
      );

      if (!response.ok) {
        throw new Error("Failed to load community destinations.");
      }

      const data = await response.json();

      setCommunityPlaces(
        Array.isArray(data.results)
          ? (data.results as Destination[])
          : []
      );
    } catch (error) {
      console.error("Community loading failed:", error);
    }
  }

  async function submitCommunityPlace() {
    const destination = communityName.trim();
    const state = communityState.trim();
    const district = communityDistrict.trim();

    if (!destination || !state || !district) {
      setCommunityMessage(
        "Please enter destination name, state and district."
      );
      return;
    }

    if (!pin || confirmedPin !== pin) {
      setCommunityMessage("Check and confirm the location before submitting.");
      return;
    }

    try {
      setCommunityMessage("Submitting your destination...");

      const response = await fetch(
        `${API_URL}/community/places`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${localStorage.getItem(ACCESS_TOKEN_KEY)}`,
          },
          body: JSON.stringify({
            destination,
            state,
            district,
            latitude,
            longitude,
            place_type: communityType,
            category: "Unclassified",
            primary_activity: communityActivity,
            best_season: "Not specified",
            description: "No description supplied by contributor.",
            estimated_budget: 0,
            contributor_name: currentUser?.name || "Community",
          }),
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          typeof data.detail === "string"
            ? data.detail
            : data.message || "Submission failed."
        );
      }

      setCommunityMessage(
        "Place submitted successfully. Awaiting admin approval."
      );

      setCommunityName("");
      setCommunityState("");
      setCommunityDistrict("");
      setLatitudeText("");
      setLongitudeText("");
      setConfirmedPin("");

      // Do not show pending submissions publicly.
      await loadCommunityPlaces();

      setTimeout(() => {
        setShowContribution(false);
        setCommunityMessage("");
      }, 2500);
    } catch (error) {
      setCommunityMessage(
        error instanceof Error
          ? error.message
          : "Unable to submit destination."
      );
    }
  }

  const restoreSession = useEffectEvent(() => { void loadLoggedInUser(); });

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      restoreSession();
    });
    return () => { active = false; };
  }, []);

  if (!accessReady) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#10271f] p-6 text-white">
        <div role="status" className="text-center">
          <p>{accessError || "Checking your session..."}</p>
          {accessError && <button type="button" onClick={() => { setAccessError(""); void loadLoggedInUser(); }} className="mt-5 rounded-full bg-[#d5eea0] px-6 py-3 text-[#173026]">Retry</button>}
        </div>
      </main>
    );
  }

  return (
    <main className="discovery-design min-h-screen overflow-x-hidden bg-[#f6f2e9] text-[#18251c]">
      <style jsx global>{`
        html {
          scroll-behavior: smooth;
        }

        body {
          margin: 0;
          background: #f6f2e9;
        }

        * {
          box-sizing: border-box;
        }

        ::selection {
          background: #c8ef6a;
          color: #18251c;
        }

        .hero-grid {
          background-image:
            linear-gradient(
              rgba(255,255,255,.045) 1px,
              transparent 1px
            ),
            linear-gradient(
              90deg,
              rgba(255,255,255,.045) 1px,
              transparent 1px
            );
          background-size: 55px 55px;
        }

        .glass {
          background: rgba(255,255,255,.09);
          border: 1px solid rgba(255,255,255,.16);
          backdrop-filter: blur(18px);
          -webkit-backdrop-filter: blur(18px);
        }

        .soft-shadow {
          box-shadow:
            0 25px 70px rgba(24,37,28,.10),
            0 4px 15px rgba(24,37,28,.05);
        }

        .planner-shadow {
          box-shadow:
            0 35px 100px rgba(24,37,28,.18),
            0 10px 30px rgba(24,37,28,.08);
        }

        .image-zoom {
          transition:
            transform .7s
            cubic-bezier(.2,.7,.2,1);
        }

        .destination-card:hover .image-zoom {
          transform: scale(1.06);
        }

        .planner-input::placeholder {
          color: rgba(255,255,255,.22);
        }

        .planner-input option {
          background: #1d3525;
          color: white;
        }

        select.planner-input {
          color: white;
          color-scheme: dark;
        }

        body { font-family: Arial, Helvetica, sans-serif; }
        .cinematic-hero { isolation: isolate; }
        .cinematic-photo { transform: scale(1.07); will-change: transform; }
        .cinematic-photo::selection { background: transparent; }
        .display-serif { font-family: Georgia, 'Times New Roman', serif; font-weight: normal; font-style: italic; }
        .text-balance { text-wrap: balance; }
        .grain-layer {
          background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 180 180' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.86' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='.16'/%3E%3C/svg%3E");
          opacity: .18;
          mix-blend-mode: screen;
          pointer-events: none;
        }
        .hero-enter { animation: heroRise 1100ms cubic-bezier(.2,.72,.2,1) both; }
        .hero-enter-later { animation: heroRise 1100ms 200ms cubic-bezier(.2,.72,.2,1) both; }
        .hero-enter-last { animation: heroRise 1100ms 400ms cubic-bezier(.2,.72,.2,1) both; }
        @keyframes heroRise {
          from { opacity: 0; transform: translateY(45px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .marquee-rail { overflow: hidden; }
        .marquee-content { width: max-content; animation: tickerMove 24s linear infinite; }
        @keyframes tickerMove { to { transform: translateX(-50%); } }
        .reveal-ready .reveal-item { opacity: 0; transform: translateY(34px); transition: opacity 750ms ease, transform 850ms cubic-bezier(.2,.72,.2,1); }
        .reveal-ready .reveal-item.is-visible { opacity: 1; transform: translateY(0); }
        .destination-card .image-zoom { transition: transform 850ms cubic-bezier(.2,.72,.2,1); }
        .destination-card:hover .image-zoom { transform: scale(1.11); }
        .cinematic-outline { -webkit-text-stroke: 1px rgba(255,255,255,.65); color: transparent; }
        .map-preview iframe { filter: saturate(.72) contrast(.98); }
        @media (prefers-reduced-motion: reduce) {
          html { scroll-behavior: auto; }
          .hero-enter, .hero-enter-later, .hero-enter-last { animation: none; }
          .marquee-content { animation: none; }
          .reveal-ready .reveal-item { opacity: 1; transform: none; transition: none; }
          .cinematic-photo { transform: none !important; }
          .destination-card:hover .image-zoom { transform: none; }
        }
      `}</style>

      {/* CINEMATIC NAVIGATION */}
      <header className="fixed left-0 right-0 top-0 z-50 px-5 pt-5 md:px-10 md:pt-7">
        <div className="mx-auto flex max-w-[1550px] items-center justify-between rounded-full border border-white/20 bg-[#10251e]/35 px-5 py-3 text-white shadow-2xl backdrop-blur-xl md:px-7">
          <a href="#home" className="flex shrink-0 items-center gap-3" aria-label="Hidden Gem home">
            <span className="flex h-10 w-10 items-center justify-center rounded-full border border-[#d9f6a0]/60 bg-[#d9f6a0] text-sm font-black text-[#153122]">✦</span>
            <span>
              <span className="block text-[14px] font-black leading-none tracking-[-.035em]">HIDDEN GEM</span>
              <span className="mt-1 block text-[8px] uppercase tracking-[.24em] text-white/65">AI TRAVEL DISCOVERY</span>
            </span>
          </a>
          <nav className="hidden items-center gap-7 text-[10px] font-semibold uppercase tracking-[.15em] lg:flex" aria-label="Main navigation">
            <a href="#discover" className="transition hover:text-[#d9f6a0]">Discover</a>
            <a href="#results" className="transition hover:text-[#d9f6a0]">AI Picks</a>
            <a href="#explore" className="transition hover:text-[#d9f6a0]">Explore</a>
            <a href="#gems" className="transition hover:text-[#d9f6a0]">Hidden Gems</a>
            <a href="#community" className="transition hover:text-[#d9f6a0]">Community</a>
          </nav>
          <div className="flex items-center gap-3">
            {currentUser ? (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowProfile((current) => !current)}
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-[#d9f6a0] text-sm font-bold text-[#163025]"
                  aria-label="Open profile"
                  title={currentUser.name}
                >{currentUser.name.trim().charAt(0).toUpperCase()}</button>
                {showProfile && (
                  <div className="absolute right-0 top-14 w-64 rounded-2xl border border-[#dfe5d9] bg-white p-4 text-[#173026] shadow-2xl">
                    <p className="truncate text-sm font-bold">{currentUser.name}</p>
                    <p className="mt-1 truncate text-xs text-[#718071]">{currentUser.email}</p>
                    <p className="mt-3 text-xs text-[#718071]">Visits, trip searches and place selections are saved to your history and visible to administrators.</p>
                    <a href="/history" className="mt-4 block text-sm font-bold">My history ↗</a>
                    {currentUser.role === "admin" && <Link href="/admin" className="mt-3 block rounded-lg bg-[#173026] px-3 py-2 text-sm font-bold text-white">Admin Dashboard ↗</Link>}
                    {currentUser.role === "admin" && <SubmissionNotifications />}
                    {currentUser.role === "admin" && <a href="/admin/activity" className="mt-3 block text-sm font-bold">Activity & notifications ↗</a>}
                    <button type="button" onClick={handleLogout} className="mt-4 w-full rounded-xl bg-[#173026] p-3 text-xs font-bold uppercase text-white">Logout</button>
                  </div>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => { setAuthMode("login"); setAuthName(""); setAuthEmail(""); setAuthPassword(""); setAuthMessage(""); setShowLogin(true); }}
                className="rounded-full bg-[#d9f6a0] px-5 py-3 text-[10px] font-black uppercase tracking-[.13em] text-[#173026] transition hover:bg-white"
              >Login <span className="ml-2">↗</span></button>
            )}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((current) => !current)}
              aria-label="Toggle navigation"
              aria-expanded={mobileMenuOpen}
              className="flex h-10 w-10 items-center justify-center rounded-full border border-white/35 text-lg lg:hidden"
            >{mobileMenuOpen ? "×" : "☰"}</button>
          </div>
        </div>
        {mobileMenuOpen && (
          <nav className="mx-auto mt-3 flex max-w-[1550px] flex-col gap-1 rounded-[22px] border border-white/20 bg-[#10251e]/95 p-4 text-xs font-bold uppercase tracking-[.14em] text-white shadow-2xl backdrop-blur-xl lg:hidden" aria-label="Mobile navigation">
            {[
              ["Discover", "#discover"], ["AI Picks", "#results"],
              ["Explore", "#explore"], ["Hidden Gems", "#gems"],
              ["Community", "#community"],
            ].map(([label, link]) => (
              <a key={link} href={link} onClick={() => setMobileMenuOpen(false)} className="rounded-xl px-4 py-3 hover:bg-white/10">{label}</a>
            ))}
          </nav>
        )}
      </header>

      {/* IMMERSIVE HERO */}
      <section id="home" className="cinematic-hero relative flex min-h-[790px] items-end overflow-hidden bg-[#10251e] px-5 pb-16 pt-36 text-white md:min-h-[900px] md:px-12 md:pb-20 lg:min-h-[100svh]">
        <img
          ref={heroPhotoRef}
          src={heroImage}
          alt="Cinematic landscape photograph of green hills and a misty valley"
          onError={() => {
            if (heroImage !== HERO_IMAGE_FALLBACK) setHeroImage(HERO_IMAGE_FALLBACK);
          }}
          className="cinematic-photo absolute inset-0 h-full w-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(8,25,22,.81)_0%,rgba(8,25,22,.5)_50%,rgba(8,25,22,.21)_100%)]" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#071812]/90 via-transparent to-[#071812]/30" />
        <div className="grain-layer absolute inset-0" />

        <div className="relative z-10 mx-auto w-full max-w-[1550px]">
          <div className="hero-enter mb-8 flex items-center gap-3 text-[10px] font-bold uppercase tracking-[.28em] text-[#d9f6a0]">
            <span className="h-[1px] w-10 bg-[#d9f6a0]" /> THE ART OF GETTING LOST
          </div>
          <h1 className="hero-enter-later max-w-[1250px] text-[clamp(42px,9.3vw,150px)] font-black uppercase leading-[.81] tracking-[-.085em]">
            GO <span className="cinematic-outline">BEYOND</span><span className="text-[#d9f6a0]">.</span>
            <span className="mt-2 block"><span className="display-serif normal-case tracking-[-.08em]">the</span> ORDINARY<span className="text-[#d9f6a0]">.</span></span>
          </h1>
          <div className="hero-enter-last mt-10 flex flex-col justify-between gap-10 md:mt-14 md:flex-row md:items-end">
            <div className="max-w-xl">
              <p className="text-[15px] leading-[1.85] text-white/80 md:text-lg">
                The best places aren&apos;t always on the map of everyone&apos;s plans.
                Discover extraordinary escapes, selected around your budget, interests and way of travelling.
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <a href="#discover" className="group inline-flex items-center gap-5 rounded-full bg-[#d9f6a0] px-7 py-4 text-[10px] font-black uppercase tracking-[.15em] text-[#163025] transition hover:bg-white">
                  Find your escape <span className="text-lg transition group-hover:translate-x-1">↗</span>
                </a>
                <a href="#gems" className="inline-flex items-center gap-3 rounded-full border border-white/40 bg-white/10 px-6 py-4 text-[10px] font-black uppercase tracking-[.15em] text-white backdrop-blur transition hover:bg-white/20">
                  Explore hidden gems <span>↗</span>
                </a>
              </div>
            </div>
            <div className="flex gap-8 border-t border-white/25 pt-5 md:border-t-0 md:pt-0">
              <div><span className="block text-3xl font-bold tracking-[-.06em]">2,500</span><span className="mt-1 block text-[9px] uppercase tracking-[.2em] text-white/55">Distinct places</span></div>
              <div><span className="block text-3xl font-bold tracking-[-.06em]">AI</span><span className="mt-1 block text-[9px] uppercase tracking-[.2em] text-white/55">Personal picks</span></div>
              <div><span className="block text-3xl font-bold tracking-[-.06em]">35</span><span className="mt-1 block text-[9px] uppercase tracking-[.2em] text-white/55">States &amp; UTs</span></div>
            </div>
          </div>
          <div className="mt-16 flex items-center justify-between border-t border-white/20 pt-5 text-[9px] font-semibold uppercase tracking-[.19em] text-white/70">
            <a href="#discover" className="inline-flex items-center gap-3 hover:text-white"><span className="flex h-10 w-10 items-center justify-center rounded-full border border-white/35 text-base">↓</span> Scroll to discover</a>
            <span className="hidden sm:inline">Featured landscape · Explore India</span>
            <span>INDIA · BEYOND THE USUAL</span>
          </div>
        </div>
      </section>

      {/* EDITORIAL STORY */}
      <section className="relative overflow-hidden bg-[#f6f3eb] px-5 pb-10 pt-24 md:px-12 md:pt-36">
        <div className="mx-auto grid max-w-[1500px] gap-10 lg:grid-cols-[.36fr_1fr]">
          <div className="reveal-item flex items-start gap-3 text-[10px] font-bold uppercase tracking-[.22em] text-[#426a52]"><span className="mt-1.5 h-2 w-2 rounded-full bg-[#659d6c]" /> UNDISCOVERED INDIA</div>
          <div className="reveal-item">
            <h2 className="max-w-[1000px] text-[clamp(38px,5.5vw,82px)] font-bold leading-[1.06] tracking-[-.075em] text-[#183126]">
              NOT EVERY JOURNEY <span className="display-serif text-[#6d8970]">needs</span> A FAMOUS DESTINATION.
            </h2>
            <div className="mt-9 flex flex-col justify-between gap-6 border-t border-[#ccd6c9] pt-6 md:flex-row md:items-end">
              <p className="max-w-lg text-[14px] leading-7 text-[#728178]">A different way to discover India. Thoughtful recommendations, quiet corners and the freedom to explore beyond the usual.</p>
              <a href="#discover" className="inline-flex items-center gap-4 text-[10px] font-black uppercase tracking-[.15em] text-[#19382b]">Make it personal <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#19382b] text-lg text-white">↗</span></a>
            </div>
          </div>
        </div>
        <div className="marquee-rail mx-[-20px] mt-24 border-y border-[#dce4d8] py-5 text-[#637d69] md:mx-[-48px]">
          <div className="marquee-content flex items-center whitespace-nowrap text-[11px] font-bold uppercase tracking-[.35em]">
            {Array.from({ length: 2 }).map((_, i) => (
              <span key={i} className="flex items-center gap-10 pr-10">
                EXPLORE THE UNKNOWN <span className="text-2xl">✳</span> FIND YOUR WAY <span className="text-2xl">✳</span> LESS ORDINARY <span className="text-2xl">✳</span> MORE WONDER <span className="text-2xl">✳</span>
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* DISCOVER */}

      <section
        id="discover"
        className="relative bg-[#f6f3eb] px-5 pb-28 pt-20 md:px-12 md:pb-36"
      >
        <div className="section-stage mx-auto max-w-[1500px]">
          <div className="reveal-item mb-10 max-w-4xl">
            <p className="text-[9px] font-black uppercase tracking-[0.2em] text-[#6d9c22]">
              01 — YOUR TRAVEL DNA
            </p>

            <h2 className="mt-2 text-4xl font-black tracking-[-0.05em] text-[#1d3525]">
              GO SOMEWHERE <span className="display-serif text-[#7b927c]">different.</span>
            </h2>

            <p className="mt-3 max-w-2xl text-sm leading-6 text-[#718071]">
              Tell Hidden Gem what you want and
              the recommendation engine will find
              destinations that fit.
            </p>
          </div>

          <div className="planner-shadow reveal-item relative overflow-hidden rounded-[28px] bg-[#142d23] p-6 md:rounded-[38px] md:p-10">
            <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full border-[50px] border-white/[.035]" />
            <div className="relative mb-8 flex flex-col justify-between gap-4 border-b border-white/15 pb-7 md:flex-row md:items-center">
              <div><p className="text-[10px] font-bold uppercase tracking-[.24em] text-[#d9f6a0]">✦  PERSONALIZED JOURNEY</p><h3 className="mt-2 text-2xl font-bold tracking-[-.04em] text-white">Where will curiosity take you?</h3></div>
              <p className="max-w-xs text-[12px] leading-6 text-white/50">Choose your vibe. Our recommendation engine will do the searching.</p>
            </div>
            <div className="planner-fields relative grid gap-5 md:grid-cols-2 lg:grid-cols-5">
              <PlannerField label="Planning estimate">
                <input
                  type="number" onWheel={(event) => event.currentTarget.blur()}
                  value={budget}
                  onChange={(e) => setBudget(e.target.value)}
                  className="planner-input w-full rounded-xl border border-white/10 bg-white/10 px-4 py-3 text-sm font-semibold text-white outline-none focus:border-[#c8ef6a]"
                  placeholder="Your total budget (₹)"
                  min="0.01"
                  step="any"
                />
              </PlannerField>

              <PlannerField label="Days">
                <input
                  type="number" onWheel={(event) => event.currentTarget.blur()}
                  min="1"
                  step="1"
                  placeholder="Number of days"
                  value={days}
                  onChange={(e) => setDays(e.target.value)}
                  className="planner-input w-full rounded-xl border border-white/10 bg-white/10 px-4 py-3 text-sm font-semibold text-white outline-none focus:border-[#c8ef6a]"
                />
              </PlannerField>

              <PlannerField label="Activity">
                <PlannerSelect
                  value={activity}
                  onChange={setActivity}
                >
                  <option value="Any">Any activity</option>
                  <option value="Trekking">Trekking</option>
                  <option value="Adventure">Adventure</option>
                  <option value="Beach">Beach</option>
                  <option value="Relaxation">Relaxation</option>
                  <option value="Nature">Nature</option>
                </PlannerSelect>
              </PlannerField>

              <PlannerField label="Month">
                <PlannerSelect
                  value={month}
                  onChange={setMonth}
                >
                  <option value="Any">Any month</option>
                  <option value="January">January</option>
                  <option value="February">February</option>
                  <option value="March">March</option>
                  <option value="April">April</option>
                  <option value="May">May</option>
                  <option value="June">June</option>
                  <option value="July">July</option>
                  <option value="August">August</option>
                  <option value="September">September</option>
                  <option value="October">October</option>
                  <option value="November">November</option>
                  <option value="December">December</option>
                </PlannerSelect>
              </PlannerField>

              <PlannerField label="Destination type">
                <PlannerSelect
                  value={destinationType}
                  onChange={setDestinationType}
                >
                  <option value="Any">Any type</option>
                  <option value="Beach">Beach</option>
                  <option value="Hill Station">
                    Hill Station
                  </option>
                  <option value="Nature">Nature</option>
                  <option value="Heritage">Heritage</option>
                  <option value="Adventure">Adventure</option>
                </PlannerSelect>
              </PlannerField>
            </div>

            {savedPlaces.some(id => /^D\d+$/i.test(id)) && <p className="mt-4 text-xs text-[#c8ef6a]">Your saved list contains entries from the previous catalog. They have been kept; save the corresponding places again from the new catalog where available.</p>}
            <p className="mt-4 text-xs leading-6 text-white/60">Planning allowances vary by attraction setting. Accommodation uses days minus one nights, with food, local transport and 15% contingency. Use saved preferences to include your starting city and estimated return travel. Attraction fees are excluded. Month and crowd choices are saved preferences; suitability and crowd conditions are not verified.</p>

            <div className="mt-6 grid gap-3 md:grid-cols-[1fr_auto_auto]">
              <input
                value={placeSearch}
                onChange={(e) => setPlaceSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    exploreSpecificPlace();
                  }
                }}
                placeholder="Search a specific place..."
                className="planner-input rounded-xl border border-white/10 bg-white/10 px-4 py-3 text-sm text-white outline-none focus:border-[#c8ef6a]"
              />

              <button
                type="button"
                onClick={exploreSpecificPlace}
                className="rounded-xl bg-white/10 px-6 py-3 text-[9px] font-black uppercase tracking-[0.13em] text-white transition hover:bg-white/15"
              >
                Search place
              </button>

              <button
                type="button"
                onClick={() => findMyPlace()}
                disabled={loading}
                className="rounded-xl bg-[#c8ef6a] px-7 py-3 text-[9px] font-black uppercase tracking-[0.13em] text-[#1d3525] transition hover:scale-[1.02] disabled:opacity-50"
              >
                {loading ? "Finding..." : "Find my place"}
              </button>

              {currentUser && (
                <button
                  type="button"
                  onClick={() => findMyPlace(true)}
                  disabled={loading}
                  className="rounded-xl bg-white/10 px-6 py-3 text-[9px] font-black uppercase tracking-[0.13em] text-white transition hover:bg-white/15 disabled:opacity-50"
                >
                  Use saved preferences
                </button>
              )}
            </div>

            {placeMessage && (
              <p className="mt-4 text-xs text-[#c8ef6a]">
                {placeMessage}
              </p>
            )}

            <button
              type="button"
              onClick={resetPlanner}
              className="mt-5 text-[8px] font-black uppercase tracking-[0.15em] text-white/40 hover:text-white"
            >
              Reset planner
            </button>
          </div>
        </div>
      </section>

      {/* RESULTS */}

      <section
        id="results"
        className="bg-[#eff0e9] px-5 py-28 md:px-12 md:py-36"
      >
        <div className="section-stage mx-auto max-w-[1500px]">
          <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
            <div>
              <p className="text-[9px] font-black uppercase tracking-[0.2em] text-[#6d9c22]">
                02 — PICKED FOR YOU
              </p>

              <h2 className="mt-2 text-4xl font-black tracking-[-0.05em] text-[#1d3525] md:text-5xl">
                LESS SEARCHING.<br /><span className="display-serif text-[#829c83]">More</span> DISCOVERING.
              </h2>

              <p className="mt-4 max-w-2xl text-sm leading-6 text-[#718071]">
                Every recommendation combines your
                selected preferences with online-visibility proxies, suggested activities and destination relevance. Crowd levels and seasonal suitability are not measured.
              </p>
            </div>

            <div className="rounded-2xl bg-[#e9eedf] px-5 py-4">
              <p className="text-[8px] font-black uppercase tracking-[0.15em] text-[#718071]">
                Matches
              </p>

              <p className="mt-1 text-2xl font-black text-[#1d3525]">
                {filteredRecommendations.length}
              </p>
            </div>
          </div>

          <div className="mt-12 grid items-stretch gap-7 md:grid-cols-2 xl:grid-cols-3">
            {visibleAiPicks
              .map((destination) => (
                <DestinationCard
                  tripDays={Number(days)}
                  key={destination.ID}
                  destination={destination}
                  onOpen={openDestination}
                  onSave={toggleSaved}
                  saved={savedPlaces.includes(
                    String(destination.ID)
                  )}
                />
              ))}
          </div>
        </div>
      </section>

      {visibleAiPicks.length > 0 && (
        <section id="nearby" className="bg-[#eff0e9] px-5 py-28 md:px-12 md:py-36" aria-labelledby="nearby-heading">
          <div className="section-stage mx-auto max-w-[1500px]">
            <div>
              <h2 id="nearby-heading" className="text-4xl font-black tracking-[-0.05em] text-[#1d3525]">
                Nearby <span className="display-serif text-[#849a82]">popular places</span>
              </h2>
              <p className="mt-3 text-sm text-[#536659]">Distances are straight-line estimates. Popularity reflects online visibility.</p>
            </div>
            {loadingDestinations ? (
              <p className="mt-3 text-sm text-[#536659]" role="status">Finding nearby places…</p>
            ) : nearbyPlaces.length ? (
                <div className="mt-10 grid items-stretch gap-7 md:grid-cols-2 xl:grid-cols-3">
                  {nearbyPlaces.map(({ place, nearest, distance }) => (
                    <DestinationCard
                      key={place.ID}
                      destination={place}
                      tripDays={Number(days)}
                      onOpen={openDestination}
                      onSave={toggleSaved}
                      saved={savedPlaces.includes(String(place.ID))}
                      nearbyLabel={`${distance < 1 ? "Under 1 km" : `${Math.round(distance)} km`} from ${nearest.Destination}`}
                    />
                  ))}
                </div>
            ) : (
              <p className="mt-3 text-sm text-[#536659]">
                {popularDestinations.length
                  ? "No popular catalog places found within 50 km of your picks with map pins."
                  : "The destination catalog is currently unavailable."}
              </p>
            )}
          </div>
        </section>
      )}

      {/* EXPLORE */}

      <section
        id="explore"
        className="bg-[#f7f6f0] px-5 py-28 md:px-12 md:py-36"
      >
        <div className="section-stage mx-auto max-w-[1500px]">
          <div className="flex items-end justify-between gap-5">
            <div>
              <p className="text-[9px] font-black uppercase tracking-[0.2em] text-[#6d9c22]">
                Explore
              </p>

              <h2 className="mt-2 text-4xl font-black tracking-[-0.05em] text-[#1d3525]">
                EVERY PLACE <span className="display-serif text-[#849a82]">has a story.</span>
              </h2>
            </div>

            {loadingDestinations && (
              <p className="text-xs font-bold text-[#718071]">
                Loading...
              </p>
            )}
          </div>

          <div className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {visibleExplore
              .map((destination) => (
                <DestinationCard
                  tripDays={Number(days)}
                  key={`popular-${destination.ID}`}
                  destination={destination}
                  onOpen={openDestination}
                  onSave={toggleSaved}
                  saved={savedPlaces.includes(
                    String(destination.ID)
                  )}
                />
              ))}
          </div>
        </div>
      </section>

      {/* HIDDEN GEMS */}

      <section
        id="gems"
        className="relative overflow-hidden bg-[#10261d] px-5 py-28 text-white md:px-12 md:py-36"
      >
        <div className="section-stage mx-auto max-w-[1500px]">
          <div className="max-w-2xl">
            <p className="text-[9px] font-black uppercase tracking-[0.2em] text-[#c8ef6a]">
              04 — OFF THE BEATEN PATH
            </p>

            <h2 className="mt-3 text-4xl font-black tracking-[-0.05em] md:text-6xl">
              THE BEAUTY OF<br /><span className="display-serif text-[#d9f6a0]">being elsewhere.</span>
            </h2>

            <p className="mt-5 text-sm leading-7 text-white/55">
              These candidates have lower Wikimedia visibility. This discovery proxy does not establish visitor numbers, live crowd levels or verified hidden-gem quality.
            </p>
          </div>

          <div className="mt-12 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {visibleHiddenGems.map((destination) => (
              <article
                key={`gem-${destination.ID}`}
                onClick={() =>
                  openDestination(destination)
                }
                className={`reveal-item group overflow-hidden rounded-[28px] border border-white/15 bg-white/[.045] text-left transition duration-500 hover:-translate-y-1 hover:bg-white/10`}
              >
                <DestinationImage
                  destination={destination}
                  dark
                />

                <button type="button" className="block w-full p-6 text-left">
                  <p className="text-[8px] font-black uppercase tracking-[0.15em] text-[#c8ef6a]">
                    Discovery proxy
                    {scoreValue(
                      destination["Hidden Gem Score"],
                      85
                    )}
                  </p>

                  <h3 className="mt-2 text-xl font-black">
                    {destination.Destination}
                  </h3>

                  <p className="mt-2 text-sm text-white/45">
                    {destination.District || destination["Administrative Area"] || "Region not recorded"} ·{" "}
                    {destination.State}
                  </p>

                  <div className="mt-5 flex gap-2">
                    <span className="rounded-full bg-white/10 px-3 py-1 text-[8px] font-bold uppercase tracking-[0.1em]">
                      {destination.Type}
                    </span>

                    <span className="rounded-full bg-white/10 px-3 py-1 text-[8px] font-bold uppercase tracking-[0.1em]">
                      {destination["Primary Activity"]}
                    </span>
                  </div>
                </button>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* COMMUNITY */}

      <section
        id="community"
        className="bg-[#f6f3eb] px-5 py-28 md:px-12 md:py-36"
      >
        <div className="section-stage mx-auto max-w-[1500px]">
          <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
            <div>
              <p className="text-[9px] font-black uppercase tracking-[0.2em] text-[#6d9c22]">
                Community
              </p>

              <h2 className="mt-2 text-4xl font-black tracking-[-0.05em] text-[#1d3525]">
                PASS ON <span className="display-serif text-[#7b927c]">the wonder.</span>
              </h2>

              <p className="mt-3 max-w-xl text-sm leading-6 text-[#718071]">
                Help other travellers discover
                destinations that deserve more attention.
              </p>
              <p className="mt-2 max-w-xl text-sm leading-6 text-[#536659]">
                Approved places display your name and earn contributor badges.
                {" "}<Link href="/history" className="font-bold underline">See your contributions</Link>
              </p>
            </div>

            <button
              type="button"
              onClick={() => setShowContribution(true)}
              className="rounded-full bg-[#1d3525] px-6 py-4 text-[9px] font-black uppercase tracking-[0.14em] text-white"
            >
              + Add a place
            </button>
          </div>

          <div className="mt-10 grid gap-5 md:grid-cols-3">
            {communityPlaces.map((destination) => (
              <CommunityPlaceCard
                key={destination.ID}
                destination={destination}
                onOpen={openDestination}
              />
            ))}
          </div>
        </div>
      </section>

      {/* FOOTER */}

      <footer className="bg-[#10261d] px-5 py-16 text-white md:px-12">
        <div className="mx-auto flex max-w-[1500px] flex-col justify-between gap-8 md:flex-row md:items-end">
          <div>
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#c8ef6a] text-sm font-black text-[#1d3525]">
                HG
              </div>

              <div>
                <p className="font-black">HIDDEN GEM</p>

                <p className="text-[8px] uppercase tracking-[0.2em] text-white/40">
                  AI Travel Discovery
                </p>
              </div>
            </div>

            <p className="mt-5 max-w-md text-xs leading-6 text-white/40">
              Discover the places beyond the usual
              tourist routes.
            </p>
          </div>

          <p className="text-[9px] font-bold uppercase tracking-[0.15em] text-white/30">
            © 2026 Hidden Gem Discovery · <a href="/destinations/photo-credits.html" target="_blank" rel="noreferrer" className="underline">Data and photo sources</a>
          </p>
        </div>
      </footer>

      {/* DESTINATION MODAL */}

      {selectedDestination && (
        <div
          className="destination-backdrop fixed inset-0 z-[100] flex items-center justify-center bg-[#101b14]/75 p-4 backdrop-blur-md"
          onClick={() => setSelectedDestination(null)}
        >
          <div
            className="destination-dialog max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-[32px] bg-white shadow-2xl"
            key={String(selectedDestination.ID)}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative">
              <DestinationImage
                destination={selectedDestination}
                large
              />

              <button
                type="button"
                onClick={() => setSelectedDestination(null)}
                className="absolute right-5 top-5 flex h-11 w-11 items-center justify-center rounded-full bg-white/90 text-xl shadow-lg"
              >
                ×
              </button>
            </div>

            <div className="p-7 md:p-10">
              <p className="text-[9px] font-black uppercase tracking-[0.18em] text-[#6d9c22]">
                {selectedDestination.State} ·{" "}
                {selectedDestination.District || selectedDestination["Administrative Area"] || "Region not recorded"}
              </p>

              <h2 className="mt-2 text-4xl font-black tracking-[-0.05em] text-[#1d3525]">
                {selectedDestination.Destination}
              </h2>

              <p className="mt-4 max-w-2xl text-sm leading-7 text-[#718071]">
                {selectedDestination.Description ||
                  "A destination selected for travellers looking for memorable experiences away from crowded tourist routes."}
              </p>

              {selectedDestination["Source URL"] && (
                <div className="mt-5 text-xs leading-6 text-[#718071]">
                  <a href={selectedDestination["Source URL"]} target="_blank" rel="noreferrer" className="underline">Place source ↗</a>
                  <p>Photo: <a href={selectedDestination["Image Source URL"]} target="_blank" rel="noreferrer" className="underline">{selectedDestination["Image Author"] || "Author not recorded"}</a> · <a href={selectedDestination["Image License URL"] || selectedDestination["Image Source URL"]} target="_blank" rel="noreferrer" className="underline">{selectedDestination["Image License"]}</a></p>
                  <p>{selectedDestination["Budget Basis"]}</p>
                  <p>Online visibility is a discovery proxy. Crowd levels and seasonal suitability are not measured.</p>
                </div>
              )}

              {selectedDestination["Match Reasons"]?.length ? (
                <section className="mt-6 rounded-2xl bg-[#ecf0e8] p-5">
                  <h3 className="font-bold text-[#173026]">Why this place?</h3>
                  <ul className="mt-2 list-inside list-disc text-sm leading-7 text-[#536659]">
                    {selectedDestination["Match Reasons"].map(reason => <li key={reason}>{reason}</li>)}
                  </ul>
                </section>
              ) : null}
              {selectedDestination["Budget Breakdown"] && (
                <section className="mt-6 rounded-2xl border border-[#dfe5d9] p-5">
                  <h3 className="font-bold text-[#173026]">Estimated costs per traveller · {selectedDestination["Trip Days"]} days</h3>
                  <dl className="mt-3 space-y-2 text-sm text-[#536659]">
                    {([
                      ["Accommodation", "accommodation"], ["Food", "food"], ["Local transport", "local_transport"],
                      ["Return travel allowance", "round_trip_travel"], ["Contingency (15%)", "contingency"], ["Total", "total"],
                    ] as const).map(([label, key]) => (
                      <div key={key} className="flex justify-between gap-3">
                        <dt>{label}</dt><dd>₹{selectedDestination["Budget Breakdown"]![key].toLocaleString("en-IN")}</dd>
                      </div>
                    ))}
                  </dl>
                  <p className="mt-3 text-xs leading-5 text-[#536659]">
                    {selectedDestination["Origin City"] ? `Travel allowance from ${selectedDestination["Origin City"]}. ` : "Choose a starting city in Preferences to include return travel. "}
                    Attraction fees are excluded. Check actual prices before booking.
                  </p>
                </section>
              )}

              <div className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-4">
                <ModalStat
                  label="Discovery proxy"
                  value={scoreValue(
                    selectedDestination["Hidden Gem Score"],
                    85
                  )}
                />

                <ModalStat
                  label="AI match"
                  value={typeof selectedDestination["AI Score"] === "number" ? selectedDestination["AI Score"] : "—"}
                />

                <ModalStat
                  label="Crowd"
                  value={selectedDestination["Source URL"] ? "Not measured" : scoreValue(selectedDestination["Crowd Level"], 10)}
                />

                <ModalStat
                  label="Planning estimate"
                  value={`₹${tripBudget(selectedDestination, Number(days))}`}
                />
              </div>

              <div className="mt-8 flex flex-wrap gap-3">
                <span className="rounded-full bg-[#e8eddf] px-4 py-2 text-[9px] font-black uppercase tracking-[0.12em] text-[#496049]">
                  {selectedDestination.Type}
                </span>

                <span className="rounded-full bg-[#e8eddf] px-4 py-2 text-[9px] font-black uppercase tracking-[0.12em] text-[#496049]">
                  {selectedDestination.Category}
                </span>

                <span className="rounded-full bg-[#e8eddf] px-4 py-2 text-[9px] font-black uppercase tracking-[0.12em] text-[#496049]">
                  {selectedDestination["Primary Activity"]}
                </span>
              </div>

              {selectedDestination.Contributor && (
                <p className="mt-4 text-sm font-semibold text-[#415d47]">Shared by {selectedDestination.Contributor}</p>
              )}

              {hasMapPin(selectedDestination) && (
                <DestinationMap
                  key={selectedDestination.ID}
                  name={selectedDestination.Destination}
                  latitude={selectedDestination.latitude}
                  longitude={selectedDestination.longitude}
                  verified={selectedDestination.location_status === "VERIFIED"}
                />
              )}

              {!hasMapPin(selectedDestination) && (
                <div className="mt-6 rounded-2xl border border-[#dfe5d9] bg-[#ecf0e8] p-5">
                  <p className="mb-3 text-sm text-[#6b806f]">
                    Search this destination on Google Maps and select the matching place for directions.
                  </p>
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                      [selectedDestination.Destination.replace(/ (Adventure Route|Discovery Zone|Explorer Route|Nature Circuit|Scenic Route|Travel Point|Weekend Escape|Circuit|Trail)$/i, ""),
                        selectedDestination.District, selectedDestination.State, "India"].join(", ")
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex rounded-full bg-[#173026] px-5 py-3 text-xs font-bold text-white"
                  >
                    Find on Google Maps ↗
                  </a>
                </div>
              )}

              <button
                type="button"
                onClick={() =>
                  toggleSaved(selectedDestination)
                }
                className="mt-8 rounded-full bg-[#1d3525] px-7 py-4 text-[9px] font-black uppercase tracking-[0.14em] text-white"
              >
                {savedPlaces.includes(
                  String(selectedDestination.ID)
                )
                  ? "♥ Saved"
                  : "♡ Save destination"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* LOGIN / REGISTER MODAL */}

      {showLogin && (
        <div
          className="login-backdrop fixed inset-0 z-[110] flex items-center justify-center bg-[#101b14]/75 p-4 backdrop-blur-md"
          onClick={() => setShowLogin(false)}
        >
          <div
            className="login-panel w-full max-w-md rounded-[30px] bg-white p-8 shadow-2xl"
            role="dialog"
            aria-modal="true"
            aria-labelledby="login-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[9px] font-black uppercase tracking-[0.18em] text-[#6d9c22]">
                  {authMode === "login"
                    ? "Welcome back"
                    : "Join Hidden Gem"}
                </p>

                <h2 id="login-title" className="mt-2 text-3xl font-black text-[#1d3525]">
                  {authMode === "login"
                    ? "Login"
                    : "Create account"}
                </h2>
              </div>

              <button
                type="button"
                onClick={() => setShowLogin(false)}
                aria-label="Close login"
                className="text-2xl text-[#718071]"
              >
                ×
              </button>
            </div>

            <div className="mt-8 space-y-4">
              {authMode === "register" && (
                <label className="login-field"><span>Full name</span>
<input
                  placeholder="Full name"
                  aria-label="Full name"
                  autoComplete="off"
                  type="text"
                  value={authName}
                  onChange={(e) =>
                    setAuthName(e.target.value)
                  }
                  className="w-full rounded-xl border border-[#dfe5d9] bg-[#f6f2e9] px-4 py-4 text-sm outline-none focus:border-[#6d9c22]"
                />
</label>
              )}

              <label className="login-field"><span>Email</span>
<input
                placeholder="Email"
                  aria-label="Email"
                  autoComplete="off"
                type="email"
                value={authEmail}
                onChange={(e) =>
                  setAuthEmail(e.target.value)
                }
                className="w-full rounded-xl border border-[#dfe5d9] bg-[#f6f2e9] px-4 py-4 text-sm outline-none focus:border-[#6d9c22]"
              />
</label>

              <label className="login-field"><span>Password</span>
<input
                placeholder="Password"
                  aria-label="Password"
                  autoComplete="off"
                type="password"
                value={authPassword}
                onChange={(e) =>
                  setAuthPassword(e.target.value)
                }
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    if (authMode === "login") {
                      handleLogin();
                    } else {
                      handleRegister();
                    }
                  }
                }}
                className="w-full rounded-xl border border-[#dfe5d9] bg-[#f6f2e9] px-4 py-4 text-sm outline-none focus:border-[#6d9c22]"
              />
</label>

              {authMessage && (
                <div className="rounded-xl bg-[#e8eddf] px-4 py-3 text-xs font-semibold text-[#496049]">
                  {authMessage}
                </div>
              )}

              <button
                type="button"
                disabled={authLoading}
                onClick={
                  authMode === "login"
                    ? handleLogin
                    : handleRegister
                }
                className="w-full rounded-xl bg-[#1d3525] px-5 py-4 text-[9px] font-black uppercase tracking-[0.14em] text-white transition hover:bg-[#31523a] disabled:opacity-50"
              >
                {authLoading
                  ? "Please wait..."
                  : authMode === "login"
                  ? "Login"
                  : "Create account"}
              </button>

              <div className="text-center">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode(
                      authMode === "login"
                        ? "register"
                        : "login"
                    );

                    setAuthMessage("");
                    setAuthName("");
                    setAuthEmail("");
                    setAuthPassword("");
                  }}
                  className="text-[9px] font-black uppercase tracking-[0.13em] text-[#6d9c22] hover:underline"
                >
                  {authMode === "login"
                    ? "Don't have an account? Sign up"
                    : "Already have an account? Login"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* COMMUNITY MODAL */}

      {showContribution && (
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center bg-[#101b14]/75 p-4 backdrop-blur-md"
          onClick={() => setShowContribution(false)}
        >
          <div
            className="max-h-[90dvh] w-full max-w-xl overflow-y-auto rounded-[30px] bg-white p-8 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[9px] font-black uppercase tracking-[0.18em] text-[#6d9c22]">
                  Community contribution
                </p>

                <h2 className="mt-2 text-3xl font-black text-[#1d3525]">
                  Share a hidden place.
                </h2>
                <p className="mt-2 text-sm text-[#536659]">
                  After approval, your name appears on the place and it counts toward your contributor badges.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowContribution(false)}
                className="text-2xl text-[#718071]"
              >
                ×
              </button>
            </div>

            <div className="mt-7 grid gap-4">
              <input
                value={communityName}
                onChange={(e) =>
                  setCommunityName(e.target.value)
                }
                placeholder="Destination name"
                className="rounded-xl border border-[#dfe5d9] bg-[#f6f2e9] px-4 py-3 text-sm outline-none focus:border-[#6d9c22]"
              />

              <div className="grid gap-4 md:grid-cols-2">
                <input
                  value={communityState}
                  onChange={(e) =>
                    setCommunityState(e.target.value)
                  }
                  placeholder="State"
                  className="rounded-xl border border-[#dfe5d9] bg-[#f6f2e9] px-4 py-3 text-sm outline-none focus:border-[#6d9c22]"
                />

                <input
                  value={communityDistrict}
                  onChange={(e) =>
                    setCommunityDistrict(e.target.value)
                  }
                  placeholder="District"
                  className="rounded-xl border border-[#dfe5d9] bg-[#f6f2e9] px-4 py-3 text-sm outline-none focus:border-[#6d9c22]"
                />
              </div>

              <select
                value={communityType}
                onChange={(e) =>
                  setCommunityType(e.target.value)
                }
                className="rounded-xl border border-[#dfe5d9] bg-[#f6f2e9] px-4 py-3 text-sm outline-none"
              >
                <option>Nature</option>
                <option>Beach</option>
                <option>Hill Station</option>
                <option>Heritage</option>
                <option>Adventure</option>
              </select>

              <select
                value={communityActivity}
                onChange={(e) =>
                  setCommunityActivity(e.target.value)
                }
                className="rounded-xl border border-[#dfe5d9] bg-[#f6f2e9] px-4 py-3 text-sm outline-none"
              >
                <option>Relaxation</option>
                <option>Trekking</option>
                <option>Adventure</option>
                <option>Beach</option>
                <option>Nature</option>
              </select>

              <fieldset className="grid gap-2 rounded-xl border border-[#dfe5d9] p-3 text-sm">
                <legend className="font-semibold">Confirm location</legend>
                <p>Drop a pin in Google Maps, then copy its latitude and longitude here.</p>
                <label>
                  Latitude
                  <input className="ml-2 rounded border px-2 py-1" type="number" onWheel={(event) => event.currentTarget.blur()} step="any"
                    value={latitudeText} onChange={(event) => {
                      setLatitudeText(event.target.value);
                      setConfirmedPin("");
                    }} />
                </label>
                <label>
                  Longitude
                  <input className="ml-2 rounded border px-2 py-1" type="number" onWheel={(event) => event.currentTarget.blur()} step="any"
                    value={longitudeText} onChange={(event) => {
                      setLongitudeText(event.target.value);
                      setConfirmedPin("");
                    }} />
                </label>
                {pin && (
                  <>
                    <a className="underline" href={mapsUrl} target="_blank" rel="noreferrer">
                      Preview pin in Google Maps
                    </a>
                    <label>
                      <input type="checkbox" checked={confirmedPin === pin}
                        onChange={(event) => setConfirmedPin(event.target.checked ? pin : "")} />
                      {" "}I checked the pin and it marks this destination.
                    </label>
                  </>
                )}
              </fieldset>

              {communityMessage && (
                <p className="text-xs font-semibold text-[#6d9c22]">
                  {communityMessage}
                </p>
              )}

              <button
                type="button"
                onClick={submitCommunityPlace}
                className="rounded-xl bg-[#1d3525] px-5 py-4 text-[9px] font-black uppercase tracking-[0.14em] text-white"
              >
                Submit place
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
