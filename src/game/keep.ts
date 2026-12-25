/** An exact copy of everything that changes in an object and in all that belongs to it: car, engine, tyres, driver, rules. Taken back later, the drive goes on to the last bit as if nothing had been in between.
 *
 * Nobody has to write down what the state of a car is: the keeper goes through the object once and remembers where its numbers are, so a new number is kept by itself. The numbers have 64 bits, as in the physics; what goes over the network has 32 (physics/carry.ts).
 * A copy fits into every other object that was made in the same way: a field of the same stage with as many cars. */

/** Names of what never changes during a race, or belongs to somebody who only looks on. */
const NOT = new Set(['track', 'stage', 'plan', 'watcher', 'others', 'room']);
type Row = Float64Array | Float32Array | Int32Array | Uint8Array;
export interface Kept { readonly n: Float64Array; readonly t: unknown[] }
/** A thing that belongs to the kept object, by its number. */
class Part { readonly k: number; constructor(k: number) { this.k = k; } }

export class Keeper {
  private numbers: { o: any; k: string; flag: boolean }[] = []; private rows: Row[] = []; private things: { o: any; k: string }[] = []; private parts: object[] = []; private known = new Map<object, Part>(); private size: number;

  /** foreign: things inside of it that belong to others, or never change. */
  constructor(it: object, foreign: Iterable<object> = []) {
    const not = new Set(foreign), seen = new Set<object>(), visit = (o: any) => {
      if (seen.has(o)) return; seen.add(o); this.known.set(o, new Part(this.parts.length)); this.parts.push(o);
      for (const k of Object.keys(o)) {
        const x = o[k], t = typeof x; if (NOT.has(k) || t === 'function' || not.has(x)) continue;
        if (t === 'number' || t === 'boolean') this.numbers.push({ o, k, flag: t === 'boolean' }); else if (ArrayBuffer.isView(x)) { if (!seen.has(x)) { seen.add(x); this.rows.push(x as Row); } }
        else { this.things.push({ o, k }); if (x && t === 'object' && !Array.isArray(x)) visit(x); }
      }
    }; visit(it); this.size = this.numbers.length + this.rows.reduce((n, r) => n + r.length, 0);
  }

  save(): Kept {
    const n = new Float64Array(this.size), t: unknown[] = new Array(this.things.length); let i = 0; for (const q of this.numbers) n[i++] = +q.o[q.k]; for (const r of this.rows) { n.set(r, i); i += r.length; }
    for (let k = 0; k < t.length; k++) { const q = this.things[k], x = q.o[q.k]; t[k] = Array.isArray(x) ? x.slice() : x && typeof x === 'object' ? this.known.get(x) ?? x : x; } return { n, t };
  }

  load(q: Kept) {
    const { n, t } = q; if (n.length !== this.size || t.length !== this.things.length) throw new Error('the copy belongs to something else'); let i = 0; for (const { o, k, flag } of this.numbers) { const x = n[i++]; o[k] = flag ? x === 1 : x; } for (const r of this.rows) { r.set(n.subarray(i, i + r.length)); i += r.length; }
    // lists are filled again and not exchanged: others hold on to them
    for (let k = 0; k < t.length; k++) { const { o, k: name } = this.things[k], x = t[k]; if (Array.isArray(x)) { const a = o[name] as unknown[]; if (Array.isArray(a)) { a.length = 0; for (const e of x) a.push(e); } else o[name] = x.slice(); } else o[name] = x instanceof Part ? this.parts[x.k] : x; }
  }
}
