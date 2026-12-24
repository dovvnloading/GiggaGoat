import type { GiverId } from '../catalogue';
import type { MakeSet } from './set';
import { make as marnie } from './marnie';
import { make as gardenForager } from './garden-forager';
import { make as produceMascot } from './produce-mascot';
import { make as pip } from './pip';
import { make as erin } from './erin';
import { make as vesper } from './vesper';
import { make as sailor } from './sailor';
import { make as beth } from './beth';
import { make as skyler } from './skyler';
import { make as max } from './max';
import { make as matt } from './matt';
import { make as ginghamMouse } from './gingham-mouse';
import { make as boardwalkListener } from './boardwalk-listener';
import { make as marlo } from './marlo';
import { make as boardwalkSkater } from './boardwalk-skater';
import { make as paddleClubRegular } from './paddle-club-regular';
import { make as bellCollarKitten } from './bell-collar-kitten';
import { make as seafrontJogger } from './seafront-jogger';
import { make as juniorPaddler } from './junior-paddler';
import { make as dinnerReservation } from './dinner-reservation';
import { make as supperClubPenguin } from './supper-club-penguin';
import { make as harborPilot } from './harbor-pilot';
import { make as stripedDeckhand } from './striped-deckhand';
import { make as bandanaTabby } from './bandana-tabby';
import { make as ferryPassenger } from './ferry-passenger';
import { make as pierPainter } from './pier-painter';
import { make as sailorGull } from './sailor-gull';
import { make as lux } from './lux';
import { make as fieldRecordist } from './field-recordist';
import { make as tavi } from './tavi';
import { make as trailScout } from './trail-scout';

/** The scenery each job brings along. One file per person. */
export const SETS: Partial<Record<GiverId, MakeSet>> = {
  marnie, 'garden-forager': gardenForager, 'produce-mascot': produceMascot, pip, erin, vesper, sailor, beth, skyler, max, matt, 'gingham-mouse': ginghamMouse, 'boardwalk-listener': boardwalkListener, marlo, 'boardwalk-skater': boardwalkSkater, 'paddle-club-regular': paddleClubRegular, 'bell-collar-kitten': bellCollarKitten, 'seafront-jogger': seafrontJogger, 'junior-paddler': juniorPaddler, 'dinner-reservation': dinnerReservation, 'supper-club-penguin': supperClubPenguin, 'harbor-pilot': harborPilot, 'striped-deckhand': stripedDeckhand, 'bandana-tabby': bandanaTabby, 'ferry-passenger': ferryPassenger, 'pier-painter': pierPainter, 'sailor-gull': sailorGull, lux, 'field-recordist': fieldRecordist, tavi, 'trail-scout': trailScout,
};
