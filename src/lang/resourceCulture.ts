/** Exact project culture first, then the standard region for the UI language. */
export function resourceCulture<T>(cultures: ReadonlyMap<string, T>, locale: string): T | undefined {
  const key = locale.toLowerCase().replace(/-/g, "_");
  if (cultures.has(key)) return cultures.get(key);
  const language = key.split("_")[0];
  const region = new Intl.Locale(key.replace(/_/g, "-")).maximize().region?.toLowerCase();
  const standard = `${language}_${region}`;
  if (region && cultures.has(standard)) return cultures.get(standard);
  for (const [name, value] of cultures) if (name.startsWith(`${language}_`)) return value;
  return undefined;
}
