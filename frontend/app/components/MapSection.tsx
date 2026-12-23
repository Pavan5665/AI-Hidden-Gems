"use client";

import { API_URL } from "../api-config";

import { useState } from "react";

type Recommendation = {
  ID: number;
  Destination: string;
  State: string;
  District: string;
  Type: string;
  "2-Day Budget": string;
  "3-Day Budget": string;
  "4-Day Budget": string;
  "Popularity Score": number;
  "Hidden Gem Score": number;
  "Crowd Level": number;
  "Best Season": string;
  "Primary Activity": string;
  "Recommendation Score": number;
  Category: string;
  "Estimated Budget": number;
  "AI Score": number;
};

function getDestinationImage(destination: string) {
  const name = destination.toLowerCase();

  if (name.includes("netarhat")) {
    return "https://images.unsplash.com/photo-1500534623283-312aade485b7?auto=format&fit=crop&w=1200&q=80";
  }

  if (name.includes("saputara")) {
    return "https://images.unsplash.com/photo-1501785888041-af3ef285b470?auto=format&fit=crop&w=1200&q=80";
  }

  if (name.includes("malshej")) {
    return "https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=1200&q=80";
  }

  if (name.includes("araku")) {
    return "https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=1200&q=80";
  }

  return "https://images.unsplash.com/photo-1469474968028-56623f02e42e?auto=format&fit=crop&w=1200&q=80";
}

export default function Home() {
  const [budget, setBudget] = useState("50000");
  const [days, setDays] = useState("3");
  const [activity, setActivity] = useState("");
  const [destinationType, setDestinationType] = useState("");
  const [season, setSeason] = useState("");

  const [recommendations, setRecommendations] = useState<
    Recommendation[]
  >([]);

  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  const [selectedDestination, setSelectedDestination] =
    useState<Recommendation | null>(null);

  async function findHiddenGems() {
    if (!budget || Number(budget) <= 0) {
      setMessage("Please enter a valid budget.");
      return;
    }

    if (!days || Number(days) <= 0) {
      setMessage("Please enter a valid number of days.");
      return;
    }

    setLoading(true);
    setMessage("");
    setRecommendations([]);

    try {
      const params = new URLSearchParams();

      params.append("budget", budget);

      // FastAPI expects "duration", not "days".
      params.append("duration", days);

      if (activity) {
        params.append("activity", activity);
      }

      if (destinationType) {
        params.append("destination_type", destinationType);
      }

      if (season) {
        params.append("season", season);
      }

      const url =
        `${API_URL}/recommend?` +
        params.toString();

      console.log("Calling FastAPI:", url);

      const response = await fetch(url);

      if (!response.ok) {
        const errorText = await response.text();
        console.error(
          "FastAPI error:",
          response.status,
          errorText
        );

        throw new Error("Unable to get recommendations");
      }

      const data = await response.json();

      if (data.count === 0) {
        setMessage(
          data.message ||
            "No destinations found within your selected budget."
        );
        return;
      }

      setRecommendations(data.recommendations || []);
    } catch (error) {
      console.error(error);

      setMessage(
        "Unable to connect to the backend. Please make sure FastAPI is running on port 8000."
      );
    } finally {
      setLoading(false);
    }
  }

  function resetSearch() {
    setBudget("50000");
    setDays("3");
    setActivity("");
    setDestinationType("");
    setSeason("");
    setRecommendations([]);
    setMessage("");
    setSelectedDestination(null);
  }

  function formatBudget(value: number) {
    return "₹" + Math.round(value).toLocaleString("en-IN");
  }

  return (
    <main className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 text-white">
      <header className="border-b border-white/10 bg-black/20 backdrop-blur-xl">
        <div className="mx-auto max-w-7xl px-6 py-5">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-500 text-xl shadow-lg">
                ✦
              </div>

              <div>
                <h1 className="text-2xl font-extrabold">
                  AI Hidden Gem Discovery
                </h1>

                <p className="text-sm text-slate-400">
                  Discover unique destinations based on your preferences
                </p>
              </div>
            </div>

            <div className="rounded-full border border-emerald-400/20 bg-emerald-400/10 px-4 py-2 text-sm font-semibold text-emerald-300">
              AI-Powered Travel Recommendations
            </div>
          </div>
        </div>
      </header>

      <section className="mx-auto max-w-7xl px-6 pb-8 pt-12">
        <div className="max-w-3xl">
          <div className="mb-4 inline-flex rounded-full border border-emerald-400/20 bg-emerald-400/10 px-4 py-2 text-sm font-semibold text-emerald-300">
            🌿 Find places beyond the usual tourist spots
          </div>

          <h2 className="text-4xl font-black tracking-tight md:text-6xl">
            Your next
            <span className="text-emerald-400">
              {" "}
              hidden gem{" "}
            </span>
            is waiting.
          </h2>

          <p className="mt-5 max-w-2xl text-lg leading-8 text-slate-300">
            Tell us your budget, trip duration, preferred activity,
            destination type and season. Our AI recommendation system will
            find destinations that match your travel preferences.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-6">
        <div className="rounded-3xl border border-white/10 bg-white/5 p-6 shadow-2xl backdrop-blur-xl md:p-8">
          <div className="mb-6">
            <h3 className="text-xl font-bold">
              Plan your discovery
            </h3>

            <p className="mt-1 text-sm text-slate-400">
              Enter your requirements and let AI find suitable destinations.
            </p>
          </div>

          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-5">
            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-300">
                Maximum Budget
              </label>

              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400">
                  ₹
                </span>

                <input
                  type="number"
                  min="1"
                  value={budget}
                  onChange={(e) => setBudget(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-slate-950/70 px-4 py-3 pl-9 text-white outline-none focus:border-emerald-400"
                  placeholder="50000"
                />
              </div>
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-300">
                Trip Duration
              </label>

              <input
                type="number"
                min="1"
                value={days}
                onChange={(e) => setDays(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-slate-950/70 px-4 py-3 text-white outline-none focus:border-emerald-400"
                placeholder="3"
              />

              <p className="mt-1 text-xs text-slate-500">
                Number of days
              </p>
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-300">
                Activity
              </label>

              <select
                value={activity}
                onChange={(e) => setActivity(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-slate-950/70 px-4 py-3 text-white outline-none focus:border-emerald-400"
              >
                <option value="">Any Activity</option>
                <option value="Trekking">Trekking</option>
                <option value="Photography">Photography</option>
                <option value="Sightseeing">Sightseeing</option>
                <option value="Camping">Camping</option>
                <option value="Wildlife Safari">
                  Wildlife Safari
                </option>
                <option value="Water Sports">
                  Water Sports
                </option>
                <option value="Heritage Walk">
                  Heritage Walk
                </option>
                <option value="Nature Walk">Nature Walk</option>
                <option value="Road Trip">Road Trip</option>
                <option value="Bird Watching">
                  Bird Watching
                </option>
                <option value="Sunrise">Sunrise</option>
                <option value="Local Food">Local Food</option>
              </select>
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-300">
                Destination Type
              </label>

              <select
                value={destinationType}
                onChange={(e) =>
                  setDestinationType(e.target.value)
                }
                className="w-full rounded-xl border border-white/10 bg-slate-950/70 px-4 py-3 text-white outline-none focus:border-emerald-400"
              >
                <option value="">Any Type</option>
                <option value="Hill Station">
                  Hill Station
                </option>
                <option value="Valley">Valley</option>
                <option value="Cultural">Cultural</option>
                <option value="Heritage">Heritage</option>
                <option value="Wildlife">Wildlife</option>
                <option value="Waterfall">Waterfall</option>
                <option value="Beach">Beach</option>
                <option value="Forest">Forest</option>
                <option value="Lake">Lake</option>
                <option value="Adventure">Adventure</option>
                <option value="Trekking">Trekking</option>
              </select>
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-300">
                Travel Season
              </label>

              <select
                value={season}
                onChange={(e) => setSeason(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-slate-950/70 px-4 py-3 text-white outline-none focus:border-emerald-400"
              >
                <option value="">Any Season</option>
                <option value="October">October</option>
                <option value="November">November</option>
                <option value="December">December</option>
                <option value="January">January</option>
                <option value="February">February</option>
                <option value="March">March</option>
                <option value="April">April</option>
                <option value="May">May</option>
                <option value="June">June</option>
                <option value="July">July</option>
                <option value="August">August</option>
                <option value="September">September</option>
              </select>
            </div>
          </div>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <button
              onClick={findHiddenGems}
              disabled={loading}
              className="rounded-xl bg-emerald-500 px-6 py-3.5 font-bold text-white shadow-lg transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading
                ? "Finding Hidden Gems..."
                : "✦ Find Hidden Gems"}
            </button>

            <button
              onClick={resetSearch}
              className="rounded-xl border border-white/10 bg-white/5 px-6 py-3.5 font-semibold text-slate-200 transition hover:bg-white/10"
            >
              Reset
            </button>
          </div>

          {message && (
            <div className="mt-5 rounded-xl border border-amber-400/20 bg-amber-400/10 px-4 py-3 text-sm text-amber-200">
              {message}
            </div>
          )}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-6 py-12">
        {recommendations.length > 0 && (
          <div>
            <div className="mb-7 flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
              <div>
                <p className="text-sm font-semibold uppercase tracking-widest text-emerald-400">
                  AI Recommendations
                </p>

                <h3 className="mt-1 text-3xl font-extrabold">
                  Hidden gems for your trip
                </h3>

                <p className="mt-2 text-sm text-slate-400">
                  Showing {recommendations.length} destinations matched to
                  your preferences.
                </p>
              </div>

              <div className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm text-slate-300">
                {days} day trip • ₹
                {Number(budget).toLocaleString("en-IN")} max
              </div>
            </div>

            <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
              {recommendations.map((place) => (
                <article
                  key={place.ID}
                  className="group overflow-hidden rounded-3xl border border-white/10 bg-white/5 shadow-xl backdrop-blur-xl transition duration-300 hover:-translate-y-1 hover:border-emerald-400/30"
                >
                  <div className="relative h-56 overflow-hidden">
                    <img
                      src={getDestinationImage(place.Destination)}
                      alt={place.Destination}
                      className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                    />

                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-transparent" />

                    <div className="absolute left-4 top-4">
                      <span
                        className={
                          "rounded-full px-3 py-1.5 text-xs font-bold " +
                          (place.Category === "Hidden Gem"
                            ? "bg-emerald-500 text-white"
                            : "bg-white/90 text-slate-800")
                        }
                      >
                        {place.Category}
                      </span>
                    </div>

                    {place["AI Score"] !== undefined && (
                      <div className="absolute right-4 top-4 rounded-2xl border border-white/20 bg-black/50 px-3 py-2 text-center backdrop-blur-md">
                        <div className="text-xs text-slate-300">
                          AI Score
                        </div>

                        <div className="text-xl font-black text-emerald-300">
                          {place["AI Score"]}
                        </div>
                      </div>
                    )}

                    <div className="absolute bottom-4 left-4 right-4">
                      <h4 className="text-2xl font-extrabold text-white">
                        {place.Destination}
                      </h4>

                      <p className="mt-1 text-sm text-slate-200">
                        {place.District}, {place.State}
                      </p>
                    </div>
                  </div>

                  <div className="p-5">
                    <div className="grid grid-cols-2 gap-3">
                      <div className="rounded-2xl bg-black/20 p-3">
                        <p className="text-xs text-slate-500">
                          Hidden Gem Score
                        </p>

                        <p className="mt-1 text-lg font-bold text-emerald-300">
                          {place["Hidden Gem Score"]}/100
                        </p>
                      </div>

                      <div className="rounded-2xl bg-black/20 p-3">
                        <p className="text-xs text-slate-500">
                          Crowd Level
                        </p>

                        <p className="mt-1 text-lg font-bold text-white">
                          {place["Crowd Level"]}/100
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 space-y-2 text-sm">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400">
                          Type
                        </span>

                        <span className="font-semibold text-slate-200">
                          {place.Type}
                        </span>
                      </div>

                      <div className="flex items-center justify-between">
                        <span className="text-slate-400">
                          Activity
                        </span>

                        <span className="font-semibold text-slate-200">
                          {place["Primary Activity"]}
                        </span>
                      </div>

                      <div className="flex items-center justify-between">
                        <span className="text-slate-400">
                          Best Season
                        </span>

                        <span className="font-semibold text-slate-200">
                          {place["Best Season"]}
                        </span>
                      </div>
                    </div>

                    <div className="mt-5 rounded-2xl border border-emerald-400/10 bg-emerald-400/5 p-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-xs text-slate-400">
                            Estimated trip budget
                          </p>

                          <p className="mt-1 text-xl font-extrabold text-white">
                            {formatBudget(
                              place["Estimated Budget"]
                            )}
                          </p>
                        </div>

                        <div className="text-right">
                          <p className="text-xs text-slate-400">
                            Recommendation
                          </p>

                          <p className="mt-1 font-bold text-emerald-300">
                            {place["Recommendation Score"].toFixed(1)}
                          </p>
                        </div>
                      </div>
                    </div>

                    <button
                      onClick={() =>
                        setSelectedDestination(place)
                      }
                      className="mt-5 w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 font-bold text-white transition hover:bg-emerald-500"
                    >
                      View Details
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </div>
        )}

        {!loading &&
          recommendations.length === 0 &&
          !message && (
            <div className="rounded-3xl border border-dashed border-white/10 bg-white/5 px-6 py-16 text-center">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-500/10 text-3xl">
                🧭
              </div>

              <h3 className="mt-5 text-2xl font-bold">
                Ready to discover something different?
              </h3>

              <p className="mx-auto mt-3 max-w-xl text-slate-400">
                Enter your travel preferences above and the AI recommendation
                system will search through the destination dataset for suitable
                hidden gems.
              </p>
            </div>
          )}
      </section>

      {selectedDestination && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-white/10 bg-slate-950 shadow-2xl">
            <div className="relative h-64">
              <img
                src={getDestinationImage(
                  selectedDestination.Destination
                )}
                alt={selectedDestination.Destination}
                className="h-full w-full object-cover"
              />

              <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-transparent to-transparent" />

              <button
                onClick={() =>
                  setSelectedDestination(null)
                }
                className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-black/60 text-xl text-white backdrop-blur-md"
              >
                ×
              </button>

              <div className="absolute bottom-5 left-6">
                <p className="text-sm font-semibold text-emerald-300">
                  {selectedDestination.Category}
                </p>

                <h3 className="mt-1 text-3xl font-black">
                  {selectedDestination.Destination}
                </h3>

                <p className="mt-1 text-slate-300">
                  {selectedDestination.District},{" "}
                  {selectedDestination.State}
                </p>
              </div>
            </div>

            <div className="p-6">
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="rounded-2xl bg-white/5 p-4">
                  <p className="text-xs text-slate-500">
                    AI Score
                  </p>

                  <p className="mt-1 text-2xl font-black text-emerald-300">
                    {selectedDestination["AI Score"] ?? "-"}
                  </p>
                </div>

                <div className="rounded-2xl bg-white/5 p-4">
                  <p className="text-xs text-slate-500">
                    Hidden Gem
                  </p>

                  <p className="mt-1 text-2xl font-black text-white">
                    {selectedDestination["Hidden Gem Score"]}
                  </p>
                </div>

                <div className="rounded-2xl bg-white/5 p-4">
                  <p className="text-xs text-slate-500">
                    Crowd Level
                  </p>

                  <p className="mt-1 text-2xl font-black text-white">
                    {selectedDestination["Crowd Level"]}
                  </p>
                </div>
              </div>

              <div className="mt-6 space-y-4">
                <div className="flex justify-between border-b border-white/10 pb-3">
                  <span className="text-slate-400">
                    Destination Type
                  </span>

                  <span className="font-semibold">
                    {selectedDestination.Type}
                  </span>
                </div>

                <div className="flex justify-between border-b border-white/10 pb-3">
                  <span className="text-slate-400">
                    Primary Activity
                  </span>

                  <span className="font-semibold">
                    {selectedDestination["Primary Activity"]}
                  </span>
                </div>

                <div className="flex justify-between border-b border-white/10 pb-3">
                  <span className="text-slate-400">
                    Best Season
                  </span>

                  <span className="font-semibold">
                    {selectedDestination["Best Season"]}
                  </span>
                </div>

                <div className="flex justify-between border-b border-white/10 pb-3">
                  <span className="text-slate-400">
                    Estimated Trip Budget
                  </span>

                  <span className="font-bold text-emerald-300">
                    {formatBudget(
                      selectedDestination["Estimated Budget"]
                    )}
                  </span>
                </div>

                <div className="flex justify-between border-b border-white/10 pb-3">
                  <span className="text-slate-400">
                    Recommendation Score
                  </span>

                  <span className="font-semibold">
                    {selectedDestination[
                      "Recommendation Score"
                    ].toFixed(1)}
                  </span>
                </div>
              </div>

              <div className="mt-6 rounded-2xl border border-emerald-400/10 bg-emerald-400/5 p-5">
                <h4 className="font-bold text-emerald-300">
                  Why this destination?
                </h4>

                <p className="mt-2 text-sm leading-6 text-slate-300">
                  This destination was selected because it fits your
                  budget and trip duration while matching the available
                  travel preferences. The recommendation score combines
                  preference matching, budget suitability, hidden-gem quality,
                  crowd level and recommendation quality.
                </p>
              </div>

              <button
                onClick={() =>
                  setSelectedDestination(null)
                }
                className="mt-6 w-full rounded-xl bg-emerald-500 px-5 py-3 font-bold text-white transition hover:bg-emerald-400"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      <footer className="border-t border-white/10 bg-black/20">
        <div className="mx-auto max-w-7xl px-6 py-6 text-center text-sm text-slate-500">
          AI Hidden Gem Discovery · MCA Project
        </div>
      </footer>
    </main>
  );
}
