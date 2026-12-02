import type { StoryForgeProject } from '@/src/types/studio';
import { CURRENT_SCHEMA_VERSION, StoryForgeProjectSchema } from './projectSchema';

export function migrateAndValidateProject(raw: unknown): {
  ok: true;
  project: StoryForgeProject;
} | {
  ok: false;
  error: string;
} {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Project data must be a JSON object.' };
  }

  const record = raw as Record<string, unknown>;
  const version = typeof record.schemaVersion === 'number' ? record.schemaVersion : 0;

  if (version > CURRENT_SCHEMA_VERSION) {
    return {
      ok: false,
      error: `Project schemaVersion ${version} is newer than supported version ${CURRENT_SCHEMA_VERSION}.`,
    };
  }

  // Future schema migrations (v0 -> v1) can be chained here cleanly.
  const normalized: Record<string, unknown> = {
    ...record,
    schemaVersion: CURRENT_SCHEMA_VERSION,
  };

  const parsed = StoryForgeProjectSchema.safeParse(normalized);
  if (!parsed.success) {
    const details = parsed.error.issues
      .slice(0, 4)
      .map((issue) => `${issue.path.join('.') || 'root'}: ${issue.message}`)
      .join('; ');
    return { ok: false, error: `Project validation failed: ${details}` };
  }

  return { ok: true, project: parsed.data };
}
