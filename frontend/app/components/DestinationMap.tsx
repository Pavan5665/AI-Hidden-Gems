"use client";

import { useId, useState } from "react";
import { QRCodeCanvas } from "qrcode.react";

export default function DestinationMap({
  name,
  latitude,
  longitude,
  verified,
}: {
  name: string;
  latitude: number;
  longitude: number;
  verified: boolean;
}) {
  const [showNavigation, setShowNavigation] = useState(false);
  const panelId = useId();
  const destination = `${latitude},${longitude}`;
  const directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}`;
  const navigationUrl = `${directionsUrl}&dir_action=navigate`;

  return (
    <div className="map-preview mt-8 overflow-hidden rounded-[24px] border border-[#dfe5d9] bg-[#ecf0e8]">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
        <div>
          <p className="text-[10px] font-black uppercase tracking-[.16em] text-[#183126]">Location on map</p>
          <p className="mt-1 text-[11px] text-[#6b806f]">
            {verified
              ? "Verified coordinate reference"
              : "Source-provided reference; entrance and road access are not field-verified"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href={directionsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-full bg-[#173026] px-5 py-3 text-[10px] font-bold uppercase tracking-[.12em] text-white"
          >Get directions ↗</a>
          <button
            type="button"
            aria-expanded={showNavigation}
            aria-controls={panelId}
            onClick={() => setShowNavigation(current => !current)}
            className="rounded-full bg-[#d9f6a0] px-5 py-3 text-[10px] font-bold uppercase tracking-[.12em] text-[#173026]"
          >Start navigation</button>
        </div>
        <p className="w-full text-xs leading-5 text-[#536659]">
          Preview your route with Get directions. Start navigation helps you open live guidance on your phone.
        </p>
      </div>

      {showNavigation && (
        <div id={panelId} className="border-t border-[#dfe5d9] bg-[#fffefa] p-5">
          <div className="flex flex-col items-start gap-5 sm:flex-row">
            <QRCodeCanvas
              value={navigationUrl}
              size={216}
              marginSize={4}
              level="M"
              role="img"
              aria-label={`Scan to navigate to ${name} in Google Maps`}
              className="max-w-full shrink-0 rounded-xl"
            />
            <div className="min-w-0">
              <h4 className="text-lg font-bold text-[#173026]">Navigate to {name}</h4>
              <p className="mt-2 text-sm leading-6 text-[#536659]">
                Scan this code with your phone camera and open the link in Google Maps.
                Allow location access, then tap Start if a route preview appears.
              </p>
              <p className="mt-2 text-sm leading-6 text-[#536659]">
                Already on your phone? Open Google Maps below.
                Desktop browsers show a route preview.
              </p>
              <a
                href={navigationUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-4 inline-flex rounded-full bg-[#173026] px-5 py-3 text-sm font-bold text-white"
              >Open Google Maps ↗</a>
            </div>
          </div>
        </div>
      )}

      <iframe
        title={`Map of ${name}`}
        loading="lazy"
        className="h-64 w-full border-0 md:h-72"
        referrerPolicy="no-referrer"
        src={`https://www.openstreetmap.org/export/embed.html?bbox=${longitude - .08}%2C${latitude - .05}%2C${longitude + .08}%2C${latitude + .05}&layer=mapnik&marker=${latitude}%2C${longitude}`}
      />
    </div>
  );
}
