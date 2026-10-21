import { useEffect, useRef } from "react";
import { setOptions, importLibrary } from "@googlemaps/js-api-loader";

interface LocationPickerProps {
  latitude?: number;
  longitude?: number;
  onLocationChange?: (latitude: number, longitude: number) => void;
}

// Configure once at module level (replaces `new Loader({...})`).
setOptions({
  key: import.meta.env.VITE_GOOGLE_MAPS_API_KEY,
  v: "weekly",
});

// latitude/longitude are only the starting view. After that, the map and the
// marker are driven by the user's clicks, and the parent just receives the result.
export default function LocationPicker({
  latitude = 16.8409,
  longitude = 96.1735,
  onLocationChange,
}: LocationPickerProps) {
  const mapRef = useRef<HTMLDivElement | null>(null);
  const mapInstance = useRef<google.maps.Map | null>(null);
  const markerInstance = useRef<google.maps.marker.AdvancedMarkerElement | null>(null);

  // The parent passes a new inline function on every render. Storing it in a
  // ref lets the click handler (created once) always call the latest one.
  const onChangeRef = useRef(onLocationChange);
  useEffect(() => {
    onChangeRef.current = onLocationChange;
  }, [onLocationChange]);

  // Create the map once on mount.
  useEffect(() => {
    if (!mapRef.current) return;

    let cancelled = false;
    let clickListener: google.maps.MapsEventListener | null = null;

    async function init() {
      const { Map } = await importLibrary("maps");
      const { AdvancedMarkerElement } = await importLibrary("marker");
      if (cancelled || !mapRef.current) return;

      const map = new Map(mapRef.current, {
        center: { lat: latitude, lng: longitude },
        zoom: 13,
        mapId: import.meta.env.VITE_GOOGLE_MAPS_MAP_ID,
      });

      const marker = new AdvancedMarkerElement({
        map,
        position: { lat: latitude, lng: longitude },
      });

      clickListener = map.addListener("click", (event: google.maps.MapMouseEvent) => {
        if (!event.latLng) return;

        const newLatitude = event.latLng.lat();
        const newLongitude = event.latLng.lng();

        marker.position = { lat: newLatitude, lng: newLongitude };
        onChangeRef.current?.(newLatitude, newLongitude);
      });

      mapInstance.current = map;
      markerInstance.current = marker;
    }

    init().catch((error) => {
      console.error("Google Maps loading error:", error);
    });

    return () => {
      cancelled = true;
      clickListener?.remove();
      mapInstance.current = null;
      markerInstance.current = null;
    };
    // Empty on purpose: the map is built once.
  }, []);

  return (
    <div
      ref={mapRef}
      style={{
        width: "100%",
        height: "400px",
      }}
    /> 
  );
}