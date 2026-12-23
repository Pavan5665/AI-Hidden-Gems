"use client";

import { useState } from "react";

export default function Navbar() {
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 border-b border-black/5 bg-[#f7f7f3]/90 backdrop-blur-xl">
      <div className="mx-auto flex h-20 max-w-7xl items-center justify-between px-5 md:px-10 lg:px-16">
        
        <a href="#" className="flex items-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#171a15] text-sm font-bold text-[#d9f99d]">
            ✦
          </span>

          <span className="text-xl font-bold tracking-tight">
            HiddenGem
          </span>
        </a>

        <nav className="hidden items-center gap-8 text-sm font-medium text-[#555] md:flex">
          <a href="#" className="transition hover:text-black">
            Explore
          </a>
          <a href="#" className="transition hover:text-black">
            Map
          </a>
          <a href="#" className="transition hover:text-black">
            For You
          </a>
          <a href="#" className="transition hover:text-black">
            Saved
          </a>
        </nav>

        <div className="hidden items-center gap-3 md:flex">
          <button className="px-4 py-2 text-sm font-semibold">
            Sign in
          </button>

          <button className="rounded-full bg-[#171a15] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-black">
            Get started
          </button>
        </div>

        <button
          onClick={() => setOpen(!open)}
          className="rounded-lg border border-black/10 bg-white px-3 py-2 md:hidden"
        >
          {open ? "✕" : "☰"}
        </button>
      </div>

      {open && (
        <div className="border-t border-black/5 bg-white px-5 py-5 md:hidden">
          <nav className="flex flex-col gap-5 text-sm font-medium">
            <a href="#">Explore</a>
            <a href="#">Map</a>
            <a href="#">For You</a>
            <a href="#">Saved</a>

            <div className="mt-2 border-t border-black/10 pt-5">
              <button className="w-full rounded-full bg-[#171a15] py-3 font-semibold text-white">
                Get started
              </button>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}