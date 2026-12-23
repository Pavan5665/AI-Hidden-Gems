export default function Footer() {
  return (
    <footer className="border-t border-black/8 bg-white px-5 py-12 md:px-10 lg:px-16">
      <div className="mx-auto flex max-w-7xl flex-col justify-between gap-8 md:flex-row md:items-center">
        
        <div>
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#171a15] text-sm text-[#d9f99d]">
              ✦
            </span>

            <span className="font-bold">
              HiddenGem
            </span>
          </div>

          <p className="mt-3 max-w-sm text-sm text-[#888]">
            AI-powered discovery for places that deserve to be found.
          </p>
        </div>

        <div className="flex flex-wrap gap-6 text-sm text-[#666]">
          <a href="#" className="hover:text-black">
            About
          </a>

          <a href="#" className="hover:text-black">
            How it works
          </a>

          <a href="#" className="hover:text-black">
            Privacy
          </a>

          <a href="#" className="hover:text-black">
            Contact
          </a>
        </div>
      </div>

      <div className="mx-auto mt-10 max-w-7xl border-t border-black/8 pt-6 text-xs text-[#999]">
        © 2026 HiddenGem. Discover beyond the obvious.
      </div>
    </footer>
  );
}