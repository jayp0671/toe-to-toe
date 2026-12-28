/** IANA zones with friendly names such as "Eastern – New York" (docs/PROMPTS.md P1.2). */
export interface Zone {
  zone: string;
  label: string;
}

export function zoneLabel(zone: string): string {
  const city = (zone.split('/').pop() ?? zone).replaceAll('_', ' ');
  const region = new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'longGeneric' })
    .formatToParts(0)
    .find((part) => part.type === 'timeZoneName')
    ?.value.replace(/ (Standard |Daylight )?Time$/, '');
  return region ? `${region} – ${city}` : city;
}

/** Every zone the browser knows, plus `current`. */
export function zoneList(current: string): Zone[] {
  const names = new Set(Intl.supportedValuesOf('timeZone').filter((z) => z.includes('/')));
  names.add(current);
  return [...names]
    .map((zone) => ({ zone, label: zoneLabel(zone) }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

export function searchZones(zones: Zone[], query: string): Zone[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return zones.filter(({ zone, label }) => {
    const text = `${label} ${zone}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
}

/** The browser's zone; Eastern when it reports none we can store (such as "UTC"). */
export function browserZone(zone = Intl.DateTimeFormat().resolvedOptions().timeZone): string {
  return zone?.includes('/') ? zone : 'America/New_York';
}
