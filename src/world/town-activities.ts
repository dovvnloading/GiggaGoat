import type { TownSite } from './town-details';
import type { IslandData, Vec3 } from './types';

// The id of the original exchange identifies a physical copy as it travels.
export const BOOKS = [
  ['The Lighthouse That Sneezed', 0xd56548], ['Low Tide Detectives', 0x367c91],
  ['The Great Kelp Caper', 0x598048], ['A Gull Ate My Map', 0xd19337],
  ['Midnight at the Mill', 0x726592], ['The Runaway Crab', 0xbd5663],
  ['One Very Tall Goat', 0x447560], ['Boots for an Octopus', 0x496898],
] as const;
export const WATER_SECONDS = 4.2;
export const HAUL_SECONDS = 6.4;
export interface TownActivitySave {
  shelves: [string, string | null][];
  gardens: string[];
}

export class TownActivities {
  readonly sites: TownSite[];
  readonly volumes = new Map<string, typeof BOOKS[number]>();
  readonly shelves = new Map<string, string[]>();
  readonly gardens = new Set<string>();
  readonly wateredAt = new Map<string, number>();
  readonly firstBloomAt = new Map<string, number>();
  readonly hauledAt = new Map<string, number>();
  carrying?: string;
  private receipt?: { title: string; task: string; detail: string; until: number };
  private readonly streets: Map<string, string>;
  private readonly scale: number;

  constructor(island: IslandData, saved?: TownActivitySave) {
    this.scale = island.size / 600;
    this.streets = new Map(island.streets?.map(s => [s.id, s.name]));
    this.sites = (island.townSites ?? []).filter(s => ['books','seedlings','nets'].includes(s.kind));
    for (const site of this.sites) if (site.kind === 'books') {
      this.volumes.set(site.id, BOOKS[this.volumes.size % BOOKS.length]!);
      this.shelves.set(site.id, []);
    }
    const placed = new Set<string>();
    if (Array.isArray(saved?.shelves)) for (const row of saved.shelves) {
      if (!Array.isArray(row)) continue;
      const [book, shelf] = row;
      if (!this.volumes.has(book) || placed.has(book)) continue;
      if (shelf === null && !this.carrying) this.carrying = book;
      else if (shelf && this.shelves.has(shelf)) this.shelves.get(shelf)!.push(book);
      else continue;
      placed.add(book);
    }
    for (const book of this.volumes.keys()) if (!placed.has(book)) this.shelves.get(book)!.push(book);
    if (Array.isArray(saved?.gardens)) for (const s of this.sites)
      if (s.kind === 'seedlings' && saved.gardens.includes(s.id)) this.gardens.add(s.id);
  }

  nearby(feet: Vec3): TownSite | undefined {
    // Use the public working side. A sidewalk approach works, the back of a hedge does not.
    let near: TownSite | undefined, best = (2.85 * this.scale) ** 2;
    for (const s of this.sites) {
      const dx = feet.x - s.x, dz = feet.z - s.z;
      const front = (dx * Math.sin(s.yaw) + dz * Math.cos(s.yaw)) / this.scale;
      if (front < -.25 || Math.abs(feet.y - s.y) > 1.8*this.scale) continue;
      const x = dx - Math.sin(s.yaw)*this.scale, z = dz - Math.cos(s.yaw)*this.scale;
      const d = x*x + z*z;
      if (d <= best) { near = s; best = d; }
    }
    return near;
  }

  prompt(site: TownSite, time: number): string | undefined {
    if (site.kind === 'books') {
      if (this.carrying) return 'RETURN '+this.volumes.get(this.carrying)![0].toUpperCase();
      const book = this.shelves.get(site.id)?.at(-1);
      if (book) return 'BORROW '+this.volumes.get(book)![0].toUpperCase();
    }
    if (site.kind === 'seedlings' && time - (this.wateredAt.get(site.id) ?? -Infinity) > WATER_SECONDS)
      return this.gardens.has(site.id) ? 'WATER THE FLOWERS' : 'WATER THE SEEDLINGS';
    if (site.kind === 'nets' && time - (this.hauledAt.get(site.id) ?? -Infinity) > HAUL_SECONDS) return 'HAUL THE CORK LINE';
  }

  use(site: TownSite, time: number): boolean {
    if (!this.prompt(site, time)) return false;
    let title = '', task = '', detail = this.streets.get(site.street) ?? site.street;
    if (site.kind === 'books') {
      const shelf = this.shelves.get(site.id)!;
      if (this.carrying) {
        title = this.volumes.get(this.carrying)![0]; task = 'Shelved for the next reader';
        shelf.push(this.carrying); this.carrying = undefined;
      } else {
        this.carrying = shelf.pop()!; title = this.volumes.get(this.carrying)![0]; task = 'Borrowed from the book exchange';
        const closest = this.sites.filter(s => s.kind === 'books' && s.id !== site.id)
          .sort((a,b) => Math.hypot(a.x-site.x,a.z-site.z)-Math.hypot(b.x-site.x,b.z-site.z))[0];
        if (closest) detail = 'Next exchange · '+this.streets.get(closest.street);
      }
    } else if (site.kind === 'seedlings') {
      title = 'Grower’s bench'; task = this.gardens.has(site.id) ? 'A fresh drink for the flowers' : 'The first buds are opening';
      if (!this.gardens.has(site.id)) this.firstBloomAt.set(site.id,time);
      this.wateredAt.set(site.id,time); this.gardens.add(site.id);
    } else {
      title = 'Harbor catch'; task = 'A crab in the basket!'; this.hauledAt.set(site.id,time);
    }
    this.receipt = { title, task, detail, until:time+6 };
    return true;
  }

  notice(time: number) { if (this.receipt && time < this.receipt.until) return this.receipt; }
  snapshot(): TownActivitySave {
    const shelves: TownActivitySave['shelves'] = [];
    for (const [site,books] of this.shelves) for (const book of books) shelves.push([book,site]);
    if (this.carrying) shelves.push([this.carrying,null]);
    return { shelves, gardens:[...this.gardens] };
  }
}
