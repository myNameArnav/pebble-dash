// Adds newly archived reports to the snapshot that ships with the Worker.
import { readFile, writeFile } from 'node:fs/promises';
import { updateFromArchive } from '../archive.js';

const file = process.argv[2] || 'fallback-reports.json';
const current = JSON.parse(await readFile(file, 'utf8'));
const next = await updateFromArchive(current, { onProgress: message => console.error(message) });
await writeFile(file, JSON.stringify(next, null, 2) + '\n');
console.error(`${file}: ${current.entries.length} -> ${next.entries.length} reports, data through ${next.dataThrough}`);
