import { describe, expect, it } from "vitest";
import { addressVariants, distanceKm, kmFromUniversity, UNIVERSITY } from "@/lib/geo/geocode";

describe("geocoding helpers", () => {
  it("tries the address as written, then without the house number, then without a street-type word", () => {
    expect(addressVariants("סמטת יודפת 8")).toEqual(["סמטת יודפת 8", "סמטת יודפת", "יודפת"]);
    expect(addressVariants("אברהם אבינו 37")).toEqual(["אברהם אבינו 37", "אברהם אבינו"]);
    expect(addressVariants("רחוב רגר 12א, שכונה ד׳")).toEqual(["רחוב רגר 12א", "רחוב רגר", "רגר"]);
    expect(addressVariants("התלמוד")).toEqual(["התלמוד"]);
  });

  it("computes straight-line distance in kilometres", () => {
    expect(distanceKm(UNIVERSITY, UNIVERSITY)).toBe(0);
    // one hundredth of a degree of latitude is about 1.11 km
    expect(distanceKm(UNIVERSITY, { lat: UNIVERSITY.lat + 0.01, lng: UNIVERSITY.lng })).toBeCloseTo(1.11, 1);
    expect(kmFromUniversity({ lat: 31.2612, lng: 34.79385 })).toBe(0.8);
  });
});
