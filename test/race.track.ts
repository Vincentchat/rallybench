/** The road of a race for tests in Node: the wide version of a stage. */
// @ts-nocheck – runs in Node, and the project does without the types of Node
import { parsePack } from '../src/core/pack.ts';
import { Track, WideTrack } from '../src/world/track.ts';
import { STAGES } from '../src/world/stages.ts';
import fs from 'node:fs';
import path from 'node:path';

const pack = (n: string) => parsePack(new Uint8Array(fs.readFileSync(path.join(import.meta.dirname, '../public/assets', n))));
export const wideTrack = (stage = 'valley'): Promise<Track> => { const q = STAGES[stage]; return WideTrack.from(pack(q.dir + 'track.pack'), q.film ? pack(q.dir + 'run.pack') : undefined); };
