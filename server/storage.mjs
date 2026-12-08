// Saves and loads the shared world as a JSON file.
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { hydrateGame } from '../shared/sim.mjs';
import { saveableState } from '../shared/commands.mjs';

const SAVE_VERSION = 1;

export async function loadWorld(file) {
  try {
    const data = JSON.parse(await readFile(file, 'utf8'));
    if (data?.version !== SAVE_VERSION) return null;
    return hydrateGame(data.state, false);
  } catch (error) {
    if (error.code !== 'ENOENT') console.warn(`[storage] Không đọc được ${file}:`, error.message);
    return null;
  }
}

/** Writes to a temp file first, then renames, so a crash never leaves a half-written save. */
async function writeJson(file, data) {
  await mkdir(dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  await writeFile(tmp, JSON.stringify(data));
  await rename(tmp, file);
}

export async function saveWorld(file, state) {
  await writeJson(file, { version: SAVE_VERSION, savedAt: new Date().toISOString(), state: saveableState(state) });
}

/** The record holder's brain on its own (best-model.json next to the world), so it outlives the world file. */
export async function saveBestModel(file, model) {
  await writeJson(file, { savedAt: new Date().toISOString(), ...model });
}

/** Per-account, per-trade 15% top-weight snapshots (player-models.json next to the world). */
export async function loadPlayerModels(file) {
  try {
    const data = JSON.parse(await readFile(file, 'utf8'));
    return data && typeof data.models === 'object' ? data.models : {};
  } catch (error) {
    if (error.code !== 'ENOENT') console.warn(`[storage] Không đọc được ${file}:`, error.message);
    return {};
  }
}

export async function savePlayerModels(file, models) {
  await writeJson(file, { version: 1, savedAt: new Date().toISOString(), models });
}
