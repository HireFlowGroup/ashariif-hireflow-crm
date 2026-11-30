/** Regionale varianten voor LinkedIn x-ray (publieke index), geen geocoding. */
const PRESET_REGIONS: Record<string, string[]> = {
  rotterdam: ["Rotterdam", "Randstad", "Zuid-Holland", "Den Haag", "Dordrecht", "Schiedam", "Capelle aan den IJssel"],
  amsterdam: ["Amsterdam", "Randstad", "Noord-Holland", "Haarlem", "Amstelveen"],
  utrecht: ["Utrecht", "Randstad", "Utrechtse regio", "Nieuwegein"],
  denhaag: ["Den Haag", "'s-Gravenhage", "Randstad", "Zuid-Holland", "Delft"],
  "den haag": ["Den Haag", "'s-Gravenhage", "Randstad", "Zuid-Holland", "Delft"],
  eindhoven: ["Eindhoven", "Brainport", "Noord-Brabant", "Veldhoven"],
};

const GENERIC_NL = ["Nederland", "Netherlands"];

function normalizeKey(value: string): string {
  return value.toLowerCase().replace(/\s+/g, " ").trim();
}

/**
 * Breidt een vacature-/zoeklocatie uit met nabijgelegen labels voor x-ray queries.
 */
export function expandRegionalLocations(primaryLocation: string | null | undefined, maxVariants = 6): string[] {
  if (!primaryLocation?.trim()) return GENERIC_NL;

  const primary = primaryLocation.trim();
  const key = normalizeKey(primary.split(/[,()]/)[0] ?? primary);

  for (const [preset, variants] of Object.entries(PRESET_REGIONS)) {
    if (key.includes(preset) || preset.includes(key)) {
      return [...new Set([primary, ...variants])].slice(0, maxVariants);
    }
  }

  return [primary, "Nederland"].slice(0, maxVariants);
}