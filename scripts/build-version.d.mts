export function getBuildVersion(cwd?: string): {
  id: string;
  label: string;
  notes: string[];
  url: string | null;
} | null;

export function matchingChangelog(text: string, label: string): string[];
