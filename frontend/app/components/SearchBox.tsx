"use client";

import { useState } from "react";

export default function SearchBox() {
  const [location, setLocation] = useState("");
  const [interest, setInterest] = useState("");

  return (
    <div className="rounded-[1.5rem] border border-black/10 bg-white p-2 shadow-[0_20px_60px_rgba(0,0,0,0.08)]">
      <div className="grid gap-2 md:grid-cols-[1fr_1fr_auto]">
        
        <div className="rounded-2xl bg-[#f5f5f1] px-5 py-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#999]">
            Location
          </p>

          <input
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="Where are you?"
            className="mt-1 w-full bg-transparent text-sm font-semibold outline-none placeholder:text-[#999]"
          />
        </div>

        <div className="rounded-2xl bg-[#f5f5f1] px-5 py-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#999]">
            Looking for
          </p>

          <input
            value={interest}
            onChange={(e) => setInterest(e.target.value)}
            placeholder="Cafés, nature, food..."
            className="mt-1 w-full bg-transparent text-sm font-semibold outline-none placeholder:text-[#999]"
          />
        </div>

        <button className="rounded-2xl bg-[#171a15] px-7 py-4 text-sm font-semibold text-white transition hover:bg-black md:min-w-[145px]">
          Discover ✦
        </button>
      </div>
    </div>
  );
}