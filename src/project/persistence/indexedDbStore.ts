import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { StoryForgeProject } from '@/src/types/studio';
import { migrateAndValidateProject } from '@/src/project/schema/migrations';

export interface CachedTtsAudioRecord {
  cacheKey: string;
  wavBuffer: ArrayBuffer;
  mimeType: string;
  durationSeconds: number;
  voiceName: string;
  updatedAt: string;
}

interface StoryForgeDB extends DBSchema {
  projects: {
    key: string;
    value: StoryForgeProject;
    indexes: { 'by-updated': string };
  };
  meta: {
    key: string;
    value: { key: string; value: string };
  };
  ttsAudio: {
    key: string;
    value: CachedTtsAudioRecord;
  };
}

const DB_NAME = 'storyforge_studio_db';
const DB_VERSION = 2;
const LAST_PROJECT_KEY = 'last_active_project_id';

let dbPromise: Promise<IDBPDatabase<StoryForgeDB>> | null = null;

function getDb(): Promise<IDBPDatabase<StoryForgeDB>> {
  if (!dbPromise) {
    dbPromise = openDB<StoryForgeDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('projects')) {
          const store = db.createObjectStore('projects', { keyPath: 'id' });
          store.createIndex('by-updated', 'updatedAt');
        }
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta', { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains('ttsAudio')) {
          db.createObjectStore('ttsAudio', { keyPath: 'cacheKey' });
        }
      },
    });
  }
  return dbPromise;
}

export interface ProjectSummary {
  id: string;
  title: string;
  logline: string;
  sceneCount: number;
  updatedAt: string;
  schemaVersion: number;
}

export async function saveProjectToIndexedDb(project: StoryForgeProject): Promise<void> {
  const validation = migrateAndValidateProject(project);
  if (!validation.ok) {
    throw new Error(validation.error);
  }
  const db = await getDb();
  const tx = db.transaction(['projects', 'meta'], 'readwrite');
  await tx.objectStore('projects').put(validation.project);
  await tx.objectStore('meta').put({ key: LAST_PROJECT_KEY, value: validation.project.id });
  await tx.done;
}

export async function loadProjectFromIndexedDb(id: string): Promise<StoryForgeProject | null> {
  const db = await getDb();
  const raw = await db.get('projects', id);
  if (!raw) return null;
  const validation = migrateAndValidateProject(raw);
  if (!validation.ok) {
    throw new Error(validation.error);
  }
  await db.put('meta', { key: LAST_PROJECT_KEY, value: validation.project.id });
  return validation.project;
}

export async function loadLastActiveProject(): Promise<StoryForgeProject | null> {
  const db = await getDb();
  const lastMeta = await db.get('meta', LAST_PROJECT_KEY);
  if (lastMeta?.value) {
    const found = await loadProjectFromIndexedDb(lastMeta.value);
    if (found) return found;
  }
  const all = await db.getAllFromIndex('projects', 'by-updated');
  if (all.length === 0) return null;
  const latest = all[all.length - 1];
  const validation = migrateAndValidateProject(latest);
  return validation.ok ? validation.project : null;
}

export async function listSavedProjects(): Promise<ProjectSummary[]> {
  const db = await getDb();
  const all = await db.getAllFromIndex('projects', 'by-updated');
  return all
    .slice()
    .reverse()
    .map((p) => ({
      id: p.id,
      title: p.title,
      logline: p.logline,
      sceneCount: p.scenes.length,
      updatedAt: p.updatedAt,
      schemaVersion: p.schemaVersion,
    }));
}

export async function deleteProjectFromIndexedDb(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('projects', id);
  const lastMeta = await db.get('meta', LAST_PROJECT_KEY);
  if (lastMeta?.value === id) {
    await db.delete('meta', LAST_PROJECT_KEY);
  }
}

export async function saveTtsAudioToIndexedDb(record: CachedTtsAudioRecord): Promise<void> {
  const db = await getDb();
  await db.put('ttsAudio', record);
}

export async function getTtsAudioFromIndexedDb(
  cacheKey: string,
): Promise<CachedTtsAudioRecord | null> {
  const db = await getDb();
  return (await db.get('ttsAudio', cacheKey)) ?? null;
}
