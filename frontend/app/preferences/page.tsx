"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import { ACCESS_TOKEN_KEY, API_URL, apiErrorMessage } from "../api-config";
import TripLocationFields from "../components/TripLocationFields";

const INTERESTS = [
  "Nature",
  "Adventure",
  "Photography",
  "Food",
  "Art",
  "Culture",
  "Beach",
  "Wildlife",
];

type Preferences = {
  budget: number;
  duration: number;
  interests: string;
  distance: number;
  origin_city?: string;
  travel_rate?: number;
  crowd_preference: string;
};

export default function PreferencesPage() {
  const router = useRouter();

  const [budget, setBudget] = useState("");
  const [duration, setDuration] = useState("");
  const [selectedInterests, setSelectedInterests] = useState<string[]>([
    "Nature",
    "Adventure",
  ]);
  const [distance, setDistance] = useState("");
  const [originCity, setOriginCity] = useState("");
  const [travelRate, setTravelRate] = useState("3");
  const [crowdPreference, setCrowdPreference] = useState("low");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  function getToken() {
    if (typeof window === "undefined") {
      return null;
    }

    return localStorage.getItem(ACCESS_TOKEN_KEY);
  }

  useEffect(() => {
    async function load() {
      const token = localStorage.getItem(ACCESS_TOKEN_KEY);
      if (!token) { router.push("/auth"); return; }
      try {
        const response = await fetch(`${API_URL}/auth/preferences/me`, { headers: { Authorization: `Bearer ${token}` } });
        if (response.status === 401) { router.push("/auth"); return; }
        if (!response.ok) throw new Error("Could not load preferences.");
        const data = await response.json();
        if (data.preferences) {
          const p: Preferences = data.preferences;
          setBudget(String(p.budget)); setDuration(String(p.duration));
          setOriginCity(p.origin_city || ""); setTravelRate(String(p.travel_rate ?? 3));
          setDistance(String(p.distance)); setCrowdPreference(p.crowd_preference);
          setSelectedInterests(p.interests.split(",").map(x => x.trim()).filter(Boolean));
        }
      } catch { setError("Could not load your preferences. Check that the backend is running."); }
      finally { setLoading(false); }
    }
    void load();
  }, [router]);

  function toggleInterest(interest: string) {
    setSelectedInterests((current) => {
      if (current.includes(interest)) {
        return current.filter((item) => item !== interest);
      }

      return [...current, interest];
    });
  }

  async function savePreferences(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setMessage("");
    setError("");

    const token = getToken();

    if (!token) {
      router.push("/auth");
      return;
    }

    const numericBudget = Number(budget);
    const numericDistance = Number(distance);
    const numericDuration = Number(duration);

    if (!Number.isFinite(numericBudget) || numericBudget <= 0) {
      setError("Please enter a valid budget.");
      return;
    }

    if (!Number.isFinite(numericDistance) || numericDistance < 0 || numericDistance > 20000) {
      setError("Please enter a valid distance.");
      return;
    }

    if (numericDistance > 0 && !originCity) {
      setError("Choose a starting city for your maximum distance.");
      return;
    }
    if (!travelRate.trim() || !Number.isFinite(Number(travelRate)) || Number(travelRate) < 0 || Number(travelRate) > 100) {
      setError("Enter a travel allowance between ₹0 and ₹100 per km.");
      return;
    }

    if (!Number.isSafeInteger(numericDuration) || numericDuration < 1) {
      setError("Please select a valid duration.");
      return;
    }

    if (selectedInterests.length === 0) {
      setError("Please select at least one interest.");
      return;
    }

    try {
      setSaving(true);

      const response = await fetch(`${API_URL}/auth/preferences/me`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          budget: numericBudget,
          duration: numericDuration,
          interests: selectedInterests.join(", "),
          distance: numericDistance,
          origin_city: originCity,
          travel_rate: Number(travelRate),
          crowd_preference: crowdPreference,
        }),
      });

      const data = await response.json();

      if (response.status === 401) {
        localStorage.removeItem(ACCESS_TOKEN_KEY);
        localStorage.removeItem("current_user");
        router.push("/auth");
        return;
      }

      if (!response.ok) {
        throw new Error(
          apiErrorMessage(data, "Unable to save travel preferences.")
        );
      }

      setMessage("Travel preferences saved successfully.");

      setTimeout(() => {
        setMessage("");
      }, 4000);
    } catch (err) {
      console.error("Preferences saving error:", err);

      setError(
        err instanceof Error
          ? err.message
          : "Unable to save your preferences."
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <main className="preferences-design min-h-screen bg-[#f6f2e9] flex items-center justify-center text-[#18251c]">
        <div className="text-center">
          <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-4 border-[#d8dfd1] border-t-[#234b32]" />
          <p className="text-sm font-medium">
            Loading your preferences...
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="preferences-design min-h-screen bg-[#f6f2e9] text-[#18251c]">
      <nav className="border-b border-[#dfe4da] bg-[#f6f2e9]/95 px-6 py-5 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between">
          <button
            onClick={() => router.push("/")}
            className="text-xl font-black tracking-tight"
          >
            Hidden<span className="text-[#527a43]">Gem</span>
          </button>

          <button
            onClick={() => router.push("/")}
            className="rounded-full border border-[#cdd5c8] px-5 py-2 text-sm font-semibold transition hover:bg-white"
          >
            Back to Discovery
          </button>
        </div>
      </nav>

      <section className="px-6 py-12 md:py-16">
        <div className="mx-auto max-w-4xl">
          <div className="mb-10">
            <p className="mb-3 text-sm font-bold uppercase tracking-[0.25em] text-[#527a43]">
              Your travel profile
            </p>

            <h1 className="max-w-3xl text-4xl font-black tracking-tight md:text-6xl">
              Tell us what kind of places you want to discover.
            </h1>

            <p className="mt-5 max-w-2xl text-base leading-7 text-[#5f6b60] md:text-lg">
              Save your travel preferences and HiddenGem will use them to
              generate personalized destination recommendations.
            </p>
          </div>

          <form
            onSubmit={savePreferences}
            className="rounded-[2rem] border border-[#dfe4da] bg-white p-6 shadow-[0_20px_60px_rgba(24,37,28,0.08)] md:p-10"
          >
            {/* Budget */}
            <div className="mb-10">
              <label className="mb-3 block text-sm font-bold">
                Travel Budget
              </label>

              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 font-bold text-[#527a43]">
                  ₹
                </span>

                <input
                  type="number" onWheel={(event) => event.currentTarget.blur()}
                  min="0"
                  value={budget}
                  onChange={(event) => setBudget(event.target.value)}
                  className="w-full rounded-2xl border border-[#d4dbd0] bg-[#fafbf8] py-4 pl-10 pr-4 outline-none transition focus:border-[#527a43] focus:ring-4 focus:ring-[#527a43]/10"
                  placeholder="10000"
                />
              </div>

              <p className="mt-2 text-xs text-[#7a847b]">
                Maximum amount you are comfortable spending for the trip.
              </p>
            </div>

            {/* Duration */}
            <div className="mb-10">
              <label className="mb-3 block text-sm font-bold">
                Trip Duration
              </label>

              <input
                type="number" onWheel={(event) => event.currentTarget.blur()}
                min="1"
                step="1"
                value={duration}
                onChange={(event) => setDuration(event.target.value)}
                placeholder="Number of days"
                aria-label="Trip Duration"
                className="w-full rounded-xl border border-[#d4dbd0] bg-[#fafbf8] px-4 py-4 text-sm font-bold"
              />
            </div>

            {/* Interests */}
            <div className="mb-10">
              <label className="mb-3 block text-sm font-bold">
                What are you interested in?
              </label>

              <p className="mb-4 text-xs text-[#7a847b]">
                Select one or more interests.
              </p>

              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                {INTERESTS.map((interest) => {
                  const selected = selectedInterests.includes(interest);

                  return (
                    <button
                      key={interest}
                      type="button"
                      onClick={() => toggleInterest(interest)}
                      className={`rounded-2xl border px-4 py-4 text-sm font-semibold transition ${
                        selected
                          ? "border-[#527a43] bg-[#eaf2e5] text-[#234b32]"
                          : "border-[#d4dbd0] bg-[#fafbf8] hover:border-[#527a43]"
                      }`}
                    >
                      <span className="mr-2">
                        {selected ? "✓" : "+"}
                      </span>

                      {interest}
                    </button>
                  );
                })}
              </div>
            </div>

            <TripLocationFields
              originCity={originCity} onOriginChange={setOriginCity}
              distance={distance} onDistanceChange={setDistance}
              travelRate={travelRate} onTravelRateChange={setTravelRate}
            />

            {/* Crowd */}
            <div className="mb-10">
              <label className="mb-3 block text-sm font-bold">
                Crowd Preference
              </label>

              <div className="grid gap-3 md:grid-cols-3">
                {[
                  {
                    value: "low",
                    title: "Low Crowd",
                    description: "Preference saved; live crowd data is not available",
                  },
                  {
                    value: "medium",
                    title: "Balanced",
                    description: "Preference saved; crowd measurements are unavailable",
                  },
                  {
                    value: "high",
                    title: "Popular",
                    description: "Preference saved; visitor counts are not available",
                  },
                ].map((option) => {
                  const selected =
                    crowdPreference === option.value;

                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() =>
                        setCrowdPreference(option.value)
                      }
                      className={`rounded-2xl border p-5 text-left transition ${
                        selected
                          ? "border-[#234b32] bg-[#234b32] text-white"
                          : "border-[#d4dbd0] bg-[#fafbf8] hover:border-[#527a43]"
                      }`}
                    >
                      <div className="font-bold">
                        {option.title}
                      </div>

                      <div
                        className={`mt-1 text-xs leading-5 ${
                          selected
                            ? "text-white/75"
                            : "text-[#7a847b]"
                        }`}
                      >
                        {option.description}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Messages */}
            {error && (
              <div className="mb-6 rounded-2xl border border-red-200 bg-red-50 px-4 py-4 text-sm font-medium text-red-700">
                {error}
              </div>
            )}

            {message && (
              <div className="mb-6 rounded-2xl border border-green-200 bg-green-50 px-4 py-4 text-sm font-medium text-green-700">
                {message}
              </div>
            )}

            {/* Submit */}
            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-2xl bg-[#234b32] px-6 py-4 text-sm font-bold text-white transition hover:bg-[#183b26] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving
                ? "Saving Preferences..."
                : "Save My Preferences"}
            </button>
          </form>
        </div>
      </section>
    </main>
  );
}