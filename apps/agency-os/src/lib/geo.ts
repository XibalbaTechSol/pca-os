/**
 * Browser geolocation helper. Returns `null` instead of inventing a location:
 * EVV clock-in/out coordinates are regulatory attestations, so a missing fix
 * must surface as an error the user can act on, never as a plausible default.
 */
export interface DeviceLocation {
  lat: number;
  lng: number;
  accuracy?: number;
}

export function getDeviceLocation(timeoutMs = 10000): Promise<DeviceLocation | null> {
  if (typeof navigator === "undefined" || !navigator.geolocation) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
        }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 30000 },
    );
  });
}
