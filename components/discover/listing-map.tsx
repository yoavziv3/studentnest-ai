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
export function ListingMap({ leads, selectedId, onSelect }: { leads: LeadView[]; selectedId: string | null; onSelect: (id: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<LeafletMap | null>(null);
  const layer = useRef<LayerGroup | null>(null);
  const select = useRef(onSelect);
  useEffect(() => { select.current = onSelect; }, [onSelect]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !box.current) return;
      if (!map.current) {
        map.current = L.map(box.current, { scrollWheelZoom: false }).setView([UNIVERSITY.lat, UNIVERSITY.lng], 14);
        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(map.current);
        L.marker([UNIVERSITY.lat, UNIVERSITY.lng], { interactive: false, keyboard: false, icon: L.divIcon({ className: "", iconSize: [0, 0], html: `<div class="map-uni">🎓 ${esc(UNIVERSITY.name)}</div>` }) }).addTo(map.current);
        layer.current = L.layerGroup().addTo(map.current);
      }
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
        const m = L.marker(pos, { title: `${l.address}, ${price(l.monthlyRent)}`, zIndexOffset: l.id === selectedId ? 1000 : 0, icon: L.divIcon({ className: "", iconSize: [0, 0], html: `<div class="map-pin${l.id === selectedId ? " on" : ""}${l.state === "added" ? " added" : ""}">${esc(price(l.monthlyRent))}</div>` }) });
        m.on("click", () => select.current(l.id));
        m.addTo(group);
      }
      if (points.length > 1 && !selectedId) map.current.fitBounds(L.latLngBounds(points), { padding: [40, 40], maxZoom: 16 });
    })();
    return () => { cancelled = true; };
  }, [leads, selectedId]);

  useEffect(() => () => { map.current?.remove(); map.current = null; layer.current = null; }, []);

  return <div ref={box} className="h-full w-full" role="application" aria-label="מפת הדירות שמתאימות לסינון" />;
}
