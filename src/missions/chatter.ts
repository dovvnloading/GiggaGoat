import type { GiverId } from './catalogue';

/** What people say once their job is done. A different line each visit, in order, so nobody repeats themselves straight away. */
const CHATTER: Partial<Record<GiverId, readonly string[]>> = {
  marnie: ['A parcel came for “the goat”. It was hay. I have eaten it for you.', 'I can fit nine letters in this beak. Ten if they are rude ones.', 'The island is much tidier since you turned up. Louder, but tidier.'],
  'garden-forager': ['The radishes still talk about you. Mostly screaming.', 'I put up a sign: NO GOATS. Then I drew a little heart on it.', 'Listen to that. A garden growing. And you chewing.'],
  'produce-mascot': ['I am sixty per cent water and forty per cent business.', 'Somebody asked if I was ripe today. Very personal question.', 'Every melon you saved sends its love. They cannot talk. I checked.'],
  pip: ['Fresh batch! Do not lick these. All right, one.', 'I dreamed about a doughnut as big as the lighthouse. Best night of my life.', 'You have flour on your nose. You were not even near the flour.'],
  erin: ['The oven is behaving. I think it is scared of you.', 'I named a loaf after you. It is lumpy and it fell over.', 'Bread is just toast that has not been brave yet.'],
  vesper: ['Quiet night. I like those. You are ruining it, but gently.', 'I wrote you into a song. You are the thunder.', 'The lanterns stay lit now. Even the moths say thanks.'],
  noni: ['Best set we ever played, and half the band was a goat.', 'That wig suits you. It suited me first, but still.', 'If you hear a noise, that is not a noise. That is track four.'],
  sailor: ['Hearts everywhere! I am still finding them in my coat.', 'Love is like the sea. Big, salty, and it gets in your boots.', 'Got any more romance to deliver? No? Just standing there being handsome, then.'],
  beth: ['You again! I was just telling a wall about you.', 'I have decided we are best friends. There is paperwork.', 'My hair is not a wig. Please stop headbutting it to check.'],
  skyler: ['I counted the stars again. One of them winked.', 'If anyone asks, that blue streak was a comet and not a goat.', 'I am very serious. This hat is very serious. Look at the sky with me.'],
  max: ['Busking tip: if they walk away, sing louder.', 'Somebody put a button in my hat. I am wearing it. Fashion.', 'You dance like nobody is watching. We were all watching.'],
  matt: ['Nothing has exploded since Tuesday. I am bored.', 'My new machine turns cheese into slightly older cheese.', 'Science question: why are you like this?'],
  'gingham-mouse': ['I keep one suitcase packed. It is full of snacks.', 'The market is lovely today. Nobody has screamed since lunch.', 'You carried those bags like a gentleman. A gentleman with hooves.'],
  'boardwalk-listener': ['I have listened to your bleat four hundred times. The remix is better.', 'Will you sign my hoodie? With your hoof? Again?', 'I started your fan club. It is me and a very confused gull.'],
  marlo: ['Tide is in. Tide is out. That is the news.', 'Fish keep asking after you. Well. They open and shut their mouths.', 'I knitted this hat myself. The fish chose the colour.'],
  'boardwalk-skater': ['That run was unreal. I showed everyone. I had to do the noises myself.', 'New trick. I call it the Falling Over. Nailed it nine times today.', 'Kickflips are easy. You just need wheels. And knees.'],
  'paddle-club-regular': ['Water’s flat as a pancake. A wet pancake. Do not eat it.', 'Two rules: life jacket on, goat off the boat.', 'I have paddled round this whole island. You swam it by accident.'],
  'bell-collar-kitten': ['Lemonade! One coin! Two coins if you breathe on it.', 'I sold out before lunch. Then I drank the last one. So I sold out twice.', 'My bell only rings when I am being sneaky. It is a bad system.'],
  'seafront-jogger': ['Six miles today! You were asleep for five of them.', 'I tried running like you. I hit a bin.', 'Stretch with me! No? You just stood on my foot. That counts.'],
  'junior-paddler': ['I am going to be a captain when I am bigger. Or a goat.', 'My arm bands are not for babies. They are for professionals.', 'Watch me! Watch! Did you watch? I was only standing.'],
  'dinner-reservation': ['The soup was adequate. From me, that is a love letter.', 'I gave this whole island four stars. You were the missing one.', 'I have written a review of you. “Chewy, but honest.”'],
  'supper-club-penguin': ['One is not overdressed. Everyone else is underdressed.', 'I do not waddle. I promenade.', 'Splendid to see you. Do wipe your hooves, there’s a good goat.'],
  'harbor-pilot': ['Clear skies! Also clear seas. I should really look where I’m going.', 'These goggles? Just for looks. I cannot see a thing.', 'You flew further than my last boat did.'],
  'striped-deckhand': ['Arr. I was told to say that. It is in my contract.', 'This is not a frown. This is my happy face. Look closer.', 'Knots are easy. Undoing them is why we own scissors.'],
  'bandana-tabby': ['The orchard is safe. For now. *narrows eyes at apple*', 'I wear the mask so the fruit does not recognise me.', 'You smell of apples. I am not accusing anyone. Yet.'],
  'ferry-passenger': ['I have taken nine hundred photos. You are blinking in all of them.', 'I was only staying one day. That was in March.', 'Is it always this lively? Oh. It is you. I see.'],
  'pier-painter': ['I call this one “Goat, Running Through My Painting”.', 'Everything is purple today. I have only got purple left.', 'Art is never finished. Mostly because you keep stepping in it.'],
  'sailor-gull': ['Tide’s turning. So am I. I got dizzy.', 'They are chocolate, you know. The coins. I ate your pension.', 'I am not like the other gulls. I ask before I steal chips.'],
  'king-clawd': ['MY TINY SUBJECT RETURNS. I HAVE MISSED YOUR LITTLE FEET.', 'THE CROWN SUITS YOU. IT WAS PINCHING MY EYES ANYWAY.', 'BE GOOD TO PINCHY. HE IS SMALL AND FULL OF RAGE.'],
  lux: ['Light’s burning steady. You can stop waving, the boats can see.', 'A hundred and twelve steps up. I count them every night, in case one leaves.', 'Fireflies followed you home, did they? They like a kind face.'],
  'field-recordist': ['Shh. Hear that? That was you, going “hear what”.', 'I have forty hours of wind. Want the highlights?', 'My favourite sound is still your landing. Wallop. Beautiful.'],
  tavi: ['Good legs, good air, good mountain. What else is there?', 'I am a mountain goat. You are a… surprising goat.', 'If you fall off again, do the spin. The tourists loved the spin.'],
  'trail-scout': ['I drew you on the map! You are the smudge.', 'Scout motto: be prepared. Goat motto: be on the roof.', 'I have got a badge for map reading. I got lost collecting it.'],
  'chef-otter': ['Special today is soup. It was meant to be a pie. Do not ask.', 'I put one tiny pepper in the staff lunch. We have no staff now.', 'You can come in the kitchen. Your breath has to wait outside.'],
  'courier-tabby': ['Got a parcel here for “occupant”. Everybody says it is not them.', 'I am never late. Everybody else is early. Rude, really.', 'One of today’s parcels is purring. So am I. We are getting on.'],
  'port-foreman': ['Every little rhino is home, thanks to you. Go and make a mess with that Foam-zooka!', 'The crates are empty and my heart is full. That is not on the paperwork.', 'The little ones do your headbutt now. On me. All day.'],
};
/** The next thing somebody has to say. `visit` counts up by one each time. */
export function chat(giver: GiverId, visit: number, otherwise: string): string { const lines = CHATTER[giver]; return lines ? lines[visit % lines.length]! : otherwise; }
export const CHATTY = Object.keys(CHATTER) as GiverId[];
