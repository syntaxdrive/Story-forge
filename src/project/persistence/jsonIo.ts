import type { StoryForgeProject } from '@/src/types/studio';
import { migrateAndValidateProject } from '@/src/project/schema/migrations';

export function exportProjectToJsonString(project: StoryForgeProject): string {
  return JSON.stringify(project, null, 2);
}

export function downloadProjectJson(project: StoryForgeProject): void {
  const json = exportProjectToJsonString(project);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const safeName = project.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '') || 'storyforge-project';
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${safeName}.storyforge.json`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export async function importProjectFromFile(file: File): Promise<{
  ok: true;
  project: StoryForgeProject;
} | {
  ok: false;
  error: string;
}> {
  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    return migrateAndValidateProject(parsed);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Unable to parse JSON file.';
    return { ok: false, error: msg };
  }
}
