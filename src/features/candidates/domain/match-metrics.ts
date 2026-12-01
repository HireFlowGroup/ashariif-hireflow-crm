/** Parse bewaarde match-rationale (geen herberekening). */
export function parseMatchMetricsFromRationale(rationale: string[]): {
  evidenceConfidence: number | null;
  profileCompleteness: number | null;
} {
  let evidenceConfidence: number | null = null;
  let profileCompleteness: number | null = null;

  for (const line of rationale) {
    const conf = line.match(/Betrouwbaarheid bewijs:\s*(\d+)%/i);
    const comp = line.match(/Profielcompleetheid:\s*(\d+)%/i);
    if (conf) evidenceConfidence = Number(conf[1]) / 100;
    if (comp) profileCompleteness = Number(comp[1]) / 100;
  }

  return { evidenceConfidence, profileCompleteness };
}