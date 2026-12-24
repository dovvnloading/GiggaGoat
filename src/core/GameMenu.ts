import { SHOP_STOCK, shopItem } from './SnotShop';
import { HOUSE_MENU } from '../world/copper-claw';
import type { Game } from './Game';
import type { GameView } from './GameView';
import type { GameAudio } from './GameAudio';
import { saveGame, type GameSettings } from './Persistence';
import { hudObjectiveParts } from './GameHudState';
import { MODE_DEFAULTS, TICKS_PER_SECOND, type ModeId, type Difficulty as BotDifficulty } from '../modes';
import type { PoiId } from '../world';
import { HUD_SPRITES, hudSpriteImage } from './HudSprites';
import { gigBoardGoal, gigBoardIcon } from './GigBoardPresentation';
import { MENU_SPRITES, menuButtonSkin, menuSkin, menuSpriteUrl, type MenuSpriteName } from './MenuSprites';
import titleArt from './assets/menu/07_key_art.png?url';
import { drawGuideMap, fieldGuideBody, guideArt } from './FieldGuide';
import guideStyles from './field-guide.css?inline';
import menuStyles from './island-menus.css?inline';
import pauseObjects from './assets/menu/pause-objects.webp?url';
import { esc, KEEPSAKE_PAGE_SIZE, PAGE_SIZE, pager, panelHead, pauseBody, pauseTabs, SHELVES, shelfFor,
  shelfItems, toyBody, TRAVEL_TABS, travelBody, travelRides, type PauseTab, type Shelf, type TravelTab } from './IslandMenus';

import { TOYS } from './Toybox';
import { rideIds, type Ride } from './IslandTravel';
import { TRAVEL_TRIALS, trialIds, trialTime } from './TravelTrials';

import { DISPATCHES } from './IslandPost';
import postcardSheet from './assets/island-post/postcards.webp?url';
import postmasterPortrait from './assets/island-post/marnie.webp?url';

import { KEEPSAKES, isCostume, type ItemId } from './Keepsakes';
import { exhibitView } from './KeepsakeVisuals';
import './keepsakes.css';
import { TOWN_SECRETS, type TownId } from './TownSites';
import type { HappeningMessage } from './IslandHappenings';
import { WinterlightUI } from './winterlight-ui';
import { WonderUI } from './wonder-ui';
import { MissionUI } from '../missions/MissionUI';

type Screen = 'winterlight' | 'wonders' | 'missions' | 'town-book' | 'shop' | 'dinner' | 'guide' | 'keepsakes' | 'trials' | 'post' | 'travel' | 'toybox' | 'title' | 'playing' | 'pause' | 'party' | 'party-confirm' | 'settings' |
  'board' | 'gig-results' | 'party-results' | 'exit-confirm' | 'bindings';
const CSS = `
/* Paint each frame as one texture. Fractional desktop scales reveal gaps between CSS border-image tiles. */
.gg-shell{position:absolute;inset:0;z-index:15;display:grid;place-items:center;
  --gg-frame-fit:center / 100% 100% no-repeat border-box;
  --gg-stat-art:url('${menuSpriteUrl(MENU_SPRITES.stat)}');
  --gg-back-art:url('${menuSpriteUrl(MENU_SPRITES.back)}');
  --gg-check-art:url('${menuSpriteUrl(MENU_SPRITES.checkboxChecked)}');
  --gg-purple-art:url('${menuSpriteUrl(MENU_SPRITES.purpleNormal)}');
  --gg-gold-art:url('${menuSpriteUrl(MENU_SPRITES.yellowNormal)}');
  padding:12px;background:linear-gradient(120deg,#121632bf,#242044c4 66%,#16182fc4);
  font:900 15px/1.3 "Trebuchet MS","Arial Rounded MT Bold","Arial Black",system-ui,sans-serif;
  color:#fff4d6;text-shadow:1px 2px 1px #42304a,0 3px 3px #2c2148ad;
  -webkit-font-smoothing:antialiased}
.gg-shell *{box-sizing:border-box}
.gg-shell [hidden]{display:none!important}
.gg-post-head,.gg-post-actions{display:flex;gap:12px;align-items:center;justify-content:center}
.gg-post-actions{flex-wrap:wrap}
.gg-post-head img{width:70px;height:70px;object-fit:cover;border:3px solid #b3834e;border-radius:50%}
.gg-post-head p,.gg-post-card p{margin:4px 0}
.gg-post-cards{display:grid;gap:9px;text-align:left;margin:12px 0}
.gg-post-card{display:grid;grid-template-columns:clamp(70px,18vw,105px) minmax(0,1fr);align-items:center;gap:12px;padding:8px;background:#fff1d1;border:1px solid #c19865;border-radius:8px;color:#3d291f;text-shadow:none}
.gg-post-card i{aspect-ratio:1;background-image:var(--postcards);background-size:400% 200%;border-radius:3px}
.gg-post-card h3{margin:0;font-size:1.05rem}.gg-shell .gg-post-card p{color:#513c2e;font-size:.9rem;font-weight:600;line-height:1.4;margin:4px 0 8px}
.gg-shell .gg-post-card .gg-art-button,.gg-shell .gg-post-actions .gg-art-button{width:auto;min-height:34px;font-size:.82rem}
.gg-shell-panel{position:relative;width:min(610px,100%);max-height:calc(100dvh - 24px);
  min-width:0;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin;
  padding:clamp(10px,2.5vw,22px) clamp(13px,3vw,26px);
  border:27px solid transparent;background:var(--gg-sprite) var(--gg-frame-fit);
  filter:drop-shadow(0 11px 1px #17132aa0) drop-shadow(0 24px 32px #1111269a)}
.gg-shell-eyebrow{font-size:11px;letter-spacing:2.2px;color:#a8e0ff;text-transform:uppercase}
.gg-shell h1{font-size:clamp(42px,7vw,69px);color:#ffdc40;line-height:.94;
  margin:8px 0 16px;font-weight:1000;letter-spacing:-2px;-webkit-text-stroke:1px #954931;
  text-shadow:2px 3px 0 #9b4a35,4px 6px 0 #643a95}
.gg-shell h2{font-size:clamp(27px,5vw,43px);line-height:1.05;color:#ffdc40;
  margin:7px 0 13px;letter-spacing:-.6px;text-shadow:2px 3px #673884}
.gg-shell p{margin:7px 0 15px;font-size:14px;line-height:1.44;color:#fff0e6}
.gg-shell .gg-options{display:grid;gap:7px}
.gg-toy-catalog{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}
.gg-toy-card{display:grid;grid-template-columns:46px 1fr;align-items:center;gap:8px;padding:7px;text-align:left;color:#fff1d6;font:inherit;cursor:pointer;border:1px solid #8862a2;border-radius:9px;background:#33204c}
@media(max-height:420px) and (min-width:420px){
 .gg-shell .gg-toy-panel{padding:3px 8px;border-width:18px;max-height:calc(100dvh - 10px)}
 .gg-shell .gg-toy-panel h2{font-size:24px;margin:0}.gg-shell .gg-toy-panel p{margin:2px 0 5px}
 .gg-shell .gg-toy-panel .gg-settings-head{margin:0}
 .gg-shell .gg-toy-panel .gg-toy-card{min-height:0;padding:4px}
 .gg-shell .gg-toy-panel .gg-toy-catalog{gap:4px}
}
.gg-toy-card:hover,.gg-toy-card:focus-visible{outline:2px solid #ffda66;background:#583269}
.gg-toy-card[aria-pressed=true]{border-color:#ffd766}
.gg-toy-card[data-locked]{cursor:default;opacity:.72}.gg-toy-card[data-locked] i{filter:brightness(0) opacity(.55)}
.gg-toy-card i{width:46px;height:46px;border-radius:7px;background:var(--toy-icons) 0 0/300% 200%}
.gg-toy-card strong,.gg-toy-card small{display:block}.gg-toy-card strong{color:#ffe494}.gg-toy-card small{font-size:clamp(13px,.8vw,15px);line-height:1.28;font-weight:500;margin-top:3px}
@media(max-width:540px){.gg-toy-card{grid-template-columns:30px 1fr;padding:5px;gap:4px}.gg-toy-card i{width:30px;height:30px}.gg-toy-card small{font-size:10px}}
@media(max-width:380px){.gg-toy-catalog{grid-template-columns:1fr}}
.gg-shell button,.gg-shell select,.gg-shell input{font:inherit}
.gg-shell button{cursor:pointer;font-weight:1000;touch-action:manipulation}
.gg-shell .gg-art-button{display:flex;align-items:center;width:100%;min-height:68px;
  padding:5px 16px;border:18px solid transparent;
  background:var(--gg-sprite) var(--gg-frame-fit);
  color:#fff9e4;text-align:left;font-size:clamp(13px,1.45vw,17px);letter-spacing:.3px;
  text-shadow:1px 2px 0 #493277;transition:transform .09s}
.gg-shell .gg-art-button.gg-primary{color:#432d28;text-shadow:0 1px #fff1b7}
.gg-shell .gg-art-button:active{filter:brightness(.94)}
.gg-shell button:focus-visible,.gg-shell select:focus-visible,
.gg-shell input:focus-visible{outline:3px solid #ffe44b;outline-offset:2px}
.gg-shell .gg-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:10px 0 18px}
.gg-shell label{display:grid;gap:7px;font-size:12px;letter-spacing:.7px}
.gg-shell select{appearance:none;color-scheme:dark;width:100%;min-width:0;min-height:48px;color:#fff3da;
  border:12px solid transparent;background:var(--gg-field-art) var(--gg-frame-fit);
  accent-color:#ffe248;padding:2px 22px 2px 5px}
.gg-shell select option{background:#302250;color:#fff4d6}
.gg-shell label.gg-select-label{position:relative}
.gg-shell label.gg-select-label::after{content:"▾";position:absolute;right:15px;
  bottom:12px;color:#ffe257;font-size:17px;pointer-events:none;text-shadow:1px 1px #45243f}
.gg-shell .gg-range{display:flex;align-items:center;gap:13px}
.gg-shell input.gg-slider{--gg-thumb:34px;--gg-thumb-radius:17px;
  --gg-fill-stop:calc(var(--gg-thumb-radius) + (100% - var(--gg-thumb)) * var(--gg-ratio));
  --gg-track-fill:linear-gradient(180deg,#fff3 0%,transparent 59%,#27112738 100%),
    linear-gradient(90deg,#93ed2f 0 var(--gg-fill-stop),#3d283e var(--gg-fill-stop) 100%);
  --gg-thumb-art:var(--gg-sprite) -200px -3px/383px 42px no-repeat;
  appearance:none;-webkit-appearance:none;flex:1;min-width:0;margin:0;
  height:42px;border:0;border-radius:11px;padding:0;cursor:pointer;background:transparent}
.gg-shell input.gg-slider::-webkit-slider-runnable-track{box-sizing:border-box;
  height:26px;border:2px solid #f4c772;border-radius:100px;background:var(--gg-track-fill);
  box-shadow:inset 0 2px 4px #2d1923,0 1px 2px #190d2f}
.gg-shell input.gg-slider::-moz-range-track{box-sizing:border-box;
  height:26px;border:2px solid #f4c772;border-radius:100px;background:var(--gg-track-fill);
  box-shadow:inset 0 2px 4px #2d1923,0 1px 2px #190d2f}
.gg-shell input.gg-slider::-webkit-slider-thumb{appearance:none;-webkit-appearance:none;
  width:var(--gg-thumb);height:var(--gg-thumb);margin-top:-6px;border:0;border-radius:50%;
  background:var(--gg-thumb-art);box-shadow:0 2px 2px #261328d9}
.gg-shell input.gg-slider::-moz-range-thumb{width:var(--gg-thumb);height:var(--gg-thumb);
  border:0;border-radius:50%;background:var(--gg-thumb-art);box-shadow:0 2px 2px #261328d9}
.gg-shell output{min-width:52px;text-align:right;color:#ffe153;font-size:15px;font-variant-numeric:tabular-nums}
.gg-shell .gg-board-offers{display:grid;gap:7px;margin:0 0 10px}
.gg-shell .gg-board-choice{
  position:relative;display:grid;grid-template-columns:39px minmax(0,1fr);align-items:center;gap:9px;
  width:100%;height:68px;padding:5px 29px 5px 8px;border:10px solid transparent;
  border-radius:11px;background:var(--gg-sprite) var(--gg-frame-fit);color:#fff1d7;text-align:left
}
.gg-shell .gg-board-choice:hover{filter:brightness(1.12)}
.gg-shell .gg-board-choice[aria-pressed="true"]::after{
  content:"";position:absolute;right:2px;top:50%;width:24px;height:24px;transform:translateY(-50%);
  background:var(--gg-check-art) center/contain no-repeat;pointer-events:none
}
.gg-shell .gg-board-choice strong{display:block;color:#ffe092;font-size:clamp(14px,2.4vw,18px);line-height:1.08}
.gg-shell .gg-board-icon{width:34px;height:34px;object-fit:contain;justify-self:center}
.gg-shell .gg-board-grass{display:block}
.gg-shell .gg-board-meta{display:flex;flex-wrap:wrap;gap:1px 10px;margin-top:4px;line-height:1.2;font-size:clamp(12px,.8vw,14px)}
.gg-shell .gg-board-difficulty{color:#c8e4fb}
.gg-shell .gg-board-coins{color:#ffedaf}
.gg-shell .gg-board-note{min-height:3.8em;margin:0 0 8px;padding:4px 8px;border-left:2px solid #ffc962;font-size:clamp(13px,.82vw,15px)}
.gg-shell .gg-board-refresh{margin:7px 0 0;font-size:clamp(12px,.76vw,14px);color:#e6d6ec}
.gg-shell .gg-board-actions{grid-template-columns:minmax(0,1.5fr) minmax(0,1fr)}
.gg-shell .gg-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px;margin:18px 0}
.gg-shell .gg-stat{display:flex;flex-direction:column;justify-content:center;align-items:center;
  min-width:0;min-height:90px;padding:3px 5px;border:14px solid transparent;
  background:var(--gg-sprite) var(--gg-frame-fit);text-align:center;
  color:#fff3db;font-size:clamp(9px,1.05vw,12px)}
.gg-shell .gg-stat strong{display:block;color:#ffe147;font-size:clamp(17px,2.1vw,24px);line-height:1.1}
.gg-shell .gg-gig-progress strong{font-size:clamp(13px,2.1vw,24px)}
.gg-shell .gg-gig-progress span{margin-top:2px}
.gg-shell .gg-gig-result-return{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}
.gg-shell .gg-party-results-panel{display:grid;grid-template-rows:auto minmax(0,1fr) auto auto;
  gap:clamp(8px,1.5dvh,14px);overflow:hidden}
.gg-shell .gg-party-results-head h2{margin:4px 0 9px}
.gg-shell .gg-results{min-height:0;list-style:none;margin:0;padding:2px 3px 2px 2px;
  overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-gutter:stable}
.gg-shell .gg-results li{display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:3px 10px;
  padding:7px 10px;border-radius:8px;background:#ffffff19;font-size:clamp(11px,1.45vw,14px)}
.gg-shell .gg-results li+li{margin-top:4px}
.gg-shell .gg-results li[data-result-you]{background:#4b3248;box-shadow:inset 0 0 0 1px #ffd477}
.gg-shell .gg-results:focus-visible{outline:2px solid #ffe44b;outline-offset:-2px}
.gg-shell .gg-party-results-panel .gg-options{grid-template-columns:minmax(0,1.35fr) minmax(0,1fr);gap:9px;padding:3px}
.gg-shell .gg-party-results-panel .gg-art-button{min-height:54px;padding:2px 8px;
  border-width:13px;border-image-width:13px}
.gg-shell .gg-party-results-panel footer{margin:0;padding:0 3px}
.gg-shell .gg-result-label{display:flex;align-items:baseline;gap:6px}
.gg-shell .gg-result-rank{color:#ffe092;font-variant-numeric:tabular-nums}
.gg-shell .gg-result-tie,.gg-shell .gg-result-you{color:#fff0a2;font-size:.78em;letter-spacing:.55px}
.gg-shell .gg-result-measure{display:flex;flex-wrap:wrap;column-gap:6px;align-items:baseline}
.gg-shell .gg-result-measure small{color:#e3cfe9}
.gg-shell .gg-party-outcome{display:grid;gap:2px;margin:0}
.gg-shell .gg-party-outcome strong{font-size:clamp(18px,2.8vw,27px);color:#ffe092;line-height:1.1}
.gg-shell .gg-party-outcome span{font-size:clamp(11px,1.4vw,14px);color:#f0ddeb}
.gg-shell footer{margin-top:14px;color:#e0cfea;font-size:clamp(10px,1.15vw,12px);line-height:1.5}
.gg-shell .gg-party-grid{grid-template-columns:repeat(2,minmax(0,1fr));align-items:start}
.gg-shell .gg-party-brief{display:flex;align-items:center;gap:10px;min-width:0;min-height:96px;padding:2px 6px;
  border:13px solid transparent;background:var(--gg-sprite) var(--gg-frame-fit)}
.gg-shell .gg-party-brief-art{flex:none;width:clamp(58px,4.6vw,84px);height:auto;filter:drop-shadow(0 3px 2px #1d103080)}
.gg-shell .gg-party-brief>span{min-width:0}
.gg-shell .gg-party-brief strong{display:block;color:#ffe092;font-size:clamp(14px,.95vw,17px)}
.gg-shell .gg-party-brief p{margin:4px 0 0;color:#fbf0dd;font-size:clamp(13px,.85vw,16px);line-height:1.28}
.gg-shell .gg-control-jump{display:flex;align-items:center;justify-content:space-between;
  gap:8px;width:100%;min-height:42px;margin:0 0 14px;padding:3px 8px;
  border:9px solid transparent;background:var(--gg-sprite) var(--gg-frame-fit);
  color:#ffedbd;font-size:13px;text-align:left}
.gg-shell .gg-control-table{width:100%;border-collapse:collapse;scroll-margin-block-start:5px;
  font-size:clamp(11px,1.25vw,13px);line-height:1.3;text-shadow:none}
.gg-shell .gg-control-table:focus-visible{outline:2px solid #ffe44b;outline-offset:2px}
.gg-shell .gg-control-table caption{margin-bottom:7px;font-size:14px;color:#ffe092;text-align:left}
.gg-shell .gg-control-table :is(th,td){padding:5px;text-align:left;vertical-align:top;border-bottom:1px solid #e8cf993b}
.gg-shell .gg-control-table thead{color:#ffe092;background:#19173194}
.gg-shell .gg-control-table td{color:#fff3e8;font-weight:700}
.gg-shell .gg-settings-head{display:flex;align-items:start;justify-content:space-between;gap:12px}
.gg-shell .gg-settings-back{display:inline-flex;align-items:center;flex:0 0 auto;
  min-height:44px;border:0;border-radius:9px;padding:0 6px 0 40px;color:#fff7df;
  background:var(--gg-sprite) left center/34px 34px no-repeat;
  font-size:13px;text-shadow:1px 2px #493277;transition:transform .08s}
.gg-shell .gg-settings-back:hover{color:#ffe092}
.gg-shell .gg-settings-back:active{transform:translateY(1px)}
.gg-shell .gg-settings-tabs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));
  gap:5px;margin:1px 0 13px}
.gg-shell .gg-tab{display:grid;place-items:center;min-width:0;height:58px;
  padding:27px 4px 2px;border:0;
  background:var(--gg-sprite) var(--gg-frame-fit);color:#fff5df;text-shadow:0 2px #4d245c;
  font-size:clamp(13px,1vw,16px);letter-spacing:.2px;text-align:center}
.gg-shell .gg-tab:hover{filter:brightness(1.12)}
.gg-shell .gg-tab[aria-selected="true"]{color:#4c2b1a;text-shadow:0 1px #ffe39c}
.gg-shell .gg-tab>span{pointer-events:none}
.gg-shell[data-screen="settings"] .gg-shell-panel{display:grid;grid-template-rows:auto auto minmax(0,1fr) auto;overflow:hidden}
.gg-shell .gg-settings-content{min-height:0;min-width:0;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin;padding:5px}
.gg-shell .gg-settings-content>.gg-setting{margin:0 0 20px}
.gg-shell .gg-settings-content select{padding-right:26px}
.gg-shell .gg-setting-row{display:flex;align-items:center;justify-content:space-between;
  min-height:64px;gap:14px;margin-bottom:16px;font-size:13px;letter-spacing:.7px}
.gg-shell .gg-switch{flex:0 0 auto;width:106px;height:54px;padding:0;border:0;
  background:var(--gg-sprite) center/100% 100% no-repeat}
.gg-shell .gg-check{flex:0 0 auto;width:48px;height:48px;padding:0;border:0;
  background:var(--gg-sprite) center/100% 100% no-repeat}
.gg-shell .gg-settings-note{margin:7px 0 0;font-size:12px;line-height:1.4;color:#dfd0e8}
.gg-shell .gg-visually-hidden{position:absolute;width:1px;height:1px;overflow:hidden;
  clip-path:inset(50%);white-space:nowrap}
@media(max-height:460px) and (min-width:511px){
 .gg-shell .gg-party-grid{gap:7px 10px;margin:7px 0 9px}
 .gg-shell .gg-party-brief{padding:5px 7px}
 .gg-shell .gg-party-actions{grid-template-columns:1fr}
 .gg-shell :is(.gg-party-actions,.gg-board-actions) .gg-art-button{min-height:47px;padding:2px 8px;border-width:13px;border-image-width:13px}
}
@media(max-height:460px){
 .gg-shell .gg-party-results-panel{padding:8px 12px;border-width:20px;border-image-width:20px}
 .gg-shell .gg-party-results-head h2{margin:2px 0 5px}
 .gg-shell .gg-party-results-panel .gg-art-button{min-height:44px;border-width:10px;border-image-width:10px}
 .gg-shell .gg-party-results-panel .gg-results li{padding:5px 8px}
}
@media(max-height:460px) and (min-width:480px){
 .gg-shell[data-screen="settings"] .gg-shell-panel{padding:5px 9px;border-width:18px;border-image-width:18px}
 .gg-shell[data-screen="settings"] .gg-settings-head{align-items:center}
 .gg-shell[data-screen="settings"] h2{font-size:24px;margin:2px 0 4px}
 .gg-shell .gg-settings-tabs{margin:2px 0 5px}
 .gg-shell .gg-settings-tabs .gg-tab{height:50px;padding-top:23px}
 .gg-shell .gg-settings-content{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));align-content:start;align-items:center;gap:8px 16px}
 .gg-settings-content :is(.gg-control-jump,.gg-control-table,.gg-settings-note){grid-column:1/-1}
 .gg-shell .gg-settings-content :is(.gg-control-jump,.gg-setting,.gg-setting-row){margin:0;min-width:0}
 .gg-shell .gg-settings-content .gg-setting-row{min-height:44px;gap:6px}
 .gg-shell .gg-settings-content .gg-switch{width:86px;height:44px}
 .gg-shell .gg-settings-content .gg-range{gap:5px}
 .gg-shell[data-screen="settings"] footer{margin-top:5px}
}
@media(max-width:510px){
 .gg-shell{padding:6px}
 .gg-shell-panel{width:100%;max-height:calc(100dvh - 12px);border-width:20px;
   border-image-width:20px;padding:8px 10px}
 .gg-shell h1{font-size:44px}
 .gg-shell .gg-grid{grid-template-columns:1fr;gap:7px}
 .gg-shell .gg-stats{gap:2px}
 .gg-shell .gg-stat{min-height:79px;border-width:10px;border-image-width:10px}
 .gg-shell .gg-art-button{min-height:59px;font-size:13px}
 .gg-shell .gg-control-table :is(th,td){padding:4px}
 .gg-shell .gg-tab{height:50px;padding-top:23px}
}
@media(max-width:510px) and (max-height:700px){
 .gg-shell .gg-party-actions .gg-art-button{
   min-height:46px;padding:2px 7px;border-width:11px;border-image-width:11px}
 .gg-shell .gg-party-actions{gap:4px}
 .gg-shell[data-screen="party"] h2{margin:3px 0 7px}
 .gg-shell[data-screen="party"] footer{margin-top:6px}
}
`;
const menuButton = (action: string, label: string, primary = false): string =>
  `<button type="button" data-action="${action}" class="gg-art-button ${primary ? 'gg-primary' : ''}" ${menuButtonSkin(primary)}><span>${label}</span></button>`;
type SettingsTab = 'controls' | 'video' | 'audio';
const SETTINGS_TABS: readonly SettingsTab[] = ['controls', 'video', 'audio'];
const nice = (value: string): string => value.replace(/-/g, ' ').toUpperCase();

const PARTY_ROUNDS: Record<ModeId, { name: string; venue: string; objective: string }> = {
  'rising-tide': {
    name: 'Rising Tide', venue: 'Billy Isle · start in Hoofington',
    objective: 'As the sea rises, follow amber arrows uphill. Outlast the other goats.',
  },
  'king-of-the-peak': {
    name: 'King of the Peak', venue: 'Mt. Gigga summit',
    objective: `Get closer to the summit center than your rivals. First to ${MODE_DEFAULTS.peakTargetScore} points wins.`,
  },
  'hay-heist': {
    name: 'Hay Heist', venue: 'Crane Yard · haul lane',
    objective: `Steal rival hay and bring it to your barn. First team to ${MODE_DEFAULTS.hayTargetScore} deliveries wins.`,
  },
};

type Binding = { action: string; keyboard: string; gamepad: string; quick?: boolean };
const BINDINGS = {
  Movement: [
    { action: 'Move', keyboard: 'WASD or arrows', gamepad: 'Left stick', quick: true },
    { action: 'Look', keyboard: 'Mouse or IJKL', gamepad: 'Right stick', quick: true },
    { action: 'Jump / flip', keyboard: 'Space', gamepad: 'A', quick: true },
    { action: 'Hiccup • Roman / goat', keyboard: 'H', gamepad: 'D-pad down outside Build', quick:true },
    { action: 'Roman • Runway Leap', keyboard:'Move + Shift + Space', gamepad:'Move + RB + A' },
    { action: 'Goat • Ram Rush', keyboard:'Shift + release left mouse', gamepad:'RB + release RT' },
    { action: 'Sprint', keyboard: 'Shift', gamepad: 'RB' },
    { action: 'Climb', keyboard: 'Move into wall to climb', gamepad: 'Push stick into wall' },
    { action: 'On a wall', keyboard: 'Across or away. Release to hold', gamepad: 'Across or away. Centre to hold' },
    { action: 'Kick off wall', keyboard: 'Space while climbing', gamepad: 'A while climbing' },
    { action: 'Glide (unlock in Gear)', keyboard: 'Hold Space to sail, WASD to steer', gamepad: 'Hold A, steer with left stick' },
    { action: 'Respawn nearby if stuck', keyboard: 'U', gamepad: 'Press both sticks together' },
  ],
  Actions: [
    { action: 'Lick', keyboard: 'Hold right mouse', gamepad: 'Hold LB or LT', quick: true },
    { action: 'Headbutt', keyboard: 'Hold, then release left mouse', gamepad: 'Hold, then release RT', quick: true },
    { action: 'Reel tongue', keyboard: 'R', gamepad: 'Press right stick' },
    { action: 'Fling', keyboard: 'F', gamepad: 'Press left stick' },
    { action: 'Bleat / whistle / interact', keyboard: 'E', gamepad: 'X' },
    { action: 'Graze / eat a picnic roll', keyboard: 'G', gamepad: 'X' },
    { action: 'Flop', keyboard: 'Q', gamepad: 'B' },
  ],
  'Building & toys': [
    { action: 'Toggle Hay-Build', keyboard: 'B', gamepad: 'Y', quick: true },
    { action: 'Select build piece', keyboard: '1–4', gamepad: 'D-pad' },
    { action: 'Place build piece', keyboard: 'Left click in Hay-Build', gamepad: 'RT in Hay-Build' },
    { action: 'Cycle free-roam toy', keyboard: 'V / Shift+V', gamepad: 'D-pad right / left' },
    { action: 'Use equipped toy', keyboard: 'X', gamepad: 'D-pad up' },
    { action: 'Open toy box', keyboard: 'T', gamepad: 'Pause → Gear' },
  ],
  'Camera & menus': [
    { action: 'Show me where to go', keyboard: 'Tab', gamepad: 'Press right stick' },
    { action: 'Capture mouse', keyboard: 'C', gamepad: '—' },
    { action: 'Turn without mouse capture', keyboard: 'Hold cursor at window edge', gamepad: '—' },
    { action: 'Open party picker', keyboard: 'P', gamepad: 'Pause → Modes' },
    { action: 'Open field guide', keyboard: 'M', gamepad: 'View / Select' },
    { action: 'Open wardrobe', keyboard: 'O', gamepad: 'Pause → Gear' },
    { action: 'Open Winterlight Festival', keyboard: 'N', gamepad: 'Pause → Island' },
    { action: 'Open Wonder Pouch', keyboard: 'Z', gamepad: 'Pause → Island' },
    { action: 'Pause', keyboard: 'Esc', gamepad: 'Start' },
    { action: 'Performance overlay', keyboard: 'F3', gamepad: '—' },
  ],
} satisfies Record<string, Binding[]>;
type BindingGroup = keyof typeof BINDINGS;
const GAMEPLAY_BINDINGS: Binding[] = Object.values(BINDINGS).flat();

export class GameMenu {
  readonly root = document.createElement('div');
  private readonly style = document.createElement('style');
  private screen: Screen = 'title';
  private settingsReturn: Screen = 'title';
  private settingsTab: SettingsTab = 'controls';
  private pauseTab: PauseTab = 'Island';
  private travelTab: TravelTab = 'Transport';
  private travelPage = 0;
  private toyReturn: 'pause' | 'playing' = 'playing';
  private exitAction: 'title' | 'abandon-gig' | 'leave-party' | 'return-station' = 'title';
  private bindingGroup: BindingGroup = 'Movement';
  private dispatchIndex = 0;
  private partyReturn: Screen = 'title';
  private guideReturn: Screen = 'title';
  private guideDistrict: PoiId = 'hoofington';
  private savedExplorationRevision: number;
  private boardPoi: PoiId | null = null;
  private mode: ModeId = 'rising-tide';
  private botCount = 3;
  private difficulty: BotDifficulty = 'normal';
  private lastSavedTick = 0;
  private savedKeepsakesRevision = 0;
  private readonly winterlightUI?: WinterlightUI;
  private readonly onParcel = (cue: import('./WinterlightFestival').ParcelCue) => {
    this.save();
    if (cue.pal) this.winterlightUI?.welcome(cue.pal);
    else this.winterlightUI?.showCoins(cue.coins);
  };
  private readonly onJamboreeCue = (cue: import('./WinterlightJamboree').JamboreeCue) => {
    if (cue.type === 'critter' && cue.critter) this.winterlightUI?.welcomeCritter(cue.critter);
  };
  private winterlightReturn: Screen = 'playing';
  private observedWinterlightRevision = 0;
  private festivalRetryAt?: number;
  private nextWinterlightUpdate = 0;
  private readonly wonderUI?: WonderUI;
  private wonderReturn: Screen = 'playing';
  private readonly missionUI?: MissionUI;
  private missionReturn: Screen = 'playing';
  private padAsk = false;
  private observedWonderRevision = 0;
  private nextWonderUpdate = 0;
  private wonderCounts = { treats: 0, waiting: 0 };
  private selectedKeepsake: ItemId = 'soda-jumper';
  private costumeShelf = false;
  private wardrobeReturn: 'playing' | 'pause' = 'pause';
  private selectedRumour: TownId = 'pumpkin';
  private keepsakeAngle = exhibitView(this.selectedKeepsake)[0];
  private padDirection = 0;
  private padHorizontal = 0;
  private padAccept = false;
  private padBack = false;
  private padMenu = false;
  private padGuide = false;
  private readonly keyHandler: (e: KeyboardEvent) => void;
  private readonly escapeReleased = (event: KeyboardEvent): void => {
    if (event.code === 'Escape') this.unlockPauseAt = -Infinity;
  };
  private readonly pageHide: () => void;
  private readonly fullscreenChange: () => void;
  private readonly pointerLockChange: () => void;
  private readonly resultLayout = typeof ResizeObserver === 'undefined' ? null :
    new ResizeObserver(() => this.syncPartyResultsScroll());
  private wasPointerLocked = false;
  private unlockPauseAt = -Infinity;
  private pointerLockNeedsUserRequest = false;

  constructor(private readonly host: HTMLElement, private readonly game: Game,
    private readonly view: GameView, public settings: GameSettings,
    private readonly audio?: GameAudio) {
    this.style.textContent = CSS + guideStyles + menuStyles;
    this.savedExplorationRevision = game.exploration.revision;
    document.head.appendChild(this.style);
    this.root.className = 'gg-shell';
    this.root.setAttribute('aria-label', 'Gigga-Goat menus');
    host.appendChild(this.root);
    game.winterlight?.parcelListeners?.add(this.onParcel);
    game.jamboree?.listeners.add(this.onJamboreeCue);
    if (game.winterlight) this.winterlightUI = new WinterlightUI(host, {
      onSleigh: () => {
        if (!game.winterlightAvailable) return;
        game.teleport(game.sleigh.landing,.78);
        this.view.alignCameraForPlay();
        this.winterlightReturn = 'playing';
        this.winterlightUI?.close();
      },
      onPickPal: pal => {
        // A Snow Pal and a Cane Critter take turns at the goat's side.
        const picked = game.winterlight.event.equipPal(pal), swapped = !!pal && !!game.jamboree?.equip();
        if (picked || swapped) {
          this.save(); this.updateWinterlightUI();
        }
      },
      onPickCritter: critter => {
        if (game.jamboree?.equip(critter)) {
          this.save(); this.updateWinterlightUI();
        }
      },
      onJamboreeGuide: target => {
        const jamboree = game.jamboree;
        if (!jamboree || !(target === 'cane' ? jamboree.guideToCane() : jamboree.guideTo(target))) return;
        if (game.wonders) game.wonders.guide = undefined;
        game.buildMode = false;
        this.updateWinterlightUI();
        if (this.winterlightReturn === 'title') this.view.alignCameraForPlay();
        this.winterlightReturn = 'playing';
      },
      onOpenChange: open => {
        if (open) {
          this.winterlightReturn = this.screen;
          this.setScreen('winterlight');
          this.audio?.playMenuCue('ui-confirm');
        } else {
          this.latchPad();
          this.setScreen(this.winterlightReturn, '[data-action="winterlight"]');
          this.audio?.playMenuCue('ui-back');
        }
      },
      onTrack: quest => {
        if (game.wonders) game.wonders.guide = undefined;
        if (game.jamboree) game.jamboree.guide = undefined;
        game.winterlight.event.track(quest);
        game.buildMode = false;
        this.save(); this.updateWinterlightUI();
        if (this.winterlightReturn === 'title') this.view.alignCameraForPlay();
        this.winterlightReturn = 'playing';
        this.winterlightUI?.close();
      },
      onModeChange: mode => {
        this.settings.winterlight = mode;
        this.view.applySettings(this.settings);
        this.save(); this.updateWinterlightUI();
      },
      onSnowChange: snow => {
        this.settings.snowfall = snow;
        this.view.applySettings(this.settings);
        this.save(); this.updateWinterlightUI();
      },
    });
    if (game.wonders) this.wonderUI = new WonderUI(host, {
      onOpenChange: open => {
        if (open) {
          this.wonderReturn = this.screen;
          this.setScreen('wonders');
          this.audio?.playMenuCue('ui-confirm');
        } else {
          this.latchPad();
          this.setScreen(this.wonderReturn, '[data-action="wonders"]');
        }
      },
      onGuide: id => {
        game.wonders.guideTo(id);
        if (game.jamboree) game.jamboree.guide = undefined;
        this.wonderReturn = 'playing';
        this.updateWinterlightUI();
      },
      onViewGift: wonder => game.wonders.dismissOffer(wonder),
      onKeep: (wonder, reward) => {
        const kept = game.keepWonderGift(wonder, reward);
        if (kept) this.save();
        this.updateWonderUI();
        return kept;
      },
      onUnwrap: treat => {
        if (game.unwrapWonderTreat(treat)) this.save();
        this.updateWonderUI();
      },
      onWear: aura => {
        if (game.wonders.equip(aura)) this.save();
        this.updateWonderUI();
      },
      onPouchRequest: () => this.action('wonders'),
      onCue: cue => this.audio?.playMenuCue(cue === 'click' ? 'ui-click' : cue === 'confirm' ? 'ui-confirm' : 'ui-back'),
    });
    if (game.missions) this.missionUI = new MissionUI(host, game, {
      onOpenChange: open => {
        if (open) {
          this.missionReturn = this.screen === 'pause' ? 'pause' : 'playing';
          this.setScreen('missions');
          this.audio?.playMenuCue('ui-confirm');
        } else {
          this.latchPad();
          this.setScreen(this.missionReturn, '[data-action="missions"]');
        }
      },
      onChange: () => this.save(),
      onPost: () => { this.postReturn = 'playing'; this.setScreen('post'); },
      onCue: cue => this.audio?.playMenuCue(cue === 'click' ? 'ui-click' : cue === 'confirm' ? 'ui-confirm' : 'ui-back'),
    });
    this.root.addEventListener('click', event => {
      const target = event.target as HTMLElement;
      if (this.screen === 'title') {
        const quickStart = this.root.querySelector<HTMLDetailsElement>('.gg-quick-start[open]');
        if (quickStart && !quickStart.contains(target)) quickStart.open = false;
      }
      const pin = target.closest<HTMLButtonElement>('[data-guide-pin]');
      if (pin) {
        this.selectDistrict(pin.dataset.guidePin!, '[data-guide-pin="' + pin.dataset.guidePin + '"]');
        return;
      }
      const tab = target.closest<HTMLButtonElement>('[data-tab]');
      if (tab) {
        this.selectTab(tab.dataset.tab!);
        return;
      }
      const toggle = target.closest<HTMLButtonElement>('[data-setting-toggle]');
      if (toggle) {
        this.settings.invertY = !this.settings.invertY;
        this.view.applySettings(this.settings);
        this.audio?.playMenuCue('ui-click');
        this.save();
        this.render('[data-setting-toggle]');
        return;
      }
      const offer = target.closest<HTMLButtonElement>('[data-board-offer]');
      if (offer) {
        this.selectBoardOffer(offer);
        return;
      }
      if (target.closest('[data-fullscreen]')) {
        this.audio?.playMenuCue('ui-click');
        void this.toggleFullscreen();
        return;
      }
      const button = target.closest<HTMLButtonElement>('[data-action]');
      if (button) {
        const mouseClick = event.isTrusted && event.detail > 0 &&
          (!('pointerType' in event) || event.pointerType === 'mouse');
        this.action(button.dataset.action ?? '', mouseClick);
      }
    });
    // Pointer, native keyboard focus, and gamepad .focus() all use the same PNG states.
    this.root.addEventListener('focusin', event =>
      this.swapButtonSprite(this.spriteButton(event.target), 'hover'));
    this.root.addEventListener('focusout', event => {
      const button = this.spriteButton(event.target);
      this.swapButtonSprite(button, button?.matches(':hover') ? 'hover' : 'normal');
    });
    this.root.addEventListener('pointerover', event =>
      this.swapButtonSprite(this.spriteButton(event.target), 'hover'));
    this.root.addEventListener('pointerout', event => {
      const button = this.spriteButton(event.target);
      if (button && !button.contains(event.relatedTarget as Node | null))
        this.swapButtonSprite(button, document.activeElement === button ? 'hover' : 'normal');
    });
    this.root.addEventListener('pointerdown', event => {
      delete this.root.dataset.padFocus;
      this.swapButtonSprite(this.spriteButton(event.target), 'pressed');
    });
    for (const name of ['pointerup', 'pointercancel'] as const) {
      this.root.addEventListener(name, event => {
        const button = this.spriteButton(event.target);
        this.swapButtonSprite(button, button?.matches(':hover') || document.activeElement === button ?
          'hover' : 'normal');
      });
    }
    this.root.addEventListener('keydown', event => {
      if (event.code === 'Enter' || event.code === 'Space')
        this.swapButtonSprite(this.spriteButton(event.target), 'pressed');
    });
    this.root.addEventListener('keyup', event => {
      if (event.code === 'Enter' || event.code === 'Space')
        this.swapButtonSprite(this.spriteButton(event.target), 'hover');
    });
    this.root.addEventListener('change', event => {
      const element = event.target as HTMLInputElement | HTMLSelectElement;
      if (element.id === 'gg-guide-district') this.selectDistrict(element.value);
      else if (element.id === 'gg-shelf') {
        this.costumeShelf = element.value === 'costumes';
        const first = this.collectionItems(element.value as Shelf)[0];
        if (first) this.browseKeepsake(first.id, '#gg-shelf');
      } else if (element.id === 'gg-binding-group') {
        this.bindingGroup = element.value as BindingGroup;
        this.render('#gg-binding-group');
      } else if (element.id === 'gg-dispatch') {
        this.dispatchIndex = Number(element.value);
        this.render('#gg-dispatch');
      }
      else if (element.id === 'gg-mode' || element.id === 'gg-bots' || element.id === 'gg-difficulty') {
        if (element.id === 'gg-mode') this.selectPartyMode(element.value);
        else if (element.id === 'gg-bots') this.botCount = Number(element.value);
        else this.difficulty = element.value as BotDifficulty;
        this.audio?.playMenuCue('ui-click');
      } else if (element.type === 'range') this.audio?.playMenuCue('ui-click');
      else this.editSetting(element);
    });
    this.root.addEventListener('input', event => {
      const element = event.target as HTMLInputElement;
      if (element.type === 'range') this.editSetting(element);
    });
    this.keyHandler = event => this.onKey(event);
    window.addEventListener('keydown', this.keyHandler, true);
    window.addEventListener('keyup', this.escapeReleased, true);
    this.pageHide = () => { this.save(); };
    window.addEventListener('pagehide', this.pageHide);
    this.fullscreenChange = () => this.syncFullscreen();
    document.addEventListener('fullscreenchange', this.fullscreenChange);
    // Escape is consumed by Chrome when it first releases pointer lock, so its
    // keydown event may never reach onKey. Still pause when the player unlocks.
    this.pointerLockChange = () => {
      // Remember locks acquired during gameplay only. An asynchronous unlock
      // from the gig board or another overlay must never pause a newly resumed game.
      if (this.screen !== 'playing') {
        this.wasPointerLocked = false;
        return;
      }
      const locked = document.pointerLockElement === this.view.renderer.domElement;
      if (this.wasPointerLocked && !locked) {
        this.pointerLockNeedsUserRequest = true;
        this.unlockPauseAt = performance.now();
        this.pause();
      }
      if (locked) this.pointerLockNeedsUserRequest = false;
      this.wasPointerLocked = locked;
    };
    document.addEventListener('pointerlockchange', this.pointerLockChange);
    this.view.onFrame = () => this.frame();
    this.view.onInteract = () => this.interact();
    this.view.applySettings(settings);
    this.audio?.setVolumes(settings);
    this.setScreen('title');
  }

  private save(): void {
    this.savedExplorationRevision = this.game.exploration.revision;
    const festival = this.festivalRevision;
    const wonders = this.game.wonders?.revision ?? 0;
    const changed = festival !== this.observedWinterlightRevision || wonders !== this.observedWonderRevision;
    this.observedWinterlightRevision = festival;
    this.observedWonderRevision = wonders;
    const saved = saveGame(this.game, this.settings);
    // Keep the in-memory choice intact on a transient storage failure. Retry
    // the whole save together with its wallet, never the reward transaction.
    if (changed || this.festivalRetryAt !== undefined) {
      this.festivalRetryAt = saved ? undefined : performance.now() + 5000;
      this.winterlightUI?.setSaveWarning(!saved);
    }
  }

  private get festivalRevision(): number {
    return (this.game.winterlight?.revision ?? 0) + (this.game.jamboree?.revision ?? 0) + (this.game.sleigh?.revision ?? 0);
  }

  /** Latch the closing press so holding B / Start cannot activate the
   * newly revealed menu on its next animation frame. */
  private latchPad(): void {
    const pad = navigator.getGamepads?.().find(p => p?.connected);
    this.padAccept = !!pad?.buttons[0]?.pressed;
    this.padBack = !!pad?.buttons[1]?.pressed;
    this.padMenu = !!pad?.buttons[9]?.pressed;
    this.padGuide = !!pad?.buttons[8]?.pressed;
    this.padDirection = pad?.buttons[13]?.pressed || (pad?.axes[1] ?? 0) > .6 ? 1 :
      pad?.buttons[12]?.pressed || (pad?.axes[1] ?? 0) < -.6 ? -1 : 0;
    this.padHorizontal = pad?.buttons[15]?.pressed || (pad?.axes[0] ?? 0) > .65 ? 1 :
      pad?.buttons[14]?.pressed || (pad?.axes[0] ?? 0) < -.65 ? -1 : 0;
  }

  /** The Wonder Pouch opens during free roam while the Christmas festival is on. */
  private get wondersOpenable(): boolean {
    return !!this.wonderUI && !!this.game.winterlight?.active && !this.game.party.match && this.game.gigs.active?.status !== 'running';
  }

  /** Distances need the placed wonders, so they are only measured while the pouch can show them. */
  private updateWonderUI(withDistances = this.wonderUI?.isOpen ?? false): void {
    if (!this.wonderUI || !this.game.wonders) return;
    const snapshot = this.game.wonders.ledger.snapshot();
    this.wonderCounts = { treats: snapshot.treats.reduce((sum, treat) => sum + treat.count, 0),
      waiting: snapshot.wonders.filter(wonder => wonder.status === 'waiting').length };
    const canUse = this.game.winterlightAvailable && !this.game.goat.isRagdoll;
    this.wonderUI.update({ snapshot, distances: withDistances ? this.game.wonderDistances() : {}, canUse,
      resting: canUse ? undefined : 'Your gifts are safe. Use them in free roam.' });
  }

  private wonderPlaying = false;
  private updateWinterlightUI(): void {
    if (!this.winterlightUI || !this.game.winterlight) return;
    const festival = this.game.winterlight;
    const jamboree = this.game.jamboree;
    const guide = jamboree?.guide ?? this.game.wonders?.guide, feet = this.game.goat.torso.translation();
    const visible = this.screen === 'playing' && this.game.winterlightAvailable;
    const message: HappeningMessage | undefined = visible ? this.game.happeningMessage : undefined;
    const activity = message?.source;
    this.wonderPlaying = activity === 'wonder';
    this.winterlightUI.setHudVisible(visible && activity !== 'wonder' && activity !== 'winterlight' && activity !== 'costume' &&
      (!!guide || !festival.snapshot.complete || !!jamboree?.open));
    this.winterlightUI.update({ event: festival.snapshot, active: festival.active,
      mode: this.settings.winterlight ?? 'auto', snow: this.settings.snowfall ?? 'full',
      ...(jamboree && { jamboree: jamboree.view }),
      ...(this.game.sleigh && { sleigh:this.game.sleigh.toJSON(), canVisit:this.game.winterlightAvailable }),
      target: guide ? { label: guide.label, district: '', wonder: true,
        distance: Math.hypot(feet.x - guide.position.x, feet.z - guide.position.z) } : festival.destination(feet) });
  }

  private selectDistrict(id: string, focus = '#gg-guide-district'): void {
    if (!this.game.island.pois.some(p => p.id === id)) return;
    const previousScroll = this.root.querySelector('.gg-guide-body')?.scrollTop ?? 0;
    this.guideDistrict = id as PoiId;
    this.audio?.playMenuCue('ui-click');
    this.render(focus);
    const body = this.root.querySelector('.gg-guide-body');
    if (body) body.scrollTop = previousScroll;
  }
  private setScreen(next: Screen, focus?: string): void {
    if (this.screen === 'gig-results' && next !== 'gig-results') {
      this.game.acknowledgeGigResult();
      this.save();
    }
    if (this.screen === 'post' && next !== 'post') this.audio?.stopPostmaster();
    if (next === 'post') {
      const post = this.game.post;
      this.dispatchIndex = Math.max(0, post.routes.findIndex(route =>
        post.active ? route.id === post.active.id : !post.stamped.has(route.id)));
    }
    this.screen = next;
    if (next !== 'pause') this.unlockPauseAt = -Infinity;
    // Leaving gameplay intentionally can asynchronously release pointer lock.
    // Forget that lock before a later menu action resumes the game.
    if (next !== 'playing') {
      this.wasPointerLocked = false;
      if (document.pointerLockElement === this.view.renderer.domElement) {
        this.pointerLockNeedsUserRequest = true;
      }
    }
    this.view.paused = next !== 'playing';
    this.view.menuCoversScene = next === 'title';
    if (!document.hidden && (next === 'gig-results' || next === 'party-results')) {
      this.audio?.playResultAudio(next === 'gig-results' ? 'gig' : 'party');
    } else {
      this.audio?.setMenuOpen(this.view.paused);
    }
    this.view.input.setActive(next === 'playing');
    this.view.hud.setVisible(next === 'playing');
    this.updateWinterlightUI();
    if (next !== 'playing' && document.pointerLockElement === this.view.renderer.domElement) {
      document.exitPointerLock();
    }
    this.render(focus);
  }
  private resume(mouseClick = false): void {
    this.setScreen('playing');
    // Escape can release capture without delivering a keydown. A subsequent
    // deliberate mouse click on a menu action supplies a new capture gesture.
    if (mouseClick || !this.pointerLockNeedsUserRequest) {
      void this.view.input.requestPointerLock();
    }
  }
  private pause(): void {
    this.audio?.playMenuCue('ui-back');
    this.pauseTab = 'Island';
    this.setScreen('pause');
  }
  private travelReturn: 'title' | 'pause' = 'title';
  private postReturn: 'travel' | 'playing' = 'travel';
  private action(key: string, mouseClick = false): void {
    if (key === 'missions') { this.missionUI?.book(); return; }
    if (key === 'wonders') {
      if (this.wondersOpenable) { this.updateWonderUI(true); this.wonderUI!.openPouch(); }
      return;
    }
    if (key === 'winterlight' && !this.game.party.match && this.game.gigs.active?.status !== 'running' && this.winterlightUI) {
      this.updateWinterlightUI(); this.winterlightUI.open(); return;
    }
    if (this.screen === 'travel' && (key === 'rides-prev' || key === 'rides-next')) {
      const last = Math.ceil(travelRides(this.travelTab).length / PAGE_SIZE) - 1;
      this.travelPage = Math.max(0, Math.min(last, this.travelPage + (key === 'rides-next' ? 1 : -1)));
      this.audio?.playMenuCue('ui-click');
      this.render(`[data-action="${this.travelPage === last ? 'rides-prev' : 'rides-next'}"]`);
      return;
    }
    const trial = this.game.travel?.trials.active;
    if (this.screen === 'pause' && (key === 'abandon-gig' || key === 'leave-party' ||
      (key === 'return-station' && trial) ||
      (key === 'title' && (trial || this.game.party.match || this.game.gigs.active?.status === 'running')))) {
      this.exitAction = key;
      this.setScreen('exit-confirm', '[data-action="back"]');
      return;
    }
    if (this.screen === 'exit-confirm' && key === 'confirm-exit') key = this.exitAction;
    if (key === 'keepsakes' && (this.screen === 'pause' || this.screen === 'playing')) {
      this.wardrobeReturn = this.screen;
      this.costumeShelf = true;
      const { tracked, equipped } = this.game.keepsakes;
      this.selectedKeepsake = this.game.costumeTrial ?? (isCostume(tracked) ? tracked :
        isCostume(equipped.back) ? equipped.back : this.collectionItems('costumes')[0]!.id);
      this.keepsakeAngle = exhibitView(this.selectedKeepsake)[0];
      this.setScreen('keepsakes','[data-action="browse-' + this.selectedKeepsake + '"]'); return;
    }
    if(key==='town-book' && this.screen==='keepsakes'){this.setScreen('town-book','[data-action="rumour-'+this.selectedRumour+'"]');return;}
    if(this.screen==='town-book' && key.startsWith('rumour-')){
      const entry=TOWN_SECRETS.find(e=>'rumour-'+e[0]===key);
      if(entry){this.selectedRumour=entry[0];this.render('[data-action="'+key+'"]');}return;
    }
    if (this.screen === 'shop' && key === 'buy-stock') {
      const item = shopItem(this.selectedKeepsake);
      if (item && this.game.atPrankCounter && this.game.keepsakes.buy(item.id,this.game.rules.wallet)) {
        this.audio?.playMenuCue('ui-confirm');
        this.save();
        this.render('[data-action="browse-' + item.id + '"]');
      }
      return;
    }
    if (this.screen === 'keepsakes' || this.screen === 'shop') {
      if (key.startsWith('browse-')) {
        const item = KEEPSAKES.find(i => key === 'browse-' + i.id);
        if (item) this.browseKeepsake(item.id, '[data-action="' + key + '"]');
        return;
      }
      if (key === 'shelf-next' || key === 'shelf-prev') {
        const items = this.collectionItems();
        const page = Math.floor(items.findIndex(item => item.id === this.selectedKeepsake) / KEEPSAKE_PAGE_SIZE);
        const last = Math.ceil(items.length / KEEPSAKE_PAGE_SIZE) - 1;
        const next = Math.max(0, Math.min(last, page + (key === 'shelf-next' ? 1 : -1)));
        const focus = next === 0 ? 'shelf-next' : next === last ? 'shelf-prev' : key;
        this.browseKeepsake(items[next * KEEPSAKE_PAGE_SIZE]!.id, `[data-action="${focus}"]`);
        return;
      }
      if (key === 'turn-left' || key === 'turn-right') {
        this.keepsakeAngle += key === 'turn-right' ? .55 : -.55; this.paintKeepsake(); return;
      }
      if (key === 'use-keepsake') {
        const book = this.game.keepsakes, id = this.selectedKeepsake;
        if (isCostume(id) && this.game.costumeTrial === id) {
          this.game.endCostumeTrial();
          if (book.tracked === id) book.trackCostume(id);
        } else if (isCostume(id) && !book.earned.has(id)) {
          this.game.endCostumeTrial();
          book.trackCostume(id);
        } else {
          if (!book.toggle(id)) return;
          if (shelfFor(id) === 'back') this.game.endCostumeTrial();
        }
        this.save();
        if (isCostume(id)) this.resume(mouseClick);
        else this.render('[data-action="use-keepsake"]');
        return;
      }
    }
    if (key === 'hear-postmaster' && this.screen === 'post') {
      this.audio?.stopPostmaster(); this.audio?.playPostmaster(); return;
    }
    if (key !== 'back' && key !== 'pause') this.audio?.playMenuCue('ui-confirm');
    if (this.screen === 'dinner' && (key === 'order-lobster' || key === 'order-steak')) {
      this.view.world.serveDinner(key === 'order-lobster' ? 'lobster' : 'steak');
      this.resume(mouseClick);
      return;
    }
    if (key === 'guide' && !this.game.party.match) {
      this.guideReturn = this.screen;
      this.guideDistrict = this.game.exploration.destination?.district.id ??
        this.game.districtAt(this.game.goat.torso.translation())?.id ?? 'hoofington';
      this.setScreen('guide', '#gg-guide-district');
      return;
    }
    if (this.screen === 'guide' && ['track-clue', 'track-district', 'untrack'].includes(key)) {
      const guide = this.game.exploration;
      if (key === 'untrack') {
        guide.track(null);
        this.save();
        this.render('#gg-guide-district');
        return;
      }
      if (!this.game.exploring) return;
      if (key === 'track-district') guide.track({ kind: 'district', id: this.guideDistrict });
      else {
        const clue = guide.nextRelic(this.guideDistrict, this.game.goat.torso.translation());
        if (!clue) return;
        guide.track({ kind: 'relic', id: clue.id });
      }
      this.save();
      if (this.guideReturn === 'title') this.view.alignCameraForPlay();
      this.resume(mouseClick);
      return;
    }
    if (key === 'travel' && this.game.travelAvailable) {
      this.travelReturn=this.screen==='title'?'title':'pause';
      this.travelTab = 'Transport';
      this.travelPage = 0;
      this.setScreen('travel', '[data-tab="Transport"]');
      this.view.prepareTravel?.();
      return;
    }
    if (this.screen === 'travel' && key === 'post') {
      this.postReturn = 'travel';
      this.setScreen('post'); return;
    }
    if (this.screen === 'travel' && key === 'trials') { this.setScreen('trials'); return; }
    if (this.screen === 'trials' && key.startsWith('trial-')) {
      const id = trialIds.find(ride => key === 'trial-' + ride);
      if (id && this.game.startTravelTrial(id)) {
        this.view.alignCameraForPlay();
        this.resume(mouseClick);
      }
      return;
    }
    if (this.screen === 'post' && key.startsWith('dispatch-') && this.game.travelAvailable) {
      if (this.game.post.start(key.slice(9))) {
        this.save();
        this.view.alignCameraForPlay();
        this.resume(mouseClick);
      }
      return;
    }
    if (this.screen === 'post' && key === 'stop-post') {
      this.game.post.cancel(); this.save(); this.render(); return;
    }
    if (key === 'return-station' && this.game.travel?.active) {
      this.game.leaveRide(true);this.view.alignCameraForPlay();this.resume(mouseClick);return;
    }
    if (this.screen==='travel' && key.startsWith('ride-')) {
      const id=key.slice(5) as Ride;
      if(rideIds.includes(id) && this.game.boardRide(id)){
        this.view.alignCameraForPlay();this.resume(mouseClick);
      }
      return;
    }
    if (key === 'toybox' && !this.game.travel?.active && this.game.toys?.available) {
      this.toyReturn = this.screen === 'pause' ? 'pause' : 'playing';
      this.setScreen('toybox', '[data-action="toy-' + this.game.toys.index + '"]');
      return;
    }
    if (key.startsWith('toy-') && this.screen === 'toybox') {
      const i = Number(key.slice(4));
      if (TOYS[i] && this.game.toys.available && this.game.toys.owns(TOYS[i].id)) {
        this.game.toys.index = i;
        this.game.buildMode = false;
        this.resume(mouseClick);
      }
      return;
    }
    if (key === 'season' && (this.screen === 'title' || this.screen === 'pause')) {
      // An explicit summer choice also leaves the automatic holiday event;
      // otherwise December's override would make this button appear broken.
      this.settings.season = this.game.season === 'winter' ? 'summer' : 'winter';
      if (this.settings.season === 'summer') this.settings.winterlight = 'off';
      this.view.applySettings(this.settings);
      this.save();
      this.view.alignCameraForPlay();
      this.resume(mouseClick);
      return;
    }
    if (key === 'play') {
      this.view.alignCameraForPlay();
      this.resume(mouseClick);
    } else if (key === 'resume') this.resume(mouseClick);
    else if (key === 'switch-form' && this.screen==='pause') {
      this.resume(mouseClick);
      this.view.input.requestSwitch();
    }
    else if (key === 'unlock-glide' && this.screen === 'pause' && !this.game.party.match) {
      if (this.game.rules.unlocks.purchase('glide').ok) this.save();
      this.render('[data-tab="Gear"]');
    }
    else if (key === 'pause') this.pause();
    else if (key === 'title') {
      this.game.leaveSleigh?.();
      if(this.game.travel?.active)this.game.leaveRide(true);
      if(this.game.cart?.ridden)this.game.interactCart();
      this.game.party.returnToFreeRoam();
      this.game.gigs.abandon();
      this.save();
      this.setScreen('title');
    } else if (key === 'party') {
      this.partyReturn = this.screen;
      this.setScreen('party');
    } else if (key === 'settings') {
      this.settingsReturn = this.screen;
      this.settingsTab = 'controls';
      this.setScreen('settings');
    } else if (key === 'gameplay-controls') {
      this.bindingGroup = 'Movement';
      this.setScreen('bindings', '#gg-binding-group');
    } else if (key === 'back') this.back(mouseClick);
    else if (key === 'keep-gig' && this.screen === 'party-confirm') {
      if (this.partyReturn === 'playing') this.resume(mouseClick);
      else this.setScreen(this.partyReturn, '[data-action="party"]');
    } else if (key === 'start-party' || key === 'confirm-party') {
      const confirmed = key === 'confirm-party';
      if (this.screen !== (confirmed ? 'party-confirm' : 'party')) return;
      if (!confirmed && (this.game.gigs.active?.status === 'running' || trial)) {
        this.setScreen('party-confirm');
        return;
      }
      try {
        this.game.party.start(this.mode, this.botCount, this.difficulty);
        this.view.alignCameraForPlay();
        this.resume(mouseClick);
      } catch (error) { this.error(error); }
    } else if (key.startsWith('offer:')) {
      try {
        this.game.gigs.accept(key.slice(6));
        const id = this.game.gigs.active?.setup.offer.gigId;
        if (id === 'rooftop-express' || id === 'summit-sprint') this.view.alignCameraForPlay();
        this.save();
        this.resume(mouseClick);
      } catch (error) { this.error(error); }
    } else if (key === 'retry-gig' && this.screen === 'gig-results') {
      try {
        this.game.gigs.retryFailed();
        const id = this.game.gigs.active?.setup.offer.gigId;
        if (id === 'rooftop-express' || id === 'summit-sprint') this.view.alignCameraForPlay();
        // The new attempt replaces the failed one. Leaving results saves the
        // running attempt through the same acknowledgement path as Free Roam.
        this.resume(mouseClick);
      } catch (error) { this.error(error); }
    } else if (key === 'leave-party') {
      this.game.party.returnToFreeRoam();
      this.save();
      this.resume(mouseClick);
    } else if (key === 'abandon-gig') {
      this.game.gigs.abandon();
      this.save();
      this.resume(mouseClick);
    }
  }
  private error(error: unknown): void {
    const message = document.createElement('p');
    message.setAttribute('role', 'alert');
    message.textContent = error instanceof Error ? error.message : 'Action unavailable';
    this.root.querySelector('.gg-shell-panel')?.prepend(message);
  }
  private back(mouseClick = false): void {
    if (this.screen === 'title') {
      const quickStart = this.root.querySelector<HTMLDetailsElement>('.gg-quick-start[open]');
      if (quickStart) {
        quickStart.open = false;
        quickStart.querySelector('summary')?.focus();
      }
      return;
    }
    this.audio?.playMenuCue('ui-back');
    if (this.screen === 'exit-confirm') { this.setScreen('pause', `[data-action="${this.exitAction}"]`); return; }
    if (this.screen === 'bindings') { this.setScreen('settings', '[data-action="gameplay-controls"]'); return; }
    if (this.screen === 'toybox' && this.toyReturn === 'pause') { this.setScreen('pause', '[data-action="toybox"]'); return; }
    if (this.screen === 'town-book') { this.setScreen('keepsakes', '[data-action="town-book"]'); return; }
    if (this.screen === 'keepsakes') {
      if (this.wardrobeReturn === 'playing') this.resume(mouseClick);
      else this.setScreen('pause','[data-action="keepsakes"]');
      return;
    }
    if (this.screen === 'trials') { this.setScreen('travel','[data-action="trials"]'); return; }
    if (this.screen === 'post') {
      if (this.postReturn === 'playing') this.resume(mouseClick);
      else this.setScreen('travel','[data-action="post"]');
      return;
    }
    if (this.screen === 'travel') { this.setScreen(this.travelReturn,'[data-action="travel"]'); return; }
    if (this.screen === 'party-results') {
      this.action('leave-party', mouseClick);
      return;
    }
    if (this.screen === 'guide') {
      if (this.guideReturn === 'playing') this.resume(mouseClick);
      else this.setScreen(this.guideReturn, '[data-action="guide"]');
    } else if (this.screen === 'party-confirm') this.setScreen('party', '[data-action="start-party"]');
    else if (this.screen === 'party') this.setScreen(this.partyReturn, '[data-action="party"]');
    else if (this.screen === 'settings') this.setScreen(this.settingsReturn, '[data-action="settings"]');
    else if (this.screen === 'shop' || this.screen === 'board' || this.screen === 'toybox' || this.screen === 'dinner') this.resume(mouseClick);
    else if (this.screen === 'pause') this.resume(mouseClick);
    else if (this.screen === 'gig-results') this.resume(mouseClick);
    else this.setScreen('title');
  }
  private onKey(event: KeyboardEvent): void {
    if (this.winterlightUI?.isOpen || this.wonderUI?.isOpen || this.missionUI?.isOpen) return;
    if (event.code === 'KeyZ' && !event.repeat && !event.ctrlKey && !event.altKey && !event.metaKey &&
      (this.screen === 'playing' || this.screen === 'pause') && this.wondersOpenable) {
      event.preventDefault(); event.stopPropagation(); this.action('wonders'); return;
    }
    if (event.code === 'KeyN' && !event.repeat && !event.ctrlKey && !event.altKey && !event.metaKey &&
      (this.screen === 'playing' || this.screen === 'pause' || this.screen === 'title') &&
      !this.game.party.match && this.game.gigs.active?.status !== 'running') {
      event.preventDefault(); event.stopPropagation(); this.action('winterlight'); return;
    }
    delete this.root.dataset.padFocus;
    if (event.code === 'Tab' && !event.ctrlKey && !event.altKey && !event.metaKey && this.screen !== 'playing') {
      this.wrapMenuTab(event);
      return;
    }
    if (event.repeat) return;
    if (event.code === 'KeyO' && !event.ctrlKey && !event.metaKey && !event.altKey &&
        (this.screen === 'keepsakes' || (this.screen === 'playing' && this.game.ambientLifeEnabled && !this.game.cart.ridden))) {
      event.preventDefault(); event.stopPropagation();
      if (this.screen === 'keepsakes') this.resume(); else this.action('keepsakes');
      return;
    }
    if (event.code === 'KeyM' && !event.ctrlKey && !event.metaKey && !event.altKey &&
      (this.screen === 'guide' || (this.screen === 'playing' && !this.game.party.match))) {
      event.preventDefault(); event.stopPropagation();
      if (this.screen === 'guide') this.back(); else this.action('guide');
      return;
    }
    if (event.code === 'Escape') {
      event.preventDefault(); event.stopPropagation();
      // Chrome can deliver the same Escape after its native unlock has already
      // opened Pause. Keyup rearms immediately for a second deliberate press.
      // The short deadline also handles Chrome consuming both key events.
      if (this.screen === 'pause' && performance.now() - this.unlockPauseAt < 200) {
        this.unlockPauseAt = -Infinity;
        return;
      }
      if (this.screen === 'playing') this.pause();
      else this.back();
      return;
    }
    if (this.screen === 'playing') {
      if (event.code === 'KeyT' && !this.game.travel?.active && this.game.toys?.available && !event.ctrlKey && !event.metaKey && !event.altKey) {
        event.preventDefault(); this.action('toybox'); return;
      }
      if (event.code === 'KeyY' && this.missionUI && this.game.travelAvailable && !event.ctrlKey && !event.metaKey && !event.altKey) {
        event.preventDefault(); this.action('missions'); return;
      }
      if (event.code === 'Tab' && this.missionUI && !event.ctrlKey && !event.metaKey && !event.altKey) {
        event.preventDefault(); this.askWay(); return;
      }
      if (event.code === 'KeyP' && !this.game.party.match) {
        event.preventDefault(); this.action('party');
      }
      return;
    }
    if (event.code === 'PageUp' || event.code === 'PageDown') {
      const region = this.menuScrollRegion();
      if (region) {
        event.preventDefault();
        const direction = event.code === 'PageDown' ? 1 : -1;
        region.scrollBy(0, direction * Math.max(24, region.clientHeight - 24));
        return;
      }
    }
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.code === 'ArrowDown' || event.code === 'ArrowUp') {
      const focused = document.activeElement;
      if (this.screen === 'party-results' && focused === this.root.querySelector('.gg-results')) return;
      if (focused?.id === 'gg-gameplay-controls') return;
      if (focused instanceof HTMLInputElement && focused.type === 'range') return;
      if (focused instanceof HTMLSelectElement) return;
      event.preventDefault();
      this.navigate(event.code === 'ArrowDown' ? 1 : -1);
    } else if ((event.code === 'ArrowLeft' || event.code === 'ArrowRight') &&
      document.activeElement instanceof HTMLButtonElement) {
      const direction = event.code === 'ArrowRight' ? 1 : -1;
      if (this.adjustFocused(direction) || this.navigateGrid(direction, true)) event.preventDefault();
    } else if ((event.code === 'Home' || event.code === 'End') &&
      document.activeElement instanceof HTMLButtonElement && document.activeElement.dataset.tab) {
      event.preventDefault();
      const tabs = this.sectionNames();
      this.selectTab((event.code === 'End' ? tabs.at(-1) : tabs[0])!);
    }
  }
  private focusableItems(selector: string): HTMLElement[] {
    return [...this.root.querySelectorAll<HTMLElement>(selector)].filter(item =>
      item.tabIndex >= 0 && !item.matches(':disabled') && item.getClientRects().length > 0 &&
      getComputedStyle(item).visibility === 'visible');
  }
  private wrapMenuTab(event: KeyboardEvent): void {
    const stops = this.focusableItems('button,select,input,summary,[tabindex]');
    const current = stops.indexOf(document.activeElement as HTMLElement);
    const boundary = event.shiftKey ? 0 : stops.length - 1;
    if (current >= 0 && current !== boundary) return;
    const next = event.shiftKey ? stops.at(-1) : stops[0];
    if (!next) return;
    event.preventDefault();
    next.focus();
  }
  private navigate(direction: number): void {
    if (this.navigateGrid(direction, false)) return;
    const items = this.focusableItems('button,select,input,summary');
    if (!items.length) return;
    const current = items.indexOf(document.activeElement as HTMLElement);
    const next = current < 0 && direction < 0 ? items.length - 1 :
      (current + direction + items.length) % items.length;
    if (next !== current) this.audio?.playMenuCue('ui-click');
    items[next]!.focus();
  }
  /** Choose the closest card in the next row, including a full-width final choice. */
  private navigateGrid(direction: number, horizontal: boolean): boolean {
    const active = document.activeElement as HTMLElement | null;
    if (horizontal && direction > 0 && this.screen === 'pause' && active?.dataset.action === 'resume') {
      const entry = this.root.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]') ??
        this.root.querySelector<HTMLElement>('.gg-choice');
      if (entry) { entry.focus(); return true; }
    }
    const grid = active?.closest('[data-nav-grid]');
    if (!grid || !active) return false;
    const cards = [...grid.querySelectorAll<HTMLElement>('button:not(:disabled)')];
    const index = cards.indexOf(active);
    if (index < 0) return false;
    const box = active.getBoundingClientRect();
    const center = box.left + box.width / 2;
    const next = horizontal ? cards[index + direction] : cards.filter(card =>
      (card.getBoundingClientRect().top - box.top) * direction > 1).sort((a,b) => {
        const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
        return (ra.top - rb.top) * direction ||
          Math.abs(ra.left + ra.width / 2 - center) - Math.abs(rb.left + rb.width / 2 - center);
      })[0];
    if (next && (!horizontal || Math.abs(next.getBoundingClientRect().top - box.top) < 2)) {
      next.focus();
      this.audio?.playMenuCue('ui-click');
    } else if (horizontal && direction < 0 && this.screen === 'pause') {
      this.root.querySelector<HTMLElement>('[data-action="resume"]')?.focus();
    } else if (!horizontal) {
      const stops = this.focusableItems('button,select,input,summary');
      const edge = direction < 0 ? cards[0]! : cards.at(-1)!;
      stops[(stops.indexOf(edge) + direction + stops.length) % stops.length]?.focus();
    }
    return true;
  }
  private sectionNames(): readonly string[] {
    if (this.screen === 'pause') return pauseTabs(this.game);
    return this.screen === 'travel' ? TRAVEL_TABS : SETTINGS_TABS;
  }
  private selectTab(tab: string): void {
    if (!this.sectionNames().includes(tab)) return;
    if (this.screen === 'settings') {
      if (this.settingsTab === tab) return;
      this.settingsTab = tab as SettingsTab;
    } else if (this.screen === 'pause') {
      if (this.pauseTab === tab) return;
      this.pauseTab = tab as PauseTab;
    } else if (this.screen === 'travel') {
      if (this.travelTab === tab) return;
      this.travelTab = tab as TravelTab;
      this.travelPage = 0;
    } else return;
    this.audio?.playMenuCue('ui-click');
    this.render('[data-tab="' + tab + '"]');
  }

  /** D-pad / stick left and right edit tabs, native selects and ranges without a mouse. */
  private adjustFocused(direction: number): boolean {
    const active = document.activeElement;
    if (active instanceof HTMLButtonElement && active.dataset.tab) {
      const tabs = this.sectionNames();
      const current = tabs.indexOf(active.dataset.tab);
      this.selectTab(tabs[(current + direction + tabs.length) % tabs.length]!);
      return true;
    }
    if (active instanceof HTMLSelectElement) {
      active.selectedIndex = (active.selectedIndex + direction + active.options.length) %
        active.options.length;
      active.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    }
    if (active instanceof HTMLInputElement && active.type === 'range') {
      const step = Number(active.step) || 1;
      const min = Number(active.min), max = Number(active.max);
      active.value = String(Math.max(min, Math.min(max,
        Math.round((Number(active.value) + direction * step - min) / step) * step + min)));
      active.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    }
    return false;
  }

  /** Only buttons with three artwork states swap; toggles and icon buttons stay stateful. */
  private spriteButton(target: EventTarget | null): HTMLButtonElement | null {
    return (target as HTMLElement | null)?.closest<HTMLButtonElement>(
      'button[data-sprite-normal]') ?? null;
  }
  private swapButtonSprite(button: HTMLButtonElement | null,
    state: 'normal' | 'hover' | 'pressed'): void {
    if (!button) return;
    const name = button.dataset[state === 'normal' ? 'spriteNormal' :
      state === 'hover' ? 'spriteHover' : 'spritePressed'] as MenuSpriteName | undefined;
    if (!name) return;
    button.dataset.sprite = name;
    button.style.setProperty('--gg-sprite', "url('" + menuSpriteUrl(name) + "')");
  }
  private syncFullscreen(): void {
    const button = this.root.querySelector<HTMLButtonElement>('[data-fullscreen]');
    if (!button) return;
    const enabled = !!document.fullscreenElement;
    const name = enabled ? MENU_SPRITES.toggleOn : MENU_SPRITES.toggleOff;
    button.setAttribute('aria-checked', String(enabled));
    button.dataset.sprite = name;
    button.style.setProperty('--gg-sprite', "url('" + menuSpriteUrl(name) + "')");
  }
  private async toggleFullscreen(): Promise<void> {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch (error) { this.error(error); }
    this.syncFullscreen();
  }

  private editSetting(element: HTMLInputElement | HTMLSelectElement): void {
    if (!element.id.startsWith('gg-setting-')) return;
    const key = element.id.slice('gg-setting-'.length);
    if (key === 'mouseSensitivity') this.settings.mouseSensitivity = Number(element.value);
    else if (key === 'fov') this.settings.fov = Number(element.value);
    else if (key === 'volume') this.settings.volume = Number(element.value);
    else if (key === 'musicVolume') this.settings.musicVolume = Number(element.value);
    else if (key === 'effectsVolume') this.settings.effectsVolume = Number(element.value);
    else if (key === 'invertY') this.settings.invertY = element.value === 'yes';
    else if (key === 'graphics') this.settings.graphics = element.value as GameSettings['graphics'];
    const isVolume = key === 'volume' || key === 'musicVolume' || key === 'effectsVolume';
    if (element instanceof HTMLInputElement && element.type === 'range') {
      const min = Number(element.min), max = Number(element.max);
      element.style.setProperty('--gg-ratio', String((Number(element.value) - min) / (max - min)));
    }
    const output = element.parentElement?.querySelector<HTMLOutputElement>('output');
    if (output) output.textContent = isVolume ? Math.round(Number(element.value) * 100) + '%' :
      key === 'fov' ? this.settings.fov + '°' : this.settings.mouseSensitivity.toFixed(2) + '×';
    this.view.applySettings(this.settings);
    if (isVolume) this.audio?.setVolumes(this.settings);
    if (element.type !== 'range') this.audio?.playMenuCue('ui-click');
    this.save();
  }
  /** Start a chat with whoever is closest. People with news come before counters and bells. */
  private talk(urgent: boolean): boolean {
    const { missions, travelAvailable } = this.game;
    if (!missions || !this.missionUI || !travelAvailable) return false;
    const speaker = missions.talkable(this.game.feet);
    if (!speaker || (urgent && !missions.urgent(speaker, this.game.feet))) return false;
    // A chat stops the clock, so somebody in the middle of a jump comes down first.
    if (this.settled) this.missionUI.talk(speaker); else this.talkOnLanding = true;
    return true;
  }
  private talkOnLanding = false;
  private airborneSince?: number;
  /** Hooves on the ground, or off it for so long that this is a swim or a ride and not a jump. */
  private get settled(): boolean {
    const { goat, physics } = this.game;
    if (goat.locomotion.grounded) { this.airborneSince = undefined; return true; }
    this.airborneSince ??= physics.time;
    return physics.time - this.airborneSince > 2.5;
  }
  private askWay(): void {
    if (this.game.travelAvailable) this.game.directions?.ask(this.game.feet, this.view.input.yaw);
  }
  private missionFrame(): void {
    const { missions, directions } = this.game, ui = this.missionUI;
    if (!missions || !ui) return;
    const { facing } = ui;
    this.view.chat = facing && { id: facing.id, position: facing.position, height: facing.height, looks: facing.looks, clear: ui.clear };
    const playing = this.screen === 'playing' && this.game.travelAvailable;
    if (directions) directions.gamepad = this.view.input.device === 'gamepad';
    this.audio?.setHush?.(this.game.missions?.step?.objective.kind === 'airtime' && !this.game.goat.locomotion.grounded);
    ui.frame(playing);
    const { settled } = this;
    if (this.talkOnLanding && (settled || !playing)) {
      this.talkOnLanding = false;
      const speaker = playing && !ui.isOpen && missions.talkable(this.game.feet);
      if (speaker) ui.talk(speaker);
    }
    // Prizes handed over where the job ends wait until the goat is back on its feet.
    if (playing && settled && missions.payout && !this.game.goat.isRagdoll && !ui.isOpen && !this.wonderUI?.isOpen && !this.winterlightUI?.isOpen) {
      const { payout } = missions;
      missions.payout = undefined;
      ui.reward(payout);
    }
  }
  private interact(): boolean {
    if (this.screen !== 'playing') return false;
    if (this.game.sleigh?.flying || this.game.atWinterlightStation || this.game.wonderPrompt) return false;
    if(this.game.travel?.active){this.game.leaveRide();return true;}
    if (this.game.costumeTrial) return false;
    if(this.game.interactCart?.())return true;
    if (this.game.missions?.wantsBleat(this.game.feet)) return false;
    if (this.talk(true)) return true;
    const prize=this.game.prizes?.booth;
    if(prize && this.game.prizes.trial!==prize){this.game.prizes.start(prize);return true;}
    if (this.game.tryLandShark?.()) return true;
    if (this.game.atPrankCounter) {
      this.selectedKeepsake = SHOP_STOCK[0].id;
      this.keepsakeAngle = exhibitView(this.selectedKeepsake)[0];
      this.setScreen('shop', '[data-action="browse-' + this.selectedKeepsake + '"]');
      return true;
    }
    if (this.game.atPostalStop || this.game.atRecordCounter || this.game.atPlayground) return false;
    if (this.game.atMailbox) {
      this.postReturn = 'playing';
      this.audio?.playMenuCue('ui-confirm');
      this.setScreen('post');
      if (this.game.postmaster?.nearby(this.game.goat.torso.translation())) {
        this.game.postmaster.greetedAt = this.game.physics.time;
        this.audio?.playPostmaster();
      }
      return true;
    }
    if(this.game.travelAvailable){
      const station=this.game.travel.station(this.game.goat.torso.translation());
      if(station && this.game.boardRide(station,true))return true;
    }
    if (this.talk(false)) return true;
    const poi = this.game.gigs.nearBoard();
    if (!poi && this.game.atDinnerCounter) {
      this.audio?.playMenuCue('ui-confirm');
      this.setScreen('dinner');
      return true;
    }
    if (!poi) {
      if (!this.game.interactWithTown?.()) return false;
      this.save();
      return true;
    }
    this.boardPoi = poi;
    this.audio?.playMenuCue('ui-confirm');
    this.setScreen('board');
    return true;
  }
  private syncPartyResultsScroll(): void {
    if (this.screen !== 'party-results') return;
    const standings = this.root.querySelector<HTMLElement>('.gg-results');
    const hint = this.root.querySelector<HTMLElement>('[data-results-scroll-hint]');
    if (!standings || !hint) return;
    const scrollable = standings.scrollHeight > standings.clientHeight;
    hint.hidden = !scrollable;
    standings.tabIndex = scrollable ? 0 : -1;
    if (!scrollable && document.activeElement === standings) {
      this.root.querySelector<HTMLButtonElement>('[data-action="leave-party"]')?.focus();
    }
  }

  private menuScrollRegion(): HTMLElement | null {
    if (this.screen === 'playing') return null;
    if (this.screen === 'party-results') {
      const standings = this.root.querySelector<HTMLElement>('.gg-results');
      return standings?.tabIndex === 0 ? standings : null;
    }
    if (this.screen === 'guide') return this.root.querySelector('.gg-guide-body');
    if (this.screen === 'settings') return this.root.querySelector('.gg-settings-content');
    return this.root.querySelector('.gg-catalog-body');
  }

  /** Poll menu controls and surface results on every browser animation frame. */
  private frame(): void {
    if (this.festivalRetryAt !== undefined && performance.now() >= this.festivalRetryAt) this.save();
    const festivalRevision = this.festivalRevision;
    if (performance.now() >= this.nextWinterlightUpdate || festivalRevision !== this.observedWinterlightRevision) {
      this.nextWinterlightUpdate = performance.now() + 180;
      this.updateWinterlightUI();
    }
    if (festivalRevision !== this.observedWinterlightRevision) this.save();
    if (this.wonderUI) this.wonderFrame();
    this.missionFrame();
    if (this.winterlightUI?.isOpen || this.wonderUI?.isOpen || this.missionUI?.isOpen) return;
    const pad = navigator.getGamepads?.().find(p => p?.connected);
    if (pad) {
      const buttons = pad.buttons;
      const dir = buttons[13]?.pressed || (pad.axes[1] ?? 0) > .6 ? 1 :
        buttons[12]?.pressed || (pad.axes[1] ?? 0) < -.6 ? -1 : 0;
      const horizontal = buttons[15]?.pressed || (pad.axes[0] ?? 0) > .65 ? 1 :
        buttons[14]?.pressed || (pad.axes[0] ?? 0) < -.65 ? -1 : 0;
      const select = !!buttons[0]?.pressed;
      const back = !!buttons[1]?.pressed;
      const menu = !!buttons[9]?.pressed;
      const guide = !!buttons[8]?.pressed;
      const scroll = pad.axes[3] ?? 0;
      if ((menu || this.screen !== 'playing' && (dir || horizontal || select || back || guide)) && this.root.dataset.padFocus === undefined)
        this.root.dataset.padFocus = '';
      const ask = !!buttons[11]?.pressed;
      if (ask && !this.padAsk && this.screen === 'playing') this.askWay();
      this.padAsk = ask;
      if (Math.abs(scroll) > .2) this.menuScrollRegion()?.scrollBy(0, scroll * 14);
      if (guide && !this.padGuide && (this.screen === 'guide' || (this.screen === 'playing' && !this.game.party.match))) {
        if (this.screen === 'guide') this.back(); else this.action('guide');
      } else if (menu && !this.padMenu) {
        if (this.screen === 'playing') this.pause(); else this.back();
      }
      if (this.screen !== 'playing') {
        if (dir && dir !== this.padDirection) this.navigate(dir);
        if (horizontal && horizontal !== this.padHorizontal && !this.adjustFocused(horizontal))
          this.navigateGrid(horizontal, true);
        if (select && !this.padAccept) {
          const active = document.activeElement as HTMLElement;
          if (this.root.contains(active)) {
            if (active instanceof HTMLButtonElement && active.dataset.tab) active.click();
            else if (!this.adjustFocused(1)) active.click();
          } else this.root.querySelector<HTMLButtonElement>('button')?.click();
        }
        if (back && !this.padBack) this.back();
      }
      this.padDirection = dir; this.padHorizontal = horizontal; this.padAccept = select;
      this.padBack = back; this.padMenu = menu;
      this.padGuide = guide;
    } else {
      this.padDirection = 0; this.padHorizontal = 0;
      this.padAccept = false; this.padBack = false; this.padMenu = false; this.padGuide = false;
    }
    if (this.screen === 'playing' && this.game.party.match?.phase === 'results') {
      this.setScreen('party-results');
    }
    if (this.screen === 'playing' && this.game.pendingGigResult) {
      this.save();
      this.setScreen('gig-results');
    }
    const revision=(this.game.keepsakes?.revision ?? 0)+(this.game.town?.found.size ?? 0)+(this.game.missions?.revision ?? 0);
    if (revision !== this.savedKeepsakesRevision || (this.game.exploration?.revision ?? 0) !== this.savedExplorationRevision || this.game.physics.stepCount - this.lastSavedTick >= 600) {
      this.savedKeepsakesRevision=revision;
      this.lastSavedTick = this.game.physics.stepCount;
      this.save();
    }
  }
  /** Pouch chip, riddle card, saves, and presenting a freshly solved wonder's gifts. */
  private wonderFrame(): void {
    const wonders = this.game.wonders, ui = this.wonderUI!;
    const revision = wonders.revision;
    if (performance.now() >= this.nextWonderUpdate || revision !== this.observedWonderRevision) {
      this.nextWonderUpdate = performance.now() + 250;
      this.updateWonderUI();
    }
    if (revision !== this.observedWonderRevision) this.save();
    const visible = this.screen === 'playing' && this.game.winterlightAvailable && !this.game.party.match;
    ui.setHud({ visible, quiet: visible && !this.wonderCounts.waiting && this.wonderPlaying, treats: this.wonderCounts.treats, waiting: this.wonderCounts.waiting,
      riddle: visible ? this.game.wonderRiddle : undefined, gamepad: this.view.input.device === 'gamepad' });
    if (visible && !this.game.goat.isRagdoll && !ui.isOpen && !this.winterlightUI?.isOpen) {
      const offer = wonders.takeOffer(this.game.physics.time);
      if (offer) { this.updateWonderUI(); ui.offerGift(offer); }
    }
  }
  private titleBody(): string {
    const coins = this.game.rules.wallet.coins;
    const gear = this.game.gigs.director.ownedCosmetics.length;
    const progress = [coins > 0 && coins.toLocaleString('en-US') + ' CUD COINS',
      gear > 0 && gear + (gear === 1 ? ' GEAR REWARD' : ' GEAR REWARDS')].filter(Boolean);
    const relicCount = this.game.exploration.collected.size;
    const playingGig = this.game.gigs.active?.status === 'running';
    return `<h1 class="gg-title-art"><picture><source srcset="${guideArt('cover')}" type="image/webp">
      <img src="${titleArt}" alt="Gigga-Goat" width="1672" height="941" fetchpriority="high"></picture></h1>
      <div class="gg-title-deck">
        <div class="gg-title-lead"><h2>Billy Isle</h2></div>
        <div class="gg-title-options">
          ${menuButton('play', hudSpriteImage(HUD_SPRITES.goatBilly, 'gg-launch-photo') + '<span class="gg-launch-name"><b>' +
            (playingGig ? 'Resume gig' : this.game.winterlight?.active ? 'Christmas free roam' : this.game.season === 'winter' ? 'Winter free roam' : 'Free roam') + '</b><small>Roman’s magic hiccups</small></span>', true)}
          ${menuButton('party', hudSpriteImage(HUD_SPRITES.goatGigga, 'gg-launch-photo') +
            '<span class="gg-launch-name"><b>Party modes</b><small>Challenge the bot herd</small></span>')}
          ${menuButton('guide', `<i class="gg-launch-photo gg-launch-map" aria-hidden="true" style="background-image:url('${pauseObjects}')"></i>` +
            '<span class="gg-launch-name"><b>Field guide</b><small>' + relicCount + ' / ' +
            this.game.island.relics.length + ' relics found</small></span>')}
        </div>
        <div class="gg-title-tools">
        ${this.game.winterlight && !playingGig ? menuButton('winterlight', 'Winterlight Festival') : ''}
        ${menuButton('season',this.game.season === 'winter' ? 'SUMMER FREE ROAM' : 'WINTER FREE ROAM')}
        ${this.game.travelAvailable ? menuButton('travel','ISLAND TRAVEL') : ''}
        <details class="gg-quick-start"><summary>QUICK START</summary>
          <dl>${GAMEPLAY_BINDINGS.filter(binding => binding.quick).map(binding =>
            `<div><dt>${binding.action}</dt><dd>${binding.keyboard} · ${binding.gamepad}</dd></div>`).join('')}</dl>
        </details>
        ${progress.length ? `<p class="gg-title-progress">
          ${coins > 0 ? hudSpriteImage(HUD_SPRITES.cudCoin, '') : ''}${progress.join(' · ')}</p>` : ''}
        ${menuButton('settings','SETTINGS')}
      </div></div>`;
  }
  private selectPartyMode(value: string): void {
    if (!Object.hasOwn(PARTY_ROUNDS, value)) return;
    this.mode = value as ModeId;
    const { venue, objective } = PARTY_ROUNDS[this.mode];
    const venueLabel = this.root.querySelector('[data-party-venue]');
    const objectiveLabel = this.root.querySelector('[data-party-objective]');
    if (venueLabel) venueLabel.textContent = venue;
    if (objectiveLabel) objectiveLabel.textContent = objective;
  }

  private partyBody(): string {
    const selected = PARTY_ROUNDS[this.mode];
    const back = this.partyReturn === 'pause' ? 'Back to pause' : 'Back to title';
    return `<div class="gg-shell-eyebrow">Solo vs. bots</div>${panelHead('Start a party', back)}
      <div class="gg-grid gg-party-grid">
      <label class="gg-select-label">ROUND<select id="gg-mode" aria-describedby="gg-party-brief" ${menuSkin(MENU_SPRITES.stat)}>
        ${Object.entries(PARTY_ROUNDS).map(([id, round]) =>
          `<option value="${id}" ${id === this.mode ? 'selected' : ''}>${round.name}</option>`).join('')}
      </select></label>
      <div class="gg-party-brief" id="gg-party-brief" aria-live="polite" aria-atomic="true" ${menuSkin(MENU_SPRITES.stat)}>
        ${hudSpriteImage(HUD_SPRITES.goatGigga, 'gg-party-brief-art')}
        <span><strong data-party-venue>${selected.venue}</strong>
        <p data-party-objective>${selected.objective}</p></span>
      </div>
      <label class="gg-select-label">BOT GOATS<select id="gg-bots" ${menuSkin(MENU_SPRITES.stat)}>
        ${[3,4,5,6,7].map(n=>`<option value="${n}" ${n===this.botCount?'selected':''}>${n} bots</option>`).join('')}
      </select></label>
      <label class="gg-select-label">BOT SKILL<select id="gg-difficulty" ${menuSkin(MENU_SPRITES.stat)}>
        <option value="easy" ${this.difficulty==='easy'?'selected':''}>Easy · chill</option>
        <option value="normal" ${this.difficulty==='normal'?'selected':''}>Normal · lively</option>
        <option value="hard" ${this.difficulty==='hard'?'selected':''}>Hard · ruthless</option>
      </select></label></div>
      <div class="gg-options gg-party-actions">${menuButton('start-party','LAUNCH ROUND',true)}</div>`;
  }
  private partyConfirmBody(): string {
    const trial = this.game.travel?.trials.active;
    const kind = trial ? 'trial' : 'gig';
    const activity = trial ? TRAVEL_TRIALS[trial.id].title : this.game.gigs.active?.setup.info.title ?? 'your current gig';
    return `<h2 id="gg-party-confirm-title">Leave this ${kind}?</h2>
      <p id="gg-party-confirm-detail">Starting ${esc(PARTY_ROUNDS[this.mode].name)}
        will abandon ${esc(activity)} and clear this attempt’s progress.</p>
      <div class="gg-options gg-confirm-actions">${menuButton('keep-gig','Keep current ' + kind,true)}
        ${menuButton('confirm-party','Abandon &amp; launch')}</div>`;
  }
  private exitBody(): string {
    const gig = this.game.gigs.active;
    const round = !!this.game.party.match;
    const trial = this.game.travel?.trials.active;
    const activity = round ? this.game.party.title : trial ? TRAVEL_TRIALS[trial.id].title : gig?.setup.info.title ?? 'this gig';
    const confirm = { title: 'Quit to title', 'return-station': 'Return to station', 'leave-party': 'Leave round', 'abandon-gig': 'Abandon gig' }[this.exitAction];
    return `<h2 id="gg-panel-title">${confirm}?</h2><p>You’ll leave ${esc(activity)} and lose progress on this attempt.</p>
      <div class="gg-options gg-confirm-actions">${menuButton('back', 'Back to pause', true)}${menuButton('confirm-exit', confirm)}</div>`;
  }
  private bindingsBody(): string {
    const groups = Object.keys(BINDINGS) as BindingGroup[];
    return `${panelHead('Gameplay controls', 'Back to settings')}
      <label class="gg-select-label gg-filter">Action group<select id="gg-binding-group">${groups.map(group =>
        `<option${group === this.bindingGroup ? ' selected' : ''}>${esc(group)}</option>`).join('')}</select></label>
      <div class="gg-catalog-body"><table class="gg-control-table" id="gg-gameplay-controls"><caption class="gg-visually-hidden">${esc(this.bindingGroup)} controls</caption>
      <thead><tr><th scope="col">Action</th><th scope="col">Keyboard &amp; mouse</th><th scope="col">Gamepad</th></tr></thead>
      <tbody>${BINDINGS[this.bindingGroup].map(b => `<tr><th scope="row">${esc(b.action)}</th><td>${esc(b.keyboard)}</td><td>${esc(b.gamepad)}</td></tr>`).join('')}</tbody></table></div>`;
  }
  private settingsBody(): string {
    const s = this.settings;
    const slider = (key: string, label: string, min: number, max: number, step: number,
      value: number, output: string): string => {
      const ratio = (value - min) / (max - min);
      return `<label class="gg-setting">${label}<div class="gg-range">` +
        `<input class="gg-slider" id="gg-setting-${key}" type="range" min="${min}" max="${max}"` +
        ` step="${step}" value="${value}" ${menuSkin(MENU_SPRITES.slider, '--gg-ratio:' + ratio + ';')}>` +
        `<output for="gg-setting-${key}">${output}</output></div></label>`;
    };
    const tabs = SETTINGS_TABS.map(tab => {
      const selected = tab === this.settingsTab;
      // Painted hoof tabs, matching the island menus: gold when selected, purple otherwise.
      const normal = selected ? MENU_SPRITES.tabGold : MENU_SPRITES.tabPurple;
      const hover = normal, pressed = normal;
      return `<button type="button" role="tab" id="gg-tab-${tab}" data-tab="${tab}"` +
        ` aria-selected="${selected}" aria-controls="gg-settings-panel" tabindex="${selected ? 0 : -1}" class="gg-tab"` +
        ` ${menuSkin(normal)} data-sprite-normal="${normal}"` +
        ` data-sprite-hover="${hover}" data-sprite-pressed="${pressed}">` +
        `<span>${nice(tab)}</span></button>`;
    }).join('');
    const controls = `<button type="button" data-action="gameplay-controls" class="gg-control-jump"` +
      ` ${menuSkin(MENU_SPRITES.purpleNormal)}` +
      ` data-sprite-normal="${MENU_SPRITES.purpleNormal}" data-sprite-hover="${MENU_SPRITES.purpleHover}"` +
      ` data-sprite-pressed="${MENU_SPRITES.purplePressed}">Gameplay controls <span aria-hidden="true">›</span></button>` +
      slider('mouseSensitivity', 'MOUSE SENSITIVITY', .25, 3, .05,
        s.mouseSensitivity, s.mouseSensitivity.toFixed(2) + '×') +
      `<div class="gg-setting-row"><span id="gg-invert-label">INVERT CAMERA Y</span>` +
      `<button type="button" class="gg-switch" role="switch" aria-labelledby="gg-invert-label"` +
      ` aria-checked="${s.invertY}" data-setting-toggle="invertY"` +
      ` ${menuSkin(s.invertY ? MENU_SPRITES.toggleOn : MENU_SPRITES.toggleOff)}>` +
      `<span class="gg-visually-hidden">${s.invertY ? 'On' : 'Off'}</span></button></div>`;
    const video = slider('fov', 'FIELD OF VIEW', 55, 95, 1, s.fov, s.fov + '°') +
      `<label class="gg-setting gg-select-label">GRAPHICS QUALITY<select id="gg-setting-graphics"` +
      ` ${menuSkin(MENU_SPRITES.stat)}>` +
      (['low', 'medium', 'high'] as const).map(q =>
        `<option value="${q}" ${s.graphics === q ? 'selected' : ''}>${nice(q)}</option>`).join('') +
      `</select></label>` +
      `<div class="gg-setting-row"><span id="gg-fullscreen-label">FULLSCREEN</span>` +
      `<button type="button" class="gg-switch" role="switch" data-fullscreen` +
      ` aria-labelledby="gg-fullscreen-label" aria-checked="${!!document.fullscreenElement}"` +
      ` ${menuSkin(document.fullscreenElement ? MENU_SPRITES.toggleOn : MENU_SPRITES.toggleOff)}>` +
      `<span class="gg-visually-hidden">Toggle fullscreen</span></button></div>`;
    const volumeSlider = (key: 'volume' | 'musicVolume' | 'effectsVolume', label: string): string => {
      const pct = Math.round(s[key] * 100);
      return slider(key, label, 0, 1, .01, pct / 100, pct + '%');
    };
    const audio = volumeSlider('volume', 'MASTER VOLUME') +
      volumeSlider('musicVolume', 'MUSIC VOLUME') + volumeSlider('effectsVolume', 'EFFECTS VOLUME');
    const content = this.settingsTab === 'controls' ? controls :
      this.settingsTab === 'video' ? video : audio;
    const backTarget = this.settingsReturn === 'pause' ? 'pause' : 'title';
    return `<div class="gg-settings-head"><div>` +
      `<h2 id="gg-settings-title">SETTINGS</h2></div><button type="button" data-action="back" class="gg-settings-back"` +
      ` aria-label="Back to ${backTarget}" ${menuSkin(MENU_SPRITES.back)}>Back</button></div>` +
      `<nav class="gg-settings-tabs" role="tablist" aria-label="Settings sections">${tabs}</nav>` +
      `<div class="gg-settings-content" role="tabpanel" id="gg-settings-panel"` +
      ` aria-labelledby="gg-tab-${this.settingsTab}">${content}</div>` +
      `<p class="gg-settings-note">Changes apply immediately and save with your game.</p>`;
  }
  private selectBoardOffer(choice: HTMLButtonElement): void {
    const offerId = choice.dataset.boardOffer;
    const accept = this.root.querySelector<HTMLButtonElement>('[data-action^="offer:"]');
    const note = this.root.querySelector('[data-board-note]');
    if (!offerId || !accept || !note) return;
    for (const candidate of this.root.querySelectorAll('[data-board-offer]')) {
      candidate.setAttribute('aria-pressed', String(candidate === choice));
    }
    note.textContent = choice.dataset.boardInstruction ?? '';
    accept.setAttribute('data-action', 'offer:' + offerId);
    this.audio?.playMenuCue('ui-click');
  }

  private postBody(): string {
    const post = this.game.post;
    const route = post.routes[this.dispatchIndex];
    const head = panelHead('Island Post', this.postReturn === 'playing' ? 'Return to free roam' : 'Back to island travel');
    if (!route) return head + '<p>No dispatches are available.</p>';
    const index = DISPATCHES.findIndex(card => card.id === route.id);
    const stamped = post.stamped.has(route.id);
    const status = (id: string) => post.stamped.has(id) ? ' · Postmarked' : post.active?.id === id ? ' · In satchel' : '';
    return `${head}<div class="gg-catalog-body"><label class="gg-select-label gg-filter">Dispatch<select id="gg-dispatch">${post.routes.map((r, i) =>
      `<option value="${i}"${i === this.dispatchIndex ? ' selected' : ''}>${esc(r.title + status(r.id))}</option>`).join('')}</select></label>
      <article class="gg-post-card" style="--postcards:url('${postcardSheet}')"><i aria-hidden="true" style="background-position:${index % 4 * 100 / 3}% ${Math.floor(index / 4) * 100}%"></i>
        <div><h3>${esc(route.title)}</h3><p>${esc(stamped ? route.reply : route.letter)}</p>
        ${stamped ? '<strong>Postmarked ✓</strong>' : post.active?.id === route.id ? '<strong>In your satchel</strong>' :
          post.active ? `<small>Deliver “${esc(post.active.title)}” to pick up another dispatch.</small>` : menuButton('dispatch-' + route.id, 'Carry this dispatch', true)}</div></article>
      <p>${post.stamped.size} / ${post.routes.length} postcards · 40 Cud Coins per delivery</p></div>
      <div class="gg-utility gg-post-tools"><button type="button" data-action="hear-postmaster"><img alt="" src="${postmasterPortrait}">Hear Marnie</button>
      ${post.active ? '<button type="button" data-action="stop-post">Return dispatch</button>' : ''}</div>`;
  }

  private boardBody(): string {
    const poi = this.boardPoi;
    const district = this.game.island.pois.find(site => site.id === poi)?.name ?? nice(poi ?? '');
    const board = poi ? this.game.gigs.director.board(poi) : null;
    const offers = board?.offers.map(offer => this.game.gigs.catalog.build(offer)) ?? [];
    const first = offers[0];
    const titleCase = (value: string): string =>
      value.toLowerCase().replace(/(^|[ \-])[a-z]/g, part => part.toUpperCase());
    const choices = offers.map(({ offer, info, config }, index) =>
      `<button type="button" class="gg-board-choice" aria-pressed="${index === 0}"
        data-board-offer="${esc(offer.id)}" data-board-instruction="${esc(info.instruction)}"
        ${menuSkin(MENU_SPRITES.stat)}>
        ${gigBoardIcon(config.kind)}
        <span><strong>${esc(titleCase(info.title))}</strong><span class="gg-board-meta">
          <span class="gg-board-difficulty">${esc(titleCase(offer.difficulty))}</span>
          <span>${esc(gigBoardGoal(config))}</span>
          <span class="gg-board-coins">${info.baseCoins} base coins</span>
        </span></span>
      </button>`).join('');
    return `<div class="gg-shell-eyebrow">GIG BOARD · ${esc(district.toUpperCase())}</div><h2 id="gg-panel-title">Goat gigs</h2>
      ${first ? `<div class="gg-board-offers" role="group" aria-label="Available contracts">${choices}</div>
      <p class="gg-board-note" data-board-note aria-live="polite">${esc(first.info.instruction)}</p>` : '<p>Board is refreshing.</p>'}
      <div class="gg-options gg-board-actions">
        ${first ? menuButton('offer:' + esc(first.offer.id), '▶ ACCEPT CONTRACT', true) : ''}
        ${menuButton('back','← NOT NOW')}
      </div>
      ${board ? `<p class="gg-board-refresh">Offers rotate after ${Math.ceil(board.refreshInTicks / 60)}s of play</p>` : ''}`;
  }
  private gigResultsBody(): string {
    const run = this.game.pendingGigResult;
    if (!run) return '';
    const best = this.game.gigs.director.personalBests.find(b =>
      b.gigId === run.setup.offer.gigId && b.difficulty === run.setup.offer.difficulty);
    const success = run.status === 'completed';
    const status = success ? 'GIG CLEARED' + (run.rating ? ' · ' + nice(run.rating) : '') : 'GIG ENDED';
    const canRetry = this.game.gigs.retryableOffer !== null;
    const cosmetic = run.setup.info.cosmetic;
    const goldReward = success && run.rating === 'gold' &&
      this.game.gigs.director.ownedCosmetics.includes(cosmetic.id);
    const objective = run.objective;
    const progress = hudObjectiveParts(objective);
    if (objective.kind === 'deliver') progress.unit = 'BALES DELIVERED';
    if (objective.kind === 'displace') progress.unit = 'KG MOVED';
    if (objective.kind === 'splash') {
      progress.measure = objective.splashed ? objective.drop.toFixed(1) + 'm' : 'MISSED';
      progress.unit = 'WATER LANDING';
    }
    return `<div class="gg-shell-eyebrow">${status}</div>
      <h2 id="gg-panel-title">${esc(run.setup.info.title)}</h2>
      ${goldReward ? `<p><strong>GOLD REWARD</strong> · ${esc(cosmetic.name)}</p>` : ''}
      ${success ? '' : `<p>${esc(run.failReason ?? 'Try a different route and go again.')}</p>`}
      <div class="gg-stats">
        <div class="gg-stat gg-gig-progress" ${menuSkin(MENU_SPRITES.stat)}>
          <strong>${esc(progress.measure)}</strong><span>${esc(progress.unit)}</span></div>
        <div class="gg-stat" ${menuSkin(MENU_SPRITES.stat)}><strong>+${run.payout ?? 0}</strong>CUD COINS</div>
        <div class="gg-stat" ${menuSkin(MENU_SPRITES.stat)}><strong>${(run.elapsedTicks/60).toFixed(1)}s</strong>TIME</div>
      </div>
      <p>${best ? 'PERSONAL BEST: '+nice(best.rating)+' · '+(best.ticks/60).toFixed(1)+'s' : 'PERSONAL BEST: not yet'}</p>
      <div class="gg-options">${canRetry ? menuButton('retry-gig','↻ RETRY CONTRACT',true) :
        menuButton('play','▶ BACK TO FREE ROAM',true)}
      ${canRetry ? `<div class="gg-gig-result-return">${menuButton('play','▶ FREE ROAM')}${menuButton('title','⌂ TITLE')}</div>` :
        menuButton('title','⌂ TITLE')}</div>`;
  }
  private partyResultsBody(): string {
    const match = this.game.party.match;
    if (!match) return '';
    const { mode, players, placements, teamPlacements, tick, playTicks, peak } = match.toJSON();
    const teams = mode === 'hay-heist';
    const rising = mode === 'rising-tide';
    const playerTeam = players.find(player => player.id === 'player')?.teamId;
    const timed = (ticks: number): string => (ticks / TICKS_PER_SECOND).toFixed(1) + ' s';
    // Eliminations are stamped in absolute ticks. Play time excludes the countdown.
    const activeStart = tick - playTicks;
    const survivors = rising ? players.filter(player => player.eliminatedAt === null).length : 0;
    const rows: Array<{ rank: number; name: string; you: boolean; measure: string; detail?: string }> =
      teams ? teamPlacements.map(team => ({
        rank: team.rank, name: nice(team.teamId) + ' TEAM', you: team.teamId === playerTeam,
        measure: team.score + (team.score === 1 ? ' bale delivered' : ' bales delivered'),
      })) : placements.map(place => {
        const player = players.find(entry => entry.id === place.playerId);
        const row = { rank: place.rank, name: player?.name ?? place.playerId, you: place.playerId === 'player' };
        if (rising) {
          const survived = (player?.eliminatedAt ?? tick) - activeStart;
          let detail: string | undefined;
          if (player?.eliminatedAt === null) {
            detail = survivors === 1 ? 'Last goat standing' : player.headY.toFixed(2) + ' m final head height';
          } else if (survivors > 0 && player?.eliminatedAt === tick) {
            detail = 'Eliminated on the final rise';
          }
          return { ...row, measure: timed(survived) + ' survived', detail };
        }
        return { ...row, measure: place.score + ' peak points',
          detail: peak?.ownerId === place.playerId ? 'Held summit at finish' : undefined };
      });
    const rankCounts = new Map<number, number>();
    for (const row of rows) rankCounts.set(row.rank, (rankCounts.get(row.rank) ?? 0) + 1);
    const yours = rows.find(row => row.you);
    const tied = (rank: number): boolean => (rankCounts.get(rank) ?? 0) > 1;
    let outcome = 'ROUND COMPLETE';
    if (yours) {
      if (yours.rank === 1) {
        outcome = tied(1) ? (teams ? 'YOUR TEAM TIED FOR FIRST' : 'YOU TIED FOR FIRST') :
          (teams ? 'YOUR TEAM WON' : 'YOU WON');
      } else {
        outcome = (teams ? 'YOUR TEAM' : 'YOU') +
          (tied(yours.rank) ? ' TIED AT #' : ' PLACED #') + yours.rank;
      }
    }
    const summary = rising ? 'Final tide ' + match.tideLevel + ' m' :
      !teams ? 'Round time ' + timed(playTicks) : '';
    return `<header class="gg-party-results-head">
      <div class="gg-shell-eyebrow">ROUND COMPLETE</div><h2 id="gg-party-result-title">${esc(this.game.party.title)}</h2>
      <div class="gg-party-outcome"><strong>${outcome}</strong>
      <span>${esc([yours?.measure, summary].filter(Boolean).join(' · '))}</span></div></header>
      <ol class="gg-results" aria-label="Placements" tabindex="-1">${rows.map(row => `
        <li${row.you ? ' data-result-you' : ''}>
          <div class="gg-result-label"><strong class="gg-result-rank">#${row.rank}</strong>
          ${tied(row.rank) ? '<span class="gg-result-tie">TIE</span>' : ''}
          <span>${row.you && !teams ? '<strong class="gg-result-you">YOU</strong>' : esc(row.name)}</span>
          ${row.you && teams ? '<strong class="gg-result-you">YOU</strong>' : ''}</div>
          <div class="gg-result-measure"><strong>${esc(row.measure)}</strong>
          ${row.detail ? `<small>${esc(row.detail)}</small>` : ''}</div>
        </li>`).join('')}</ol>
      <div class="gg-options">${menuButton('leave-party','▶ FREE ROAM',true)}
      ${menuButton('title','⌂ TITLE')}</div>`;
  }
  private paintKeepsake(): void {
    const canvas=this.root.querySelector<HTMLCanvasElement>('canvas[data-keepsake]');
    if(canvas)this.view.keepsakeVisuals.paint(canvas,this.selectedKeepsake,this.keepsakeAngle,exhibitView(this.selectedKeepsake)[1]);
  }
  private collectionItems(shelf: Shelf = this.costumeShelf ? 'costumes' : shelfFor(this.selectedKeepsake)): readonly (typeof KEEPSAKES[number])[] {
    if (this.screen === 'shop') return SHOP_STOCK;
    const book = this.game.keepsakes;
    const owned = (item: typeof KEEPSAKES[number]) => 'slot' in item ? book.earned.has(item.id) : book.found.has(item.id);
    return [...shelfItems(shelf)].sort((a, b) => Number(owned(b)) - Number(owned(a)));
  }
  private browseKeepsake(id: ItemId, focus: string): void {
    this.selectedKeepsake = id;
    this.keepsakeAngle = exhibitView(id)[0];
    this.audio?.playMenuCue('ui-click');
    this.render(focus);
  }
  private townBookBody():string {
    const town=this.game.town, entry=TOWN_SECRETS.find(e=>e[0]===this.selectedRumour)!;
    const s=town.sites.find(s=>s.entry===entry), goat=this.game.goat.torso.translation();
    let direction='';
    if(s){const dx=s.at.x-goat.x,dz=s.at.z-goat.z;
      const bearing=['N','NE','E','SE','S','SW','W','NW'][(Math.round(Math.atan2(dx,-dz)*4/Math.PI)+8)%8];
      direction=Math.round(Math.hypot(dx,dz))+' m '+bearing;}
    const list=(district:string,entries:readonly (typeof TOWN_SECRETS[number])[])=>'<section><h3>'+district+'</h3>'+entries.map(e=>
      '<button data-action="rumour-'+e[0]+'" aria-pressed="'+(e===entry)+'"><span>'+esc(e[1])+'</span><small>'+(town.found.has(e[0])?'Solved':'')+'</small></button>').join('')+'</section>';
    return panelHead('Town rumours · ' + town.found.size + '/' + TOWN_SECRETS.length, 'Back to wardrobe') +
      '<div class="gg-keepsake-layout gg-catalog-body"><article class="gg-keepsake-exhibit"><small>'+esc(direction)+'</small><h3>'+esc(entry[1])+'</h3><p>'+esc(entry[2])+'</p><p>'+
      esc(town.found.has(entry[0])?entry[4]:'')+'</p></article><nav class="gg-keepsake-list" aria-label="Town rumours">'+
      list('Hoofington',TOWN_SECRETS.slice(0,10))+list('Downtown Bleatsville',TOWN_SECRETS.slice(10))+'</nav></div>';
  }
  private keepsakesBody(): string {
    const book=this.game.keepsakes, item=KEEPSAKES.find(i=>i.id===this.selectedKeepsake)!;
    const shopping = this.screen === 'shop';
    const stock = shopping ? shopItem(item.id) : undefined;
    const balance = this.game.rules.wallet.coins;
    const wearable='slot' in item;
    const owned=wearable?book.earned.has(item.id):book.found.has(item.id);
    const costume=isCostume(item.id);
    const action=costume ? (this.game.costumeTrial===item.id?'End challenge':owned?
      (book.equipped.back===item.id?'Take off':'Wear it!'):book.tracked===item.id?'Stop tracking':'Show me where to go') :
      wearable?(owned?(book.equipped[item.slot]===item.id?'Take off':'Wear on '+item.slot):''):
      owned?'':book.tracked===item.id?'Stop tracking':'Follow this clue';
    const items = this.collectionItems();
    const page = Math.floor(items.findIndex(i => i.id === item.id) / KEEPSAKE_PAGE_SIZE);
    const shelf = this.costumeShelf && !shopping ? 'costumes' : shelfFor(item.id);
    const filter = shopping ? '' : `<label class="gg-select-label gg-filter">Collection<select id="gg-shelf">${(Object.keys(SHELVES) as Shelf[]).map(key =>
      `<option value="${key}"${key === shelf ? ' selected' : ''}>${SHELVES[key]} (${shelfItems(key).length})</option>`).join('')}</select></label>`;
    const list = items.slice(page * KEEPSAKE_PAGE_SIZE, (page + 1) * KEEPSAKE_PAGE_SIZE).map(i=>{
        const collected='slot' in i?book.earned.has(i.id):book.found.has(i.id);
        const status=this.game.costumeTrial===i.id?'Playing':'slot' in i && book.equipped[i.slot]===i.id?'Worn':collected?'Owned':book.tracked===i.id?'Tracking':isCostume(i.id)?'Locked':'';
        return '<button type="button" data-action="browse-'+i.id+'" aria-pressed="'+(i.id===item.id)+'"><span>'+esc(i.name)+'</span><small>'+(shopping && !collected ? shopItem(i.id)!.price+' CC' : status)+'</small></button>';
      }).join('');
    const tally = shopping ? balance.toLocaleString() + ' Cud Coins' :
      items.filter(i => 'slot' in i ? book.earned.has(i.id) : book.found.has(i.id)).length + ' / ' + items.length + ' owned';
    const note=wearable && this.game.form==='roman'
      ? item.note.replace('split hoofprints','sneaker prints').replace('your hooves','your feet')
        .replace(/\bBleat\b/g,'Whistle').replace(/\bbleat\b/g,'whistle')
      : item.note;
    return panelHead(shopping ? 'Snot Shop' : 'Wardrobe', shopping || this.wardrobeReturn==='playing' ? 'Return to free roam' : 'Back to pause') +
      '<div class="gg-keepsake-layout gg-catalog-body"><div class="gg-keepsake-browser">'+filter+'<p class="gg-shelf-tally">'+tally+'</p>'+
      '<nav aria-label="Items" class="gg-keepsake-list">'+list+'</nav>'+pager('shelf',page,Math.ceil(items.length/KEEPSAKE_PAGE_SIZE))+'</div>'+
      '<article class="gg-keepsake-exhibit"><div class="gg-keepsake-stage"><canvas data-keepsake width="480" height="290" role="img" aria-label="'+esc(item.name)+'"></canvas><div><button data-action="turn-left" aria-label="Turn item left">↶</button><button data-action="turn-right" aria-label="Turn item right">↷</button></div></div>'+
      '<small>'+(costume?(owned?'YOUR COSTUME':'PLAY TO WIN'):wearable?'WEARABLE · '+item.slot.toUpperCase():'ISLAND ARTIFACT')+'</small><h3>'+esc(item.name)+'</h3><p>'+esc(owned || shopping ? note : item.clue)+'</p>'+
      (stock && !owned ? (balance >= stock.price ? menuButton('buy-stock','Buy &amp; wear · '+stock.price+' Cud Coins',true) : '<p>Need '+(stock.price-balance)+' more Cud Coins</p>') : action?menuButton('use-keepsake',action,true):'') + (shopping || shelf==='costumes' ? '' : menuButton('town-book', 'Town rumours · ' + (this.game.town?.found.size ?? 0) + '/' + TOWN_SECRETS.length)) + '</article></div>';
  }
  private screenBody(): string {
    switch (this.screen) {
      case 'winterlight': case 'wonders': case 'missions': return '';
      case 'title': return this.titleBody();
      case 'pause': return pauseBody(this.game, this.settings, this.pauseTab, this.root.dataset.padFocus !== undefined);
      case 'guide': return fieldGuideBody(this.game, this.guideDistrict);
      case 'travel': return travelBody(this.game, this.travelTab, this.travelPage, this.travelReturn);
      case 'post': return this.postBody();
      case 'shop': case 'keepsakes': return this.keepsakesBody();
      case 'town-book': return this.townBookBody();
      case 'settings': return this.settingsBody();
      case 'bindings': return this.bindingsBody();
      case 'toybox': return toyBody(this.game.toys.index, this.toyReturn === 'pause' ? 'pause' : 'free roam', this.view.input.device === 'gamepad',
        id => this.game.toys.owns(id));
      case 'party': return this.partyBody();
      case 'party-confirm': return this.partyConfirmBody();
      case 'exit-confirm': return this.exitBody();
      case 'board': return this.boardBody();
      case 'gig-results': return this.gigResultsBody();
      case 'party-results': return this.partyResultsBody();
      case 'trials': return `${panelHead('Travel trials', 'Back to island travel')}<div class="gg-catalog-body">
        <p class="gg-catalog-intro">Earn 60 Cud Coins for your first finish in each craft.</p><div class="gg-trial-cards">${trialIds.map(id => {
          const trial = TRAVEL_TRIALS[id], best = this.game.travel.trials.best[id];
          const controls = this.game.travel.controls(this.view.input.device === 'gamepad', this.game.physics.time, id);
          return `<button type="button" class="gg-departure" data-action="trial-${id}"><strong>${esc(trial.title)}</strong>
            <span>${esc(trial.briefing)}</span><small>${esc(controls)}${best ? ' · Best ' + trialTime(best) : ''}</small></button>`;
        }).join('')}</div></div>`;
      case 'dinner': return `<div class="gg-shell-eyebrow">South Shore · Lobster house</div><h2 id="gg-dinner-title">The Copper Claw</h2>
        <p>Choose your supper and watch the chef prepare it here at the counter.</p>
        <div class="gg-options">${menuButton('order-lobster', HOUSE_MENU.lobster, true)}${menuButton('order-steak', esc(HOUSE_MENU.steak))}${menuButton('back','Leave the menu')}</div>`;
      case 'playing': return '';
    }
  }
  private render(focus = 'button'): void {
    this.resultLayout?.disconnect();
    this.root.setAttribute('data-screen', this.screen);
    if (this.screen === 'playing' || this.screen === 'winterlight' || this.screen === 'wonders' || this.screen === 'missions') { this.root.hidden = true; this.root.style.display='none'; return; }
    this.root.hidden = false; this.root.style.display = 'grid';
    const body = this.screenBody();
    const partyResults = this.screen === 'party-results';
    const special = { title: 'gg-title-panel', guide: 'gg-guide-panel', keepsakes: 'gg-keepsake-panel',
      shop: 'gg-keepsake-panel', 'town-book': 'gg-keepsake-panel', pause: 'gg-pause-panel', toybox: 'gg-toy-panel', 'party-results': 'gg-party-results-panel' };
    const shell = this.screen === 'title' || this.screen === 'guide' ? '' : ' gg-island-panel';
    const panel = 'gg-shell-panel ' + (special[this.screen as keyof typeof special] ?? '') + shell;
    const heading = { guide: 'gg-guide-title', settings: 'gg-settings-title', dinner: 'gg-dinner-title',
      'party-confirm': 'gg-party-confirm-title', 'party-results': 'gg-party-result-title' };
    const label = this.screen === 'title' ? 'aria-label="Gigga-Goat main menu"' :
      'aria-labelledby="' + (heading[this.screen as keyof typeof heading] ?? 'gg-panel-title') + '"';
    const description = this.screen === 'party-confirm' ? ' aria-describedby="gg-party-confirm-detail"' : '';
    const footer = partyResults ? '<footer><span data-results-scroll-hint hidden>PgUp/PgDn or right stick scroll · </span>Esc or B back</footer>' : '';
    this.root.innerHTML = `<section class="${panel}" role="dialog" aria-modal="true" ${label}${description} ${menuSkin(MENU_SPRITES.panel)}>${body}${footer}</section>`;
    if (this.screen === 'guide') {
      const map = this.root.querySelector<HTMLCanvasElement>('[data-guide-map]');
      if (map) drawGuideMap(map, this.game);
    }
    this.syncFullscreen();
    if (partyResults) {
      this.syncPartyResultsScroll();
      const standings = this.root.querySelector('.gg-results');
      if (standings) this.resultLayout?.observe(standings);
    }
    (this.root.querySelector<HTMLElement>(focus) ?? this.root.querySelector<HTMLElement>('button'))?.focus();
    if(this.screen==='keepsakes' || this.screen==='shop')this.paintKeepsake();
  }
  dispose(): void {
    this.save();
    this.winterlightUI?.dispose();
    this.game.winterlight?.parcelListeners?.delete(this.onParcel);
    this.game.jamboree?.listeners.delete(this.onJamboreeCue);
    this.wonderUI?.dispose();
    this.resultLayout?.disconnect();
    window.removeEventListener('keydown', this.keyHandler, true);
    window.removeEventListener('keyup', this.escapeReleased, true);
    window.removeEventListener('pagehide', this.pageHide);
    document.removeEventListener('fullscreenchange', this.fullscreenChange);
    document.removeEventListener('pointerlockchange', this.pointerLockChange);
    this.root.remove(); this.style.remove();
    this.view.onFrame = null; this.view.onInteract = null;
  }
}
