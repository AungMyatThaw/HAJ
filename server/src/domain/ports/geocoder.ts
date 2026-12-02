import { definePort } from "../port.js";
import type { GeocodeResult, ReverseGeocodeResult } from "../geocode.js";

// The best match for an address, plus what kind of place it matched
// (e.g. "locality", "country"), so the service can reject vague matches.
export interface GeocodeMatch extends GeocodeResult {
  matchTypes: string[];
}

// Talks to the geocoding web API. The real one is infrastructure/google/geocoder.ts.
// Both methods return null when nothing matches, and throw when the request fails.
export interface Geocoder {
  findAddress(input: { address: string }): Promise<GeocodeMatch | null>;
  findPlace(input: {
    latitude: number;
    longitude: number;
    language: string;
  }): Promise<ReverseGeocodeResult | null>;
}

export const geocoder = definePort<Geocoder>("Geocoder");
