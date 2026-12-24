import type { CrewId } from '../core/IslandCrew';
import type { ToyId } from '../core/Toybox';
import type { PoiId } from '../world/types';

/** Everyone on Billy Isle with a name has one proper job for the goat, and one prize nobody else gives. */

/** Things that sit in the world while a job is running. The view owns one small model for each. */
export type ThingModel =
  | 'junk' | 'radish' | 'melon' | 'honey-roll' | 'doughnut' | 'record' | 'heart' | 'battery' | 'antenna'
  | 'grocery' | 'bottle' | 'lemon' | 'crab' | 'fish-dish' | 'fish' | 'splat' | 'chicken' | 'suitcase'
  | 'spot' | 'gull' | 'lantern' | 'microphone' | 'snow-billy' | 'gate' | 'road-gate' | 'parcel' | 'speaker'
  | 'sandcastle' | 'baby-crab' | 'pepper';

export type DanceMove = 'jump' | 'bleat' | 'headbutt' | 'lick' | 'flop';

interface StepText { task: string }
export type Objective = StepText & (
  /** Walk to the goat's own house. */
  | { kind: 'home' }
  /** Touch every item scattered around the giver, the goat's home or a district. */
  | { kind: 'gather'; model: ThingModel; count: number; reach?: number; at?: 'home' | PoiId }
  /** Headbutt every target. */
  | { kind: 'smash'; model: ThingModel; count: number; reach?: number; at?: 'home' | PoiId }
  /** Bleat beside every target. */
  | { kind: 'bleat'; model: ThingModel; count: number; reach?: number; at?: PoiId }
  /** Tongue every target. */
  | { kind: 'lick'; model: ThingModel; count: number; reach?: number }
  /** Catch creatures that run away. They tire, so the chase always ends. */
  | { kind: 'chase'; model: ThingModel; count: number; speed: number }
  /** Carry something to each named islander in turn. A tumble drops it. */
  | { kind: 'deliver'; model: ThingModel; to: readonly GiverId[]; seconds?: number }
  /** Run through gates in order before the clock runs out. Missing it restarts the course. */
  | { kind: 'race'; gates: number; pace: number }
  /** Drive any ride through road gates. */
  | { kind: 'drive'; gates: number; pace?: number }
  /** Copy the called moves. */
  | { kind: 'dance'; moves: readonly DanceMove[]; seconds: number }
  /** Stand still on every painted mark. */
  | { kind: 'pose'; count: number; seconds: number }
  /** Do tricks anywhere. */
  | { kind: 'flips'; count: number }
  | { kind: 'airtime'; count: number; seconds: number }
);
export type ObjectiveKind = Objective['kind'];

export const CAR_IDS = ['hotrod', 'banana', 'icecream', 'monster', 'saucer', 'limo'] as const;
export type CarId = typeof CAR_IDS[number];

export const TRAILS = {
  butterflies: { name: 'Butterfly Parade', hint: 'A flutter of painted wings follows every hoofstep.' },
  popcorn: { name: 'Popcorn Poppers', hint: 'Hot buttered kernels pop out of the ground behind you.' },
  hearts: { name: 'Lovestruck', hint: 'Big daft hearts. Works on seagulls.' },
  comet: { name: 'Comet Tail', hint: 'Leave a blazing blue streak at full gallop.' },
  lightning: { name: 'Thunder Hooves', hint: 'Every step cracks with yellow lightning.' },
  bubbles: { name: 'Bubble Bath', hint: 'Wobbly soap bubbles, wherever you trot.' },
  rainbow: { name: 'Rainbow Road', hint: 'Seven colours. Zero subtlety.' },
  coins: { name: 'Money Trail', hint: 'It rains gold behind you. Sadly, it is chocolate.' },
  fireflies: { name: 'Firefly Swarm', hint: 'A cloud of lamplighter fireflies. Best after dark.' },
  'hot-sauce': { name: 'Hot Sauce', hint: 'Every step catches fire. The floor started it.' },
  notes: { name: 'Main Character Music', hint: 'You now have a soundtrack.' },
  golden: { name: 'Golden Hooves', hint: 'Every job on the island, done. Walk like it.' },
} as const;
export type TrailId = keyof typeof TRAILS;
export const TRAIL_IDS = Object.keys(TRAILS) as TrailId[];

export const YARD = {
  'hot-tub': { name: 'Hot Tub', hint: 'Bubbling, steaming, shared with a duck.' },
  fountain: { name: 'Goat Fountain', hint: 'A stone goat that spits further than you do.' },
  trampoline: { name: 'Sailcloth Trampoline', hint: 'Jump on it. That is the whole instruction manual.' },
  gnomes: { name: 'Gnome Army', hint: 'They guard the house. They have seen things.' },
  fireworks: { name: 'Firework Rack', hint: 'Bleat beside it to light the lot.' },
  lanterns: { name: 'Party Lanterns', hint: 'Strings of colour over the drive.', price: 40 },
  flamingos: { name: 'Lawn Flamingos', hint: 'Five of them. One is a spy.', price: 60 },
  'giant-duck': { name: 'Enormous Rubber Duck', hint: 'Headbutt it. Go on.', price: 90 },
  'disco-floor': { name: 'Disco Floor', hint: 'Lights up under your hooves.', price: 140 },
  statue: { name: 'Solid Gold You', hint: 'Tasteful. Twice life size.', price: 300 },
} as const satisfies Record<string, { name: string; hint: string; price?: number }>;
export type YardId = keyof typeof YARD;
export const YARD_IDS = Object.keys(YARD) as YardId[];
export const yardPrice = (id: YardId): number | undefined => (YARD[id] as { price?: number }).price;

/** Wearables only a mission can earn. Their wardrobe text lives in `MISSION_WEAR`. */
export const MISSION_WEAR = [
  { id: 'chef-tower', name: 'Leaning Tower of Chef', slot: 'head', clue: 'Get Pip’s hot rolls round town.', note: 'The taller the hat, the better the cook. This one needed scaffolding.' },
  { id: 'captain-bicorne', name: 'Captain’s Bicorne', slot: 'head', clue: 'Find Marlo’s bottles on the boardwalk.', note: 'Whoever wears it is in charge of the boat. Nobody has told the boat.' },
  { id: 'astro-bubble', name: 'Fishbowl Space Helmet', slot: 'head', clue: 'Help the penguin at the Copper Claw.', note: 'Previously owned by a goldfish called Neil.' },
  { id: 'party-afro', name: 'The Big Funk', slot: 'head', clue: 'Track down Noni’s missing records.', note: 'It enters the room four seconds before you do.' },
  { id: 'goat-chain', name: 'G.O.A.T. Chain', slot: 'neck', clue: 'Do the shopping for the gingham mouse downtown.', note: 'Solid gold-coloured. The G stands for Goat. So do the other letters.' },
  { id: 'flower-lei', name: 'Road Trip Lei', slot: 'neck', clue: 'Take Beth’s scenic route.', note: 'Smells of hibiscus and warm car seats.' },
  { id: 'hero-cape', name: 'Slightly Super Cape', slot: 'back', clue: 'Outrun the jogger on the seafront.', note: 'It does not make you fly. It makes you look like you might.' },
  { id: 'butterfly-wings', name: 'Monarch Wings', slot: 'back', clue: 'Help the recordist in Whispering Pines.', note: 'They flap when you run. The butterflies are flattered.' },
  { id: 'stowaway-box', name: 'Stowaway Box', slot: 'back', clue: 'Carry three parcels for the Copper Claw courier.', note: 'FRAGILE. THIS WAY UP. The box purrs when you stand still.' },
  { id: 'clam-crown', name: 'Crown of the Tides', slot: 'head', clue: 'Wake the king of the beach.', note: 'Pearls, coral and one small claw mark. Pinchy says sorry.' },
] as const;
export type MissionWearId = typeof MISSION_WEAR[number]['id'];

export type Reward =
  | { kind: 'car'; id: CarId }
  | { kind: 'toy'; id: ToyId }
  | { kind: 'wear'; id: MissionWearId }
  | { kind: 'trail'; id: TrailId }
  | { kind: 'yard'; id: YardId }
  | { kind: 'pet'; id: PetId };

export const PETS = {
  pinchy: { name: 'Pinchy the Baby Crab', hint: 'Follows you everywhere, fetches things, and rides on your head in cars.' },
} as const;
export type PetId = keyof typeof PETS;

export type GuestGiverId =
  | 'dinner-reservation' | 'supper-club-penguin' | 'harbor-pilot' | 'striped-deckhand' | 'bandana-tabby'
  | 'ferry-passenger' | 'pier-painter' | 'sailor-gull' | 'field-recordist' | 'trail-scout' | 'boardwalk-skater'
  | 'paddle-club-regular' | 'bell-collar-kitten' | 'garden-forager' | 'gingham-mouse' | 'produce-mascot'
  | 'port-foreman' | 'boardwalk-listener' | 'seafront-jogger' | 'junior-paddler';
/** The two who work at the Copper Claw. */
export type StaffId = 'chef-otter' | 'courier-tabby';
export type GiverId = CrewId | GuestGiverId | StaffId | 'marnie' | 'king-clawd';

export interface Mission {
  giver: GiverId;
  /** What this islander is called on the card and in the log. */
  name: string;
  where: string;
  title: string;
  pitch: string;
  /** What they shout if the goat wanders back early. */
  nag: string;
  thanks: string;
  steps: readonly Objective[];
  coins: number;
  reward: Reward;
  /** A second prize, for the really big jobs. */
  bonus?: Reward;
  /** The prize is handed over where the last step ends, with no walk back. */
  payOnSpot?: true;
}

export const MISSIONS: readonly Mission[] = [
  // Hoofington
  { giver: 'marnie', name: 'Marnie', where: 'Hoofington post office', title: 'Someone Left You a House',
    pitch: 'Special delivery! It’s a house. An actual house. Your great-aunt Gertrude left it to you, along with everything she ever refused to throw away.',
    nag: 'It’s the one with the horns on the roof. You can’t miss it.',
    thanks: 'Aunt Gertrude’s hot rod was under all that junk! The keys are yours. So is the parking.',
    steps: [{ kind: 'home', task: 'Go and see your new house' },
      { kind: 'smash', model: 'junk', count: 5, at: 'home', reach: 11, task: 'Headbutt Aunt Gertrude’s junk off the drive' }],
    coins: 40, reward: { kind: 'car', id: 'hotrod' }, payOnSpot: true },
  { giver: 'garden-forager', name: 'The Gardener', where: 'Hoofington seed bench', title: 'Radishes With Legs',
    pitch: 'I used the wrong fertiliser. Don’t ask which. My radishes have grown legs and one of them just winked at me.',
    nag: 'They’re quick, but they’ve got tiny lungs. Wear them out!',
    thanks: 'Back in the ground, you lot! Here, take these butterflies. They’ve been unbearable since they met you.',
    steps: [{ kind: 'chase', model: 'radish', count: 4, speed: 5.2, task: 'Catch the runaway radishes' }],
    coins: 35, reward: { kind: 'trail', id: 'butterflies' } },
  { giver: 'produce-mascot', name: 'Mr. Melon', where: 'Hoofington farm stand', title: 'Melon Meltdown',
    pitch: 'I’m a professional fruit mascot, and those melons are stealing my spotlight. Destroy them. Do it for show business.',
    nag: 'I can still hear them being round.',
    thanks: 'Beautiful. Juicy. Horrible. Take my old parade float! It’s a banana. It has always been a banana.',
    steps: [{ kind: 'smash', model: 'melon', count: 8, reach: 20, task: 'Headbutt the rival melons' }],
    coins: 45, reward: { kind: 'car', id: 'banana' } },

  // Downtown
  { giver: 'pip', name: 'Pip Hearth', where: 'EAP’s Bakery', title: 'Hot Rolls, Coming Through',
    pitch: 'Three orders, one oven, zero staff. These rolls are ninety seconds from being cold and I am ninety seconds from crying.',
    nag: 'Run! Rolls wait for no goat!',
    thanks: 'Still steaming! You’re hired. You’re also a goat, so you’re paid in hats.',
    steps: [{ kind: 'deliver', model: 'honey-roll', to: ['vesper', 'gingham-mouse', 'boardwalk-listener'], seconds: 100, task: 'Deliver the hot rolls. Don’t fall over!' }],
    coins: 50, reward: { kind: 'wear', id: 'chef-tower' } },
  { giver: 'erin', name: 'Erin the Baker', where: 'EAP’s Bakery', title: 'The Doughnuts That Got Away',
    pitch: 'You know how doughnuts are round? Well, the street is a hill. I have learned something today.',
    nag: 'Follow the sprinkles!',
    thanks: 'Got them! A bit gravelly. We’ll call those the crunchy ones. Popcorn? It’s stuck to everything now.',
    steps: [{ kind: 'chase', model: 'doughnut', count: 4, speed: 5.6, task: 'Catch the rolling doughnuts' }],
    coins: 45, reward: { kind: 'trail', id: 'popcorn' } },
  { giver: 'vesper', name: 'Vesper', where: 'Noni’s Metal Records', title: 'Dance Battle of the Century',
    pitch: 'Tour limo’s parked outside with nobody to drive it. Beat me on the floor and it goes home with you.',
    nag: 'Watch the call, hit the move. It’s not maths.',
    thanks: 'I’ve been on tour for thirty years and I’ve never seen a goat do that. The limo’s yours. Mind the mirror ball.',
    steps: [{ kind: 'dance', moves: ['bleat', 'jump', 'headbutt', 'bleat', 'lick', 'jump', 'jump', 'headbutt', 'bleat', 'flop'], seconds: 7, task: 'Match Vesper’s moves' }],
    coins: 60, reward: { kind: 'car', id: 'limo' } },
  { giver: 'noni', name: 'Noni', where: 'Noni’s Metal Records', title: 'Wax Off',
    pitch: 'Some genius opened the shop door in a gale. Eight rare records are lying in the street, and one is worth more than the building.',
    nag: 'By the edges! Hold them by the edges!',
    thanks: 'Not a scratch! Fine, one scratch. It improves the song. This wig belonged to a legend. Now it does again.',
    steps: [{ kind: 'gather', model: 'record', count: 8, reach: 26, task: 'Rescue the flying records' }],
    coins: 45, reward: { kind: 'wear', id: 'party-afro' } },
  { giver: 'sailor', name: 'Sailor', where: 'Noni’s Metal Records', title: 'Operation Mushy',
    pitch: 'I want to tell Noni she’s my favourite person, but every time I try I just talk about boats. Could you light up a few hearts for me?',
    nag: 'Louder! Bleat like you mean it!',
    thanks: 'She laughed! Then she cried! Then she put our song on! Here. I had some love left over.',
    steps: [{ kind: 'bleat', model: 'heart', count: 5, reach: 24, task: 'Bleat at the paper hearts to light them' }],
    coins: 40, reward: { kind: 'trail', id: 'hearts' } },
  { giver: 'beth', name: 'Beth', where: 'Outside Noni’s', title: 'The Scenic Route',
    pitch: 'I’ve planned the perfect Sunday drive, but Skyler has the keys and Skyler is choosing a record. That takes days. You drive it for me.',
    nag: 'Anything with wheels. The bathtub counts.',
    thanks: 'Did you see the view by the bend? I cried at that bend once. Here, wear the holiday.',
    steps: [{ kind: 'drive', gates: 7, task: 'Drive any ride through Beth’s road gates' }],
    coins: 50, reward: { kind: 'wear', id: 'flower-lei' } },
  { giver: 'skyler', name: 'Skyler', where: 'Outside Noni’s', title: 'Hang Time',
    pitch: 'Every great road trip song has a bit where the drums stop and everyone floats. I need to see what that looks like. For research.',
    nag: 'Higher. Longer. More drama.',
    thanks: 'That’s the bit! Right there! I got goosebumps, and I’m not even a goose.',
    steps: [{ kind: 'airtime', count: 4, seconds: 1.5, task: 'Stay in the air for a second and a half' }],
    coins: 45, reward: { kind: 'trail', id: 'comet' } },
  { giver: 'max', name: 'Mad Max', where: 'Downtown busking spot', title: 'Fury Goat Road',
    pitch: 'My monster truck needs a driver who fears nothing and reads no signs. Show me you can drive. Then show me you can break things.',
    nag: 'I don’t hear any engines!',
    thanks: 'WITNESSED! She’s called the Hoof Crusher. She has one gear. The gear is yes.',
    steps: [{ kind: 'drive', gates: 6, pace: 8, task: 'Drive the wild road before time runs out' },
      { kind: 'smash', model: 'junk', count: 6, reach: 18, task: 'Now headbutt everything Max piled up' }],
    coins: 75, reward: { kind: 'car', id: 'monster' } },
  { giver: 'matt', name: 'Matt the Mad Scientist', where: 'The Dam', title: 'Perfectly Safe Science',
    pitch: 'Tiny problem. I built a flying saucer, and it ran away from its own batteries. Bring them back, then shout at my antennas. That’s real science.',
    nag: 'If your fur stands up, you’re doing it right.',
    thanks: 'IT LIVES! It hovers! It hums! It keeps trying to abduct my sandwich! Please take it far away from me.',
    steps: [{ kind: 'gather', model: 'battery', count: 6, reach: 24, task: 'Pick up the escaped batteries' },
      { kind: 'bleat', model: 'antenna', count: 3, reach: 18, task: 'Bleat at the antennas to charge them' }],
    coins: 75, reward: { kind: 'car', id: 'saucer' } },
  { giver: 'gingham-mouse', name: 'The Gingham Mouse', where: 'Downtown street market', title: 'Bag Fail',
    pitch: 'Paper bags. In the rain. Never again. My whole weekly shop is rolling round the market and I’m only thirty centimetres of leg.',
    nag: 'If it’s squashed, it’s soup. Bring it anyway.',
    thanks: 'All of it! Even the good cheese! Take my chain. It’s too heavy, I kept tipping over.',
    steps: [{ kind: 'gather', model: 'grocery', count: 8, reach: 22, task: 'Pick up the runaway shopping' }],
    coins: 40, reward: { kind: 'wear', id: 'goat-chain' } },
  { giver: 'boardwalk-listener', name: 'The Superfan', where: 'Downtown square', title: 'Encore! Encore!',
    pitch: 'I’ve been waiting for the encore since Tuesday. I don’t think there’s a band. Could you be the band?',
    nag: 'WOOOOO! PLAY THE HITS!',
    thanks: 'BEST. SHOW. EVER. Sign my boombox! Actually, keep it. You’re the music now.',
    steps: [{ kind: 'dance', moves: ['jump', 'bleat', 'bleat', 'headbutt', 'jump', 'bleat', 'flop'], seconds: 8, task: 'Give the crowd a show' }],
    coins: 45, reward: { kind: 'toy', id: 'boombox' } },

  // Boardwalk and the Copper Claw
  { giver: 'marlo', name: 'Marlo Tide', where: 'Baa-ardwalk pier', title: 'Message in Seven Bottles',
    pitch: 'I posted seven messages in bottles, and the tide returned every one. Fetch them before anybody reads them. They’re poems.',
    nag: 'Don’t read them. Did you read them? Did you like them?',
    thanks: 'All seven. You’re blushing. You read them! Fine. Every poet needs a captain. Wear the hat.',
    steps: [{ kind: 'gather', model: 'bottle', count: 7, reach: 28, task: 'Collect the message bottles' }],
    coins: 45, reward: { kind: 'wear', id: 'captain-bicorne' } },
  { giver: 'boardwalk-skater', name: 'The Skater', where: 'Baa-ardwalk promenade', title: 'Flip School',
    pitch: 'You’ve got four legs and no board, and you still think you can flip? Prove it. Six of them. No touching up in the mirror.',
    nag: 'Jump again while you’re in the air. Send it!',
    thanks: 'Okay, that was filthy. I’m telling everyone I taught you. Take the lightning. You’ve earned the crackle.',
    steps: [{ kind: 'flips', count: 6, task: 'Land some flips' }],
    coins: 45, reward: { kind: 'trail', id: 'lightning' } },
  { giver: 'paddle-club-regular', name: 'The Paddle Guide', where: 'Baa-ardwalk paddle club', title: 'Dry Run',
    pitch: 'New club rule: you must finish the course on land before you’re allowed to fall in the water. I didn’t make the rule. I did. It’s a great rule.',
    nag: 'Through the gates, not around them!',
    thanks: 'Clean run! The clubhouse is getting a new hot tub, so you can have the haunted one. Joking. Mostly.',
    steps: [{ kind: 'race', gates: 8, pace: 4.4, task: 'Run the paddle course before time runs out' }],
    coins: 45, reward: { kind: 'yard', id: 'hot-tub' } },
  { giver: 'bell-collar-kitten', name: 'The Lemonade Kid', where: 'Baa-ardwalk lemonade terrace', title: 'When Life Drops You Lemons',
    pitch: 'I was going to sell lemonade and be rich by lunch. Then I tripped. The lemons are out there somewhere, and so is my fortune.',
    nag: 'My business plan is mostly lemons.',
    thanks: 'We’re back in business! I’m swapping the ice-cream van for a yacht. Do you want an ice-cream van?',
    steps: [{ kind: 'gather', model: 'lemon', count: 8, reach: 24, task: 'Gather the spilled lemons' },
      { kind: 'deliver', model: 'lemon', to: ['junior-paddler', 'seafront-jogger'], task: 'Give out free samples' }],
    coins: 60, reward: { kind: 'car', id: 'icecream' } },
  { giver: 'seafront-jogger', name: 'The Jogger', where: 'Baa-ardwalk seafront', title: 'Leg Day',
    pitch: 'I run this seafront nine times before breakfast. You look like you run away from breakfast. Beat my time and you can have my cape.',
    nag: 'Knees up! All of them!',
    thanks: 'You beat me? With HOOVES? I need a sit down. Nobody tell my smartwatch. The cape is yours, hero.',
    steps: [{ kind: 'race', gates: 10, pace: 5.1, task: 'Beat the jogger’s seafront time' }],
    coins: 55, reward: { kind: 'wear', id: 'hero-cape' } },
  { giver: 'junior-paddler', name: 'The Junior Paddler', where: 'Baa-ardwalk beach hut', title: 'Crab Rave',
    pitch: 'There’s a crab party and I wasn’t invited. Bring me the crabs. I just want to ask them why.',
    nag: 'They go sideways! That’s cheating!',
    thanks: 'They said the party was a surprise. For ME! You’re invited too. I made bubbles!',
    steps: [{ kind: 'chase', model: 'crab', count: 5, speed: 4.8, task: 'Round up the party crabs' }],
    coins: 40, reward: { kind: 'trail', id: 'bubbles' } },
  { giver: 'dinner-reservation', name: 'The Food Critic', where: 'The Copper Claw', title: 'Waiter, There’s a Goat',
    pitch: 'The waiter saw my reviews and climbed out of the window. My fellow diners gave up and wandered off along the front, starving. Take these to them, and try not to eat any.',
    nag: 'I am already writing the first paragraph.',
    thanks: 'Served by a goat, and only slightly licked. Five stars. Have this fountain. I find it overcooked.',
    steps: [{ kind: 'deliver', model: 'fish-dish', to: ['marlo', 'bell-collar-kitten', 'paddle-club-regular'], seconds: 80, task: 'Serve the hungry diners on the seafront' }],
    coins: 50, reward: { kind: 'yard', id: 'fountain' } },
  { giver: 'supper-club-penguin', name: 'Sir Flaps', where: 'The Copper Claw', title: 'Lick the Menu',
    pitch: 'I ordered the fish. They brought me a LIST of fish. The real ones are lying around outside, so give each one a lick and tell me which is freshest.',
    nag: 'With the tongue, dear. One doesn’t poke a fish.',
    thanks: 'Marvellous palate! I’ll have the third one. Do take Neil’s old bowl, he’s gone up in the world.',
    steps: [{ kind: 'lick', model: 'fish', count: 5, reach: 24, task: 'Lick every fish. Yes, really' }],
    coins: 45, reward: { kind: 'wear', id: 'astro-bubble' } },
  { giver: 'harbor-pilot', name: 'The Harbour Pilot', where: 'The Copper Claw', title: 'Flight Test Dummy',
    pitch: 'I fly planes. You fall off things. I believe these are the same skill. Give me three proper flights. A tall roof or a jetpack helps.',
    nag: 'Ground’s closed! Use the sky!',
    thanks: 'Textbook. Awful, but textbook. Take these balloons. They’ll slow you down before the ground does.',
    steps: [{ kind: 'airtime', count: 3, seconds: 1.9, task: 'Stay in the air for two whole seconds' }],
    coins: 45, reward: { kind: 'toy', id: 'balloons' } },
  { giver: 'striped-deckhand', name: 'The Deckhand', where: 'The Copper Claw', title: 'Poop Deck',
    pitch: 'The gulls have, er, decorated the pier. Captain says it’s my job. I say it’s somebody with a longer tongue’s job.',
    nag: 'Think of it as yoghurt.',
    thanks: 'Spotless! I’m never shaking your hoof. Here’s a spare sail. Stretch it out and it’s basically a trampoline.',
    steps: [{ kind: 'lick', model: 'splat', count: 6, reach: 22, task: 'Lick the pier clean' }],
    coins: 50, reward: { kind: 'yard', id: 'trampoline' } },
  { giver: 'bandana-tabby', name: 'The Orchard Hand', where: 'The Copper Claw', title: 'Who You Calling Chicken?',
    pitch: 'I brought five chickens to dinner. As GUESTS. Then they saw the menu. Now I’ve got no guests and a lot of feathers.',
    nag: 'They’re not lost. They’re dramatic.',
    thanks: 'Sit. Eat your corn. We’re going to talk about this at home. The rubber one never gives me any trouble. Take it!',
    steps: [{ kind: 'chase', model: 'chicken', count: 5, speed: 5.3, task: 'Catch the panicking chickens' }],
    coins: 50, reward: { kind: 'toy', id: 'chicken' } },
  { giver: 'ferry-passenger', name: 'The Tourist', where: 'The Copper Claw', title: 'Lost Luggage',
    pitch: 'The ferry left without me and threw my bags off on the way past. Six cases. One has my gnomes in it. Please hurry, they hate the dark.',
    nag: 'If a case is whispering, that’s the one.',
    thanks: 'You found them! They like you. They never like anyone. I think they live with you now.',
    steps: [{ kind: 'gather', model: 'suitcase', count: 6, reach: 28, task: 'Find the thrown suitcases' }],
    coins: 45, reward: { kind: 'yard', id: 'gnomes' } },
  { giver: 'pier-painter', name: 'The Painter', where: 'Copper Claw pier', title: 'Hold Still, Masterpiece',
    pitch: 'You have the most ridiculous face I have ever seen, and I mean that professionally. Stand on my marks. Don’t blink. Don’t chew.',
    nag: 'You moved. I saw you move.',
    thanks: 'It’s my greatest work. I’ve called it “Oh No”. You have some paint on you. All of it, in fact.',
    steps: [{ kind: 'pose', count: 3, seconds: 4, task: 'Stand still on the painter’s marks' }],
    coins: 40, reward: { kind: 'trail', id: 'rainbow' } },
  { giver: 'sailor-gull', name: 'The Tide Watcher', where: 'Copper Claw pier', title: 'Gull Gang',
    pitch: 'Five gulls. One chip shop. Zero respect. They won’t listen to me because I’m family. Go and yell at them.',
    nag: 'Get right up close. Then scream.',
    thanks: 'HAH! Did you see their faces? They dropped all their pocket money. Finders keepers, that’s the law of the sea.',
    steps: [{ kind: 'bleat', model: 'gull', count: 5, reach: 24, task: 'Bleat at the chip thieves' }],
    coins: 45, reward: { kind: 'trail', id: 'coins' } },
  { giver: 'chef-otter', name: 'Chef Otter', where: 'The Copper Claw kitchen', title: 'Hot Stuff',
    pitch: 'Nobody panic! I have dropped the Volcano Peppers. Six of them. Do NOT eat one. You’re a goat. You’re going to eat one.',
    nag: 'Is that smoke? Is that YOU?',
    thanks: 'You ate one. I can see through you. Take the rest of the sauce, it follows people anyway.',
    steps: [{ kind: 'gather', model: 'pepper', count: 6, task: 'Pick up the Volcano Peppers. Do not eat one' },
      { kind: 'race', gates: 6, pace: 4.6, task: 'You ate one! Run to the milk at the end of the pier' }],
    coins: 50, reward: { kind: 'trail', id: 'hot-sauce' } },
  { giver: 'courier-tabby', name: 'Courier Tabby', where: 'The Copper Claw delivery spot', title: 'Do Not Shake',
    pitch: 'Three parcels. One says FRAGILE. One says THIS WAY UP. One just says HELP. I don’t read them, I only carry them.',
    nag: 'Did you shake it? You shook it. It’s cross now.',
    thanks: 'No address on this one. It likes you. It bit everybody else. Company policy says it’s yours.',
    steps: [{ kind: 'deliver', model: 'parcel', to: ['marlo', 'pier-painter', 'boardwalk-skater'], task: 'Deliver three parcels without falling over' }],
    coins: 50, reward: { kind: 'wear', id: 'stowaway-box' } },
  { giver: 'king-clawd', name: 'King Clawd', where: 'Coconut Cove, off the boardwalk beach', title: 'There Can Be Only One King',
    pitch: 'WHO HEADBUTTS MY TREE? Oh. A goat. Finally, somebody useful. I am Clawd, King of the Beach, and people keep building CASTLES on it. Flatten them. All of them.',
    nag: 'I can feel turrets. I have very sensitive feet. All eight of them.',
    thanks: 'My enemies are flat AND you caught Pinchy! He’s run away nine times since breakfast. He bit me and he hugged you, so he’s yours now. Take the crown too. I have forty.',
    steps: [{ kind: 'smash', model: 'sandcastle', count: 6, reach: 24, task: 'Headbutt the rival sandcastles' },
      { kind: 'chase', model: 'baby-crab', count: 1, speed: 6.4, task: 'Pinchy has escaped! Catch the baby crab' }],
    coins: 120, reward: { kind: 'pet', id: 'pinchy' }, bonus: { kind: 'wear', id: 'clam-crown' } },

  // Lighthouse, woods and mountain
  { giver: 'lux', name: 'Lux Wick', where: 'Old Lighthouse', title: 'Lights Out',
    pitch: 'Every lantern on the headland blew out, and I only have the one match. They do light up when you bleat at them. I’ve never dared ask why.',
    nag: 'I can still see some dark. Over there. And there.',
    thanks: 'Look at that. The whole headland’s glowing. The fireflies would like to come with you, if that’s all right.',
    steps: [{ kind: 'bleat', model: 'lantern', count: 6, reach: 26, task: 'Bleat the lanterns back to life' }],
    coins: 45, reward: { kind: 'trail', id: 'fireflies' } },
  { giver: 'field-recordist', name: 'The Recordist', where: 'Whispering Pines', title: 'Nature, But Louder',
    pitch: 'Shh! I’m recording the forest. It’s very quiet. It’s TOO quiet. Nobody will buy it. Go and be the wildlife.',
    nag: 'Shh. No, I mean, don’t shh. Bleat!',
    thanks: 'That second bleat gave me chills. The butterflies made you something. They’ve got a sewing circle.',
    steps: [{ kind: 'bleat', model: 'microphone', count: 4, reach: 24, task: 'Bleat into the microphones' },
      { kind: 'pose', count: 1, seconds: 5, task: 'Now stand still and be a tree' }],
    coins: 50, reward: { kind: 'wear', id: 'butterfly-wings' } },
  { giver: 'tavi', name: 'Tavi Ridge', where: 'Mt. Gigga cable car', title: 'Snow Billies',
    pitch: 'Somebody built six snow goats on my landing, and the passengers keep queueing behind them. It’s been an hour. They’re very polite.',
    nag: 'Don’t look them in the eyes. They’re buttons.',
    thanks: 'Line’s moving! We use these rockets for avalanches. You use them for whatever goats use rockets for.',
    steps: [{ kind: 'smash', model: 'snow-billy', count: 6, reach: 22, task: 'Headbutt the snow goats' }],
    coins: 50, reward: { kind: 'yard', id: 'fireworks' } },
  { giver: 'trail-scout', name: 'The Trail Scout', where: 'Mt. Gigga trailhead', title: 'Top Goat Badge',
    pitch: 'I’ve got every badge except Goat Handling. You run the course, I hold the clipboard, we both win. I also need to see your knots.',
    nag: 'Clipboard’s ready! Are you ready? I’m SO ready.',
    thanks: 'Badge number forty! I brought a confetti cannon in case this ever happened. You have it. My arms are full of badges.',
    steps: [{ kind: 'race', gates: 8, pace: 4.2, task: 'Run the scout course before time runs out' }],
    coins: 50, reward: { kind: 'toy', id: 'confetti' } },
];

/** The big rhino's job is the Crane Yard rescue. It keeps its own rules and shows up in the job book. */
export const FOREMAN_JOB = { giver: 'port-foreman', name: 'The Big Rhino', where: 'Crane Yard', title: 'Rhino Rescue',
  pitch: 'Six little rhinos are stuck in crates at the Crane Yard. Bust them out, then go and see the big rhino.',
  reward: { kind: 'toy', id: 'foam' } } as const;

export type MissionId = GiverId;
export const missionFor = (id: GiverId): Mission | undefined => MISSIONS.find(mission => mission.giver === id);
export const JOB_TOTAL = MISSIONS.length + 1;

/** Quick repeatable work from the residents who live downtown. */
export const ODD_JOBS: readonly { title: string; pitch: string; thanks: string; step: Objective; coins: number }[] = [
  { title: 'Butterfingers', pitch: 'I dropped my shopping. All of it. In every direction. It’s a gift.', thanks: 'You’re a star. A hairy one.', coins: 25,
    step: { kind: 'gather', model: 'grocery', count: 5, reach: 18, task: 'Pick up the dropped shopping' } },
  { title: 'Not My Chicken', pitch: 'There are chickens following me. I don’t own chickens. Please make them someone else’s problem.', thanks: 'Peace at last. Oh no, here comes a duck.', coins: 30,
    step: { kind: 'chase', model: 'chicken', count: 2, speed: 5, task: 'Catch the stray chickens' } },
  { title: 'Running Late', pitch: 'I’m late, I’m sweaty, and I don’t know the way. Run it first and tell me if there are stairs.', thanks: 'No stairs? You’ve saved my trousers.', coins: 30,
    step: { kind: 'race', gates: 5, pace: 4.2, task: 'Test the shortcut before time runs out' } },
  { title: 'Fly-Tipping', pitch: 'Someone left junk outside my door. I’d move it myself, but look at these sleeves.', thanks: 'Smashed to bits. That’s basically recycling.', coins: 25,
    step: { kind: 'smash', model: 'junk', count: 4, reach: 16, task: 'Headbutt the junk' } },
  { title: 'Free Concert', pitch: 'I’m having a rubbish day. Do something. Anything. Dance?', thanks: 'I’m smiling. I didn’t know I still could.', coins: 30,
    step: { kind: 'dance', moves: ['jump', 'bleat', 'headbutt', 'jump'], seconds: 8, task: 'Cheer them up with a dance' } },
  { title: 'Street Fish', pitch: 'Someone has been leaving fish around. I need to know if it’s a crime or lunch.', thanks: 'Lunch, then. Thank you for your service.', coins: 30,
    step: { kind: 'lick', model: 'fish', count: 3, reach: 16, task: 'Lick the mystery fish' } },
  { title: 'Mind My Spot', pitch: 'I’m popping to the loo. Stand here and look like me for a bit.', thanks: 'Nobody noticed! I’m a little offended.', coins: 20,
    step: { kind: 'pose', count: 1, seconds: 6, task: 'Hold their place' } },
];
/** Odd jobs finished before the residents club together for the music trail. */
export const ODD_JOB_PRIZE = 6;

/** The house grows as the job book fills up. */
export const HOME_LEVELS = [
  { at: 0, name: 'Aunt Gertrude’s Place', note: 'It has horns, a mouth and a very long doormat.' },
  { at: 5, name: 'Home Sweet Goat', note: 'Flower beds, bunting and a proper garden path.' },
  { at: 12, name: 'The Goat House', note: 'A lookout tower with a flag you can see from the village.' },
  { at: 20, name: 'Billy Manor', note: 'Neon horns and two searchlights. The neighbours love it.' },
  { at: JOB_TOTAL, name: 'Gigga Palace', note: 'Solid gold roof. Everybody on the island chipped in.' },
] as const;
export const homeLevel = (jobs: number): number => HOME_LEVELS.reduce((level, step, i) => jobs >= step.at ? i : level, 0);
