"use client";
import { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";
import type { Map as LeafletMap, LayerGroup } from "leaflet";
import { UNIVERSITY } from "@/lib/geo/geocode";
import type { LeadView } from "@/lib/listings/view";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const price = (n: number | null) => (n != null ? `₪${n.toLocaleString("he-IL")}` : "מחיר לא צוין");

/**
 * Real map (OpenStreetMap tiles through Leaflet). Shows the listings that pass the current filters and have a
 * position. Positions are street-level, so listings on the same street are fanned out slightly to stay clickable.
 */
const CAP = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z"/><path d="M22 10v6"/><path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5"/></svg>';

export function ListingMap({ leads, selectedId, onSelect, radiusKm, radiusLabel }: { leads: LeadView[]; selectedId: string | null; onSelect: (id: string) => void; radiusKm: number; radiusLabel?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<LeafletMap | null>(null);
  const layer = useRef<LayerGroup | null>(null);
  const ring = useRef<LayerGroup | null>(null);
  const select = useRef(onSelect);
  useEffect(() => { select.current = onSelect; }, [onSelect]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !box.current) return;
      if (!map.current) {
        map.current = L.map(box.current, { scrollWheelZoom: false }).setView([UNIVERSITY.lat, UNIVERSITY.lng], 14);
        // OpenStreetMap tiles, muted with a CSS filter (.leaflet-tile-pane) so streets recede and the university and listings stand out.
        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(map.current);
        ring.current = L.layerGroup().addTo(map.current);
        L.marker([UNIVERSITY.lat, UNIVERSITY.lng], { interactive: false, keyboard: false, zIndexOffset: 500, icon: L.divIcon({ className: "", iconSize: [0, 0], html: `<div class="map-uni"><span class="badge">${CAP}</span><span class="name">אוניברסיטת<br>בן-גוריון בנגב</span></div>` }) }).addTo(map.current);
        layer.current = L.layerGroup().addTo(map.current);
      }
      // Circle around the university: the distance chosen in the filter, or 1 km when no distance is set.
      ring.current!.clearLayers();
      const circle = L.circle([UNIVERSITY.lat, UNIVERSITY.lng], { radius: radiusKm * 1000, color: "#1b5243", weight: 2, opacity: 0.75, dashArray: "8 8", fillColor: "#2f8a6e", fillOpacity: 0.1, interactive: false }).addTo(ring.current!);
      L.marker([UNIVERSITY.lat + (radiusKm / 111.2), UNIVERSITY.lng], { interactive: false, keyboard: false, icon: L.divIcon({ className: "", iconSize: [0, 0], html: `<div class="map-ring-label">${radiusLabel ?? `${radiusKm} ק״מ מהאוניברסיטה`}</div>` }) }).addTo(ring.current!);
      const group = layer.current!;
      group.clearLayers();
      const located = leads.filter((l) => l.lat != null && l.lng != null);
      const seen = new Map<string, number>();
      const points: [number, number][] = [[UNIVERSITY.lat, UNIVERSITY.lng]];
      for (const l of located) {
        const key = `${l.lat!.toFixed(5)},${l.lng!.toFixed(5)}`;
        const n = seen.get(key) ?? 0;
        seen.set(key, n + 1);
        const angle = n * 2.4, r = n === 0 ? 0 : 0.00035 * Math.sqrt(n); // spiral around the shared street point
        const pos: [number, number] = [l.lat! + r * Math.cos(angle), l.lng! + r * Math.sin(angle)];
        points.push(pos);
        const m = L.marker(pos, { title: `${l.address}, ${price(l.monthlyRent)}`, zIndexOffset: l.id === selectedId ? 1000 : 0, icon: L.divIcon({ className: "", iconSize: [0, 0], html: `<div class="map-pin${l.id === selectedId ? " on" : ""}${l.state === "added" ? " added" : ""}"><span class="tag">${esc(price(l.monthlyRent))}</span><span class="dot"></span></div>` }) });
        m.on("click", () => select.current(l.id));
        m.addTo(group);
      }
      if (!selectedId) map.current.fitBounds(L.latLngBounds(points).extend(circle.getBounds()), { padding: [30, 30], maxZoom: 16 });
    })();
    return () => { cancelled = true; };
  }, [leads, selectedId, radiusKm, radiusLabel]);

  useEffect(() => () => { map.current?.remove(); map.current = null; layer.current = null; ring.current = null; }, []);

  return <div ref={box} className="h-full w-full" role="application" aria-label="מפת הדירות שמתאימות לסינון" />;
}
