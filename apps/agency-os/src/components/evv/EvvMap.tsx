import { useEffect, useRef, useState } from "react";

/* Real map via Leaflet + OpenStreetMap tiles (no API key). Loaded lazily
   from CDN; if tiles/scripts fail, coordinates panel below still shows. */
declare global { interface Window { L?: any } }

function loadLeaflet(): Promise<any> {
  if (window.L) return Promise.resolve(window.L);
  return new Promise((resolve, reject) => {
    if (!document.querySelector('link[data-leaflet]')) {
      const css = document.createElement("link");
      css.rel = "stylesheet"; css.dataset.leaflet = "1";
      css.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
      document.head.appendChild(css);
    }
    const s = document.createElement("script");
    s.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
    s.onload = () => resolve(window.L);
    s.onerror = reject;
    document.head.appendChild(s);
  });
}

export default function EvvMap({ visit }: { visit: Record<string, any> }) {
  const ref = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const inLat = Number(visit.clock_in_lat), inLng = Number(visit.clock_in_lng);
  const outLat = Number(visit.clock_out_lat), outLng = Number(visit.clock_out_lng);
  const homeLat = Number(visit.client_lat), homeLng = Number(visit.client_lng);
  const hasIn = Number.isFinite(inLat) && Number.isFinite(inLng);
  const hasOut = Number.isFinite(outLat) && Number.isFinite(outLng);
  const hasHome = Number.isFinite(homeLat) && Number.isFinite(homeLng);
  const accIn = visit.clock_in_accuracy_m != null ? Number(visit.clock_in_accuracy_m) : null;
  const accOut = visit.clock_out_accuracy_m != null ? Number(visit.clock_out_accuracy_m) : null;
  const demoAcc = accIn == null;
  const geofenceM = (Number(visit.geofence_threshold_ft) || 100) * 0.3048;

  useEffect(() => {
    if (!hasIn || !ref.current) return;
    let map: any;
    loadLeaflet().then((L) => {
      if (!ref.current) return;
      map = L.map(ref.current, { scrollWheelZoom: true });
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        maxZoom: 19,
      }).addTo(map);
      const pts: any[] = [];
      if (hasHome) {
        L.marker([homeLat, homeLng]).addTo(map).bindPopup(`Client home<br/>${visit.client_address || visit.client_name || ""}`);
        L.circle([homeLat, homeLng], { radius: geofenceM, color: "#4fdbc8", weight: 2, fillOpacity: 0.08 })
          .addTo(map).bindTooltip(`Geofence ${Math.round(geofenceM / 0.3048)} ft`);
        pts.push([homeLat, homeLng]);
      }
      L.marker([inLat, inLng]).addTo(map)
        .bindPopup(`Clock-in ${visit.start_time || ""}<br/>${inLat.toFixed(6)}, ${inLng.toFixed(6)}<br/>Accuracy: ${accIn != null ? `±${Math.round(accIn)} m (device)` : "not reported — ±30 m estimate circle"}`);
      L.circle([inLat, inLng], { radius: accIn ?? 30, color: "#7bd0ff", weight: 2, fillOpacity: 0.18 })
        .addTo(map).bindTooltip(accIn != null ? `GPS margin of error ±${Math.round(accIn)} m` : "Estimated margin of error ±30 m (device accuracy not reported)");
      pts.push([inLat, inLng]);
      if (hasOut) {
        L.marker([outLat, outLng]).addTo(map)
          .bindPopup(`Clock-out ${visit.end_time || ""}<br/>${outLat.toFixed(6)}, ${outLng.toFixed(6)}<br/>Accuracy: ${accOut != null ? `±${Math.round(accOut)} m` : "not reported"}`);
        if (accOut != null) L.circle([outLat, outLng], { radius: accOut, color: "#e0b252", weight: 2, fillOpacity: 0.15 }).addTo(map);
        L.polyline([[inLat, inLng], [outLat, outLng]], { color: "#bec8d2", dashArray: "4 4" }).addTo(map);
        pts.push([outLat, outLng]);
      }
      if (hasHome) L.polyline([[homeLat, homeLng], [inLat, inLng]], { color: "#ffb4ab", weight: 1.5 }).addTo(map);
      map.fitBounds(pts, { padding: [40, 40], maxZoom: 18 });
      setTimeout(() => map?.invalidateSize(), 150);
    }).catch(() => setFailed(true));
    return () => { map?.remove(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visit.id, visit.shift_id]);

  if (!hasIn) return <div className="border border-dashed border-[#3e4850] p-4 text-[11px] text-[#88929b]">No GPS coordinates on this visit record — map unavailable. Method: {visit.verification_method || "—"}</div>;
  return (
    <div>
      {failed ? (
        <div className="flex h-64 items-center justify-center border border-[#3e4850] bg-[#0b0e12] text-xs text-[#88929b]">Map tiles failed to load — coordinates below are from the visit record.</div>
      ) : (
        <div ref={ref} className="z-0 h-72 w-full border border-[#3e4850]" aria-label="EVV GPS map" />
      )}
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[10px] text-[#bec8d2]">
        <span><span className="text-[#7bd0ff]">●</span> Clock-in pin + accuracy circle {demoAcc ? "(±30 m estimate — device did not report accuracy)" : `(±${Math.round(accIn!)} m)`}</span>
        {hasHome ? <span><span className="text-[#4fdbc8]">●</span> Client home + {Math.round(geofenceM / 0.3048)} ft geofence</span>
          : <span className="text-[#e0b252]">Client home coordinates not on record — geofence circle unavailable for legacy visits</span>}
        {hasOut && <span><span className="text-[#e0b252]">●</span> Clock-out</span>}
        {visit.distance_ft != null && <span>Distance to home: {Math.round(Number(visit.distance_ft))} ft</span>}
      </div>
    </div>
  );
}
