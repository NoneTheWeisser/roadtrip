export function geolocationErrorMessage(code: number | undefined): string {
  if (code === 1) {
    return 'Location permission was denied. You can still type a start place.'
  }
  if (code === 3) {
    return 'Location request timed out. Try again or type a start place.'
  }
  return 'Could not read your current location. You can still type a start place.'
}

export function readCurrentPosition(): Promise<{ lat: number; lon: number }> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(
        new Error(
          'This browser does not support location. You can still type a start place.'
        )
      )
      return
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve({
          lat: position.coords.latitude,
          lon: position.coords.longitude,
        })
      },
      (error) => {
        reject(new Error(geolocationErrorMessage(error.code)))
      },
      {
        enableHighAccuracy: true,
        timeout: 10_000,
        maximumAge: 60_000,
      }
    )
  })
}

export async function reverseGeocodeLabel(
  lat: number,
  lon: number
): Promise<string> {
  const res = await fetch('/reverse-geocode', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ lat, lon }),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const message =
      typeof data?.error === 'string' ? data.error : `HTTP ${res.status}`
    throw new Error(message)
  }
  if (typeof data?.label !== 'string' || !data.label.trim()) {
    throw new Error('Could not name your current location.')
  }
  return data.label.trim()
}
