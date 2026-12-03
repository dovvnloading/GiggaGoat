import type { IslandData } from '../world/types';
import { terrainFaceHeight } from '../world/terrain';
import { downtownShopFront } from '../world/visual-downtown';

const clue = 'Sold at the Snot Shop outside Kid Arcade in Downtown Bleatsville.';
export const SHOP_STOCK = [
  { id:'plunger-crown', name:'Plunger Crown', slot:'head', price:15, clue, note:'A cherry-red suction cup with a gilded handle. Royal plumbing equipment.' },
  { id:'egg-beret', name:'Fried Egg Beret', slot:'head', price:25, clue, note:'Sunny side up, even when the goat lands upside down.' },
  { id:'pants-medal', name:'Emergency Underpants Medal', slot:'neck', price:35, clue, note:'Tiny striped briefs on a brass medal. For exceptionally brave laundry.' },
  { id:'whoopee-pack', name:'Whoopee Cushion Pack', slot:'back', price:65, clue, note:'Wear it and vent the Fart-o-Meter to punt loose props across a 50% wider radius.' },
  { id:'pickle-crown', name:'Pickle Crown', slot:'head', price:80, clue, note:'Wear it and use the Pogo Pickle for five spring hops instead of three.' },
  { id:'laundry-monster', name:'Laundry Monster', slot:'back', price:95, clue, note:'This sock-eating hamper keeps the Lost Sock Magnet pulling for seven seconds.' },
  { id:'sneeze-tank', name:'Sneeze Reserve', slot:'back', price:105, clue, note:'Twin tanks of emergency boogers. Bleat to vent both nozzles, or fire the Boog-or-Blaster to send a sticky glob twice as far.' },
  { id:'burp-helmet', name:'Double Burp Helmet', slot:'head', price:120, clue, note:'Two cans and a curly straw. Wear it to stretch Toe Jam Brew flights from seven seconds to ten.' },
] as const;
export type StockId = typeof SHOP_STOCK[number]['id'];
export const shopItem = (id:string) => SHOP_STOCK.find(item => item.id === id);
export const isStock = (id:string): id is StockId => !!shopItem(id);

export function shopSite(island:IslandData) {
  const city = island.pois.find(p => p.id === 'downtown-bleatsville');
  if (!city) return;
  const scale = island.size / 600;
  const shop = island.props.find(p => p.poiId === city.id && p.kind === 'shop' && !p.shopStyle &&
    downtownShopFront(p,city.center,scale).model === 'arcade');
  if (!shop) return;
  const x = shop.transform.position.x + shop.size.z / 2 + .56 * scale;
  const z = shop.transform.position.z + 2.6 * scale;
  return {x,y:terrainFaceHeight(island,x,z)+.04*scale,z,scale};
}
