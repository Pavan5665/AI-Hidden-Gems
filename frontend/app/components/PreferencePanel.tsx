"use client";

type Preference = {
  id: string;
  label: string;
  icon: string;
};

const preferences: Preference[] = [
  { id: "cafe", label: "Discovery Cafes", icon: "☕" },
  { id: "nature", label: "Nature", icon: "🌿" },
  { id: "art", label: "Art & Culture", icon: "🎨" },
  { id: "scenic", label: "Scenic Places", icon: "📸" },
  { id: "heritage", label: "Heritage", icon: "🏛️" },
  { id: "quiet", label: "Quiet Places", icon: "🌙" },
  { id: "unique", label: "Unique Places", icon: "✦" },
];

type PreferencePanelProps = {
  selectedPreferences: string[];
  onChange: (preferences: string[]) => void;
};

export default function PreferencePanel({
  selectedPreferences,
  onChange,
}: PreferencePanelProps) {
  const togglePreference = (id: string) => {
    if (selectedPreferences.includes(id)) {
      onChange(
        selectedPreferences.filter(
          (item) => item !== id
        )
      );
    } else {
      onChange([
        ...selectedPreferences,
        id,
      ]);
    }
  };

  return (
    <div className="rounded-[1.7rem] border border-black/10 bg-white p-6 shadow-sm">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#7b875d]">
          Personal discovery
        </p>

        <h3 className="mt-2 text-2xl font-semibold tracking-tight">
          What do you feel like discovering?
        </h3>

        <p className="mt-2 text-sm leading-6 text-[#777]">
          Select what interests you and HiddenGem will
          prioritize places that match your preferences.
        </p>
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {preferences.map((preference) => {
          const selected =
            selectedPreferences.includes(
              preference.id
            );

          return (
            <button
              key={preference.id}
              onClick={() =>
                togglePreference(
                  preference.id
                )
              }
              className={`rounded-2xl border p-4 text-left transition ${
                selected
                  ? "border-[#7b875d] bg-[#edf3e4] shadow-sm"
                  : "border-black/10 bg-[#fafaf7] hover:-translate-y-1 hover:shadow-md"
              }`}
            >
              <div className="flex items-center gap-3">
                <span className="text-2xl">
                  {preference.icon}
                </span>

                <span className="text-sm font-semibold">
                  {preference.label}
                </span>
              </div>

              {selected && (
                <p className="mt-3 text-xs font-semibold text-[#59663f]">
                  ✓ Selected
                </p>
              )}
            </button>
          );
        })}
      </div>

      {selectedPreferences.length > 0 && (
        <div className="mt-5 rounded-xl bg-[#f4f4ee] px-4 py-3 text-xs text-[#666]">
          HiddenGem will personalize your discovery
          results using{" "}
          <strong>
            {selectedPreferences.length}
          </strong>{" "}
          selected interests.
        </div>
      )}
    </div>
  );
}