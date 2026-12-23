type GemCardProps = {
  image: string;
  match: string;
  title: string;
  location: string;
  distance: string;
  rating: string;
  tags: string[];
  description: string;
};

export default function GemCard({
  image,
  match,
  title,
  location,
  distance,
  rating,
  tags,
  description,
}: GemCardProps) {
  return (
    <article className="group overflow-hidden rounded-[1.7rem] border border-black/10 bg-white transition-all duration-500 hover:-translate-y-2 hover:shadow-2xl">

      {/* IMAGE */}
      <div className="relative h-80 overflow-hidden bg-[#dfe5d7]">

        <img
          src={image}
          alt={title}
          className="h-full w-full object-cover transition duration-700 group-hover:scale-105"
        />

        {/* Image overlay */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/10" />

        {/* AI Match */}
        <div className="absolute left-4 top-4 rounded-full bg-white/95 px-3 py-2 text-xs font-bold text-[#20251c] shadow-lg backdrop-blur">
          ✦ {match} AI match
        </div>

        {/* Save */}
        <button
          aria-label={`Save ${title}`}
          className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-white/90 text-lg shadow-lg backdrop-blur transition hover:scale-110 hover:bg-white"
        >
          ♡
        </button>

        {/* Bottom image information */}
        <div className="absolute bottom-4 left-4 right-4 flex items-end justify-between text-white">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.18em] text-white/70">
              Hidden gem
            </p>

            <p className="mt-1 text-sm font-medium">
              {location}
            </p>
          </div>

          <div className="rounded-full bg-black/40 px-3 py-1.5 text-xs backdrop-blur-md">
            {distance}
          </div>
        </div>
      </div>

      {/* CONTENT */}
      <div className="p-6">

        <div className="flex items-start justify-between gap-4">

          <div>
            <h3 className="text-xl font-semibold tracking-tight">
              {title}
            </h3>

            <p className="mt-1 text-sm text-[#888]">
              {location}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1 rounded-full bg-[#f4f4ee] px-3 py-1.5 text-xs font-semibold">
            ★ {rating}
          </div>
        </div>

        <p className="mt-4 text-sm leading-6 text-[#777]">
          {description}
        </p>

        <div className="mt-5 flex flex-wrap gap-2">
          {tags.map((tag) => (
            <span
              key={tag}
              className="rounded-full bg-[#f1f5e8] px-3 py-1.5 text-xs font-medium text-[#5f6d43]"
            >
              {tag}
            </span>
          ))}
        </div>

        <button className="mt-6 flex w-full items-center justify-between border-t border-black/10 pt-5 text-sm font-semibold transition">
          <span>View discovery</span>

          <span className="transition-transform duration-300 group-hover:translate-x-2">
            →
          </span>
        </button>
      </div>
    </article>
  );
}