import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';

// Fix for Leaflet default icon issues in bundlers
// @ts-ignore
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

interface HealthMapProps {
  center: [number, number];
  zoom?: number;
  markers?: { position: [number, number]; label: string }[];
}

export default function HealthMap({ center, zoom = 13, markers = [] }: HealthMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    const validLat = Number.isFinite(center[0]) ? center[0] : 20.2961;
    const validLng = Number.isFinite(center[1]) ? center[1] : 85.8245;

    if (mapRef.current) {
      mapRef.current.remove();
      mapRef.current = null;
    }

    const map = L.map(containerRef.current, {
      center: [validLat, validLng],
      zoom,
      scrollWheelZoom: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);

    markers.forEach((marker) => {
      if (Number.isFinite(marker.position[0]) && Number.isFinite(marker.position[1])) {
        L.marker(marker.position).addTo(map).bindPopup(
          `<div style="font-weight:700;font-size:12px;">${String(marker.label).replace(/</g, '&lt;').replace(/>/g, '&gt;')}</div>`
        );
      }
    });

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [center[0], center[1], zoom, JSON.stringify(markers)]);

  return (
    <div
      ref={containerRef}
      className="w-full h-full rounded-2xl overflow-hidden border border-slate-200 shadow-inner z-0"
    />
  );
}
