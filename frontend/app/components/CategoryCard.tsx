type CategoryCardProps = {
  icon: string;
  title: string;
};

export default function CategoryCard({
  icon,
  title,
}: CategoryCardProps) {
  return (
    <button className="group rounded-2xl border border-black/8 bg-[#f8f8f5] p-5 text-left transition duration-300 hover:-translate-y-1 hover:bg-[#171a15] hover:text-white hover:shadow-xl">
      <div className="text-2xl">{icon}</div>

      <p className="mt-4 text-sm font-semibold">
        {title}
      </p>
    </button>
  );
}