"use client";

import { useEffect, useId, useState } from "react";
import { API_URL, authenticatedFetch } from "../api-config";

type City = { id: string; name: string; state: string };

export default function TripLocationFields({
  originCity, onOriginChange, distance, onDistanceChange, travelRate, onTravelRateChange,
}: {
  originCity: string;
  onOriginChange: (value: string) => void;
  distance: string;
  onDistanceChange: (value: string) => void;
  travelRate: string;
  onTravelRateChange: (value: string) => void;
}) {
  const id = useId();
  const [cities, setCities] = useState<City[]>([]);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await authenticatedFetch(`${API_URL}/trip/cities`, { signal: controller.signal });
        if (!response.ok) throw new Error("Starting cities could not be loaded.");
        const data = await response.json();
        setCities(data.results);
        setError("");
      } catch (reason) {
        if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "Unable to load cities.");
      }
    }
    void load();
    return () => controller.abort();
  }, [retry]);

  const selected = cities.find(city => city.id === originCity);
  const matches = cities.filter(city => `${city.name} ${city.state}`.toLowerCase().includes(search.trim().toLowerCase())).slice(0, 50);
  const options = selected && !matches.some(city => city.id === selected.id) ? [selected, ...matches] : matches;
  const inputClass = "planner-input mt-2 w-full rounded-xl border border-[#c5d1c1] bg-[#fffefa] px-3 py-3 text-sm text-[#173026]";

  return (
    <fieldset className="trip-location-fields relative mb-6 rounded-2xl bg-[#edf1e7] p-5 text-[#173026]">
      <legend className="rounded-lg bg-[#edf1e7] px-2 text-sm font-bold">Starting point and travel allowance</legend>
      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <label htmlFor={id + "-search"} className="text-sm font-semibold">Find your city</label>
          <input id={id + "-search"} value={search} onChange={event => setSearch(event.target.value)}
            placeholder="Search city or state" className={inputClass} />
          <label htmlFor={id + "-city"} className="mt-3 block text-sm font-semibold">Starting city</label>
          <select id={id + "-city"} value={originCity} onChange={event => onOriginChange(event.target.value)} className={inputClass}>
            <option value="">All India — no starting city</option>
            {options.map(city => <option key={city.id} value={city.id}>{city.name}, {city.state}</option>)}
          </select>
          {search && !matches.length && <p className="mt-2 text-xs">No matching cities. Try a nearby town.</p>}
          {error && <p role="alert" className="mt-2 text-sm">{error} <button type="button" className="underline" onClick={() => setRetry(value => value + 1)}>Retry</button></p>}
          <p className="mt-2 text-xs">City coordinates from <a className="underline" href="https://www.geonames.org/" target="_blank" rel="noreferrer">GeoNames</a>, CC BY 4.0.</p>
        </div>
        <div>
          <label htmlFor={id + "-distance"} className="text-sm font-semibold">Maximum distance (km)</label>
          <input id={id + "-distance"} type="number" min="0" max="20000" step="any" value={distance}
            onChange={event => onDistanceChange(event.target.value)} placeholder="300" className={inputClass} />
          <p className="mt-2 text-xs leading-5">Straight-line radius from the city centre. Leave blank or enter 0 for any distance.</p>
          <label htmlFor={id + "-rate"} className="mt-3 block text-sm font-semibold">Travel allowance (₹/km per traveller)</label>
          <input id={id + "-rate"} type="number" min="0" max="100" step="0.1" value={travelRate}
            onChange={event => onTravelRateChange(event.target.value)} className={inputClass} />
          <p className="mt-2 text-xs leading-5">Estimated return travel uses distance × 1.3 for detours × 2 × this allowance. Adjust it for your transport plan.</p>
        </div>
      </div>
    </fieldset>
  );
}
