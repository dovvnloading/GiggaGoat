import { isMidway } from './MidwayRides';
import { MapMarks, marksFor } from '../missions/MapMarks';
import { RIDES } from './IslandTravel';
import type { HappeningMessage } from './IslandHappenings';
import type { Game } from './Game';
import { waypointBearing } from './IslandExploration';
import type { PlacementFailure, Validation } from '../gameplay';
import type { Vec3 } from '../world';
import { HUD_PIECES, deriveHudState, projectHudMap } from './GameHudState';
import { PAD_BUILD_BINDINGS, type InputDevice } from './GameInput';
import { buildArtwork, goatArtwork, MAP_SCALE, renderHudMinimap } from './HudArtwork';
import { createHayMapMarker, gigMapPoint, hayHeistGuidance, separateMapObjective,
  type HayHaulGuidance, type HayMapGuidance } from './GigPresentation';
import { HUD_SPRITES, hudSpriteImage, hudSpriteUrl, hudSpriteVariables } from './HudSprites';
import flyingShoe from './assets/menu/flying-shoe.svg?url';
import romanPortrait from './assets/menu/roman.png?url';
import statFrame from './assets/menu/frames/stat_card.webp?url';
import { carryStaminaForHud, derivePartyHudState } from './PartyHudState';

const CSS = `
.gg-discovery-status{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.gg-ui{position:absolute;inset:0;z-index:4;pointer-events:none;user-select:none;overflow:hidden;color:#fff9df;font-family:"Trebuchet MS","Arial Rounded MT Bold","Arial Black",system-ui,sans-serif;font-weight:900;text-shadow:1px 2px 1px #493049,0 3px 3px #38253b9a;-webkit-font-smoothing:antialiased}
.gg-ui *{box-sizing:border-box}
.gg-ui [hidden]{display:none!important}
.gg-ui img{display:block;object-fit:contain;pointer-events:none;user-select:none}
.gg-meter,.gg-map-panel,.gg-stamina,.gg-hotbar{filter:drop-shadow(0 5px 2px #281b4890)}
/* Composited panel art stays in its natural proportions. The only painted
   interiors are live state (meter, stamina and charge) over the empty sprites. */
.gg-meter{position:absolute;left:clamp(12px,1.35vw,25px);top:clamp(10px,1.2vw,21px);width:clamp(350px,25.5vw,470px);height:clamp(140px,9.6vw,172px);background:var(--gg-sizeMeterFrame) center/100% 100% no-repeat}
.gg-meter-label{position:absolute;inset:2% 15% auto;height:18%;display:grid;place-items:center;background:var(--gg-growthBanner) center/100% 100% no-repeat;white-space:nowrap;color:#ffdf68;font-size:clamp(13px,1.15vw,20px);line-height:1;letter-spacing:.4px;text-shadow:0 1px 2px #572b46}
.gg-meter-icons,.gg-meter-stage-labels{position:absolute;left:5%;right:5%;display:grid;grid-template-columns:repeat(4,minmax(0,1fr))}
.gg-meter-icons{top:21%;height:44%;grid-template-rows:minmax(0,1fr);align-items:end}
.gg-meter-stage{min-width:0;min-height:0;height:100%;display:flex;align-items:end;justify-content:center;opacity:.83}
.gg-meter-stage .gg-goat-art{width:100%;height:var(--goat-height,100%);object-position:center bottom}
.gg-meter-stage:nth-child(1){--goat-height:78%}
.gg-meter-stage:nth-child(2){--goat-height:88%}
.gg-meter-stage:nth-child(3){--goat-height:95%}
.gg-meter-stage.is-active{opacity:1}
.gg-meter-track,.gg-meter-caption{position:absolute;left:5%;right:5%;top:68%;height:12%}
.gg-meter-fill{background:var(--gg-growthFill) center/100% 100% no-repeat}
.gg-meter-track{isolation:isolate}
.gg-meter-track::before{content:"";position:absolute;inset:0;z-index:-1;background:var(--gg-growthFill) center/100% 100% no-repeat;filter:grayscale(.94) brightness(.42)}
.gg-meter-fill{height:100%;clip-path:inset(0 calc(100% - var(--gg-growth,0%)) 0 0);transition:clip-path .12s linear}
.gg-meter-stage-labels{top:81%;height:15%;align-items:stretch}
.gg-meter-stage-labels span{display:grid;place-items:center;margin-inline:6%;background:var(--gg-tierPurple) center/100% 100% no-repeat;white-space:nowrap;color:#fff8dd;font-size:clamp(11px,.85vw,15px);line-height:1;text-shadow:0 1px 2px #4f3041}
.gg-meter-stage-labels span:nth-child(3){background-image:var(--gg-tierBrown)}
.gg-meter-stage-labels span:nth-child(4){background-image:var(--gg-tierGold)}
.gg-meter-stage-labels span.is-active{color:#fff2a3}
.gg-meter-caption{display:grid;place-items:center;color:#fff9db;font-size:clamp(13px,.8vw,15px);font-variant-numeric:tabular-nums;line-height:1;text-shadow:none;white-space:nowrap}
.gg-meter-caption [data-meter]{display:block;padding:0 6px;border-radius:6px;background:#301f33ed}
/* Reserve the combo slot so its artwork can appear without moving surrounding controls. */
.gg-combo{position:absolute;left:50%;top:clamp(4px,.7vw,12px);transform:translateX(-50%);width:clamp(377px,32.3vw,545px);height:clamp(155px,12.7vw,217px);text-align:center}
.gg-combo[data-combo-active]{background:var(--gg-scoreStarburst) center/100% 100% no-repeat}
.gg-combo:not([data-combo-active]) > :is(.gg-combo-title,.gg-combo-count){display:none}
.gg-combo-title{position:absolute;left:8%;top:19%;width:64%;height:47%;display:flex;align-items:center;justify-content:center;overflow:hidden;overflow-wrap:anywhere;line-height:.93;transform:rotate(-5deg);font-style:italic;letter-spacing:-.7px;color:#ffcd36;font-size:clamp(22px,2.35vw,39px);-webkit-text-stroke:1.2px #802847;text-shadow:2px 3px 0 #682a46,4px 4px 0 #fff2a4,5px 6px 0 #4d2c61}
.gg-combo-count{position:absolute;left:73%;top:22%;width:22%;height:38%;display:grid;place-items:center;transform:rotate(-7deg);color:#fff8e3;font-size:clamp(10px,1.12vw,17px);line-height:1.12;white-space:pre-line;overflow-wrap:normal;text-shadow:1px 2px #4a2358}
.gg-current-score{display:contents}
.gg-score-ribbon{position:absolute;left:11%;right:21%;bottom:6%;height:28%;display:grid;place-items:center}
.gg-score{font-variant-numeric:tabular-nums;font-size:clamp(27px,2.55vw,44px);letter-spacing:1px;color:#fff8df;text-shadow:2px 3px #3d203c}
.gg-score-caption{position:absolute;left:32%;right:34%;bottom:1%;font-size:clamp(7px,.58vw,10px);letter-spacing:.4px;color:#fff0ba;white-space:nowrap}
.gg-combo:not([data-combo-active]) > .gg-current-score{
 position:absolute;top:0;left:50%;transform:translateX(-50%);
 display:flex;flex-wrap:wrap;align-items:baseline;justify-content:center;gap:2px 7px;
 width:clamp(154px,13vw,208px);max-width:100%;padding:3px clamp(6px,.7vw,12px);
 border:1px solid #ac895a;border-radius:12px;background:#302338ed;text-shadow:none;line-height:1.1
}
.gg-combo:not([data-combo-active]) .gg-score-caption{
 position:static;font-size:clamp(9px,.8vw,13px);letter-spacing:.2px;color:#f4ddb0
}
.gg-combo:not([data-combo-active]) .gg-score-ribbon{position:static;display:block;width:auto;height:auto;min-width:0}
.gg-combo:not([data-combo-active]) .gg-score{
 font-size:clamp(13px,1.18vw,19px);letter-spacing:0;text-shadow:none;overflow-wrap:anywhere
}
.gg-combo[data-party-active="true"]{background:none}
/* A compact round card: the party should watch the arena, not the scoreboard. */
@media(min-width:1101px){.gg-combo[data-party-active="true"]{width:clamp(330px,24.5vw,430px);height:clamp(122px,9.4vw,165px)}}
.gg-combo[data-party-active="true"] > :not(.gg-party-scoreboard){display:none}
.gg-party-scoreboard{
 position:absolute;inset:0;display:flex;flex-direction:column;justify-content:center;
 gap:clamp(2px,.32vw,6px);padding:clamp(4px,.45vw,9px) clamp(7px,1.1vw,20px);
 border:2px solid transparent;border-radius:clamp(10px,1.5vw,24px);
 background:url('${statFrame}') center/100% 100% no-repeat border-box;box-shadow:0 3px 5px #281b4866;
 color:#fff8e3;line-height:1.05;text-shadow:none
}
.gg-party-head{display:flex;justify-content:space-between;align-items:center;gap:5px;text-align:left}
.gg-party-title{min-width:0;color:#ffdf80;font-size:clamp(13px,1.2vw,22px);text-wrap:balance}
.gg-party-clock{display:flex;align-items:baseline;gap:4px;color:#ffebad;white-space:nowrap}
.gg-party-clock-label,.gg-party-metric-label{font-size:clamp(9px,.62vw,11px);letter-spacing:.2px}
.gg-party-clock-time{font-size:clamp(23px,1.95vw,34px);font-variant-numeric:tabular-nums;color:#fff8e3}
.gg-party-metrics{display:flex;justify-content:center;padding-block:2px;background:#251928aa;border-radius:6px}
.gg-party-metric{flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;gap:2px}
.gg-party-metric + .gg-party-metric{border-left:1px solid #f9d38855}
.gg-party-metric[data-own="true"] .gg-party-metric-label{color:#ffdf80}
.gg-party-metric-value{font-size:clamp(17px,1.5vw,28px);font-variant-numeric:tabular-nums;white-space:nowrap}
.gg-party-goal{font-size:clamp(11px,.86vw,15px)}
.gg-party-status{font-size:clamp(9px,.68vw,12px);color:#ffe2ac}
.gg-party-status[data-urgent="true"]{
 background:#ffbd65;color:#422216;border-radius:4px;padding:2px 3px
}
@media(max-width:1100px),(max-height:680px){
 .gg-party-metric{flex-direction:row-reverse;justify-content:center;gap:5px}
}
@media(max-width:760px){
 .gg-party-scoreboard{gap:2px;padding:2px 4px;border-width:1px;line-height:1}
 .gg-party-title{font-size:clamp(9px,1.9vw,14px)}
 .gg-party-clock{gap:3px}
 .gg-party-clock-label,.gg-party-metric-label{font-size:clamp(7px,1.6vw,11px);letter-spacing:0}
 .gg-party-clock-time{font-size:clamp(16px,3.3vw,23px)}
 .gg-party-metrics{padding-block:1px}
 .gg-party-metric{gap:3px}
 .gg-party-metric-value{font-size:clamp(12px,2.5vw,20px)}
 .gg-party-goal{font-size:clamp(9px,1.8vw,13px)}
 .gg-party-status{font-size:clamp(8px,1.65vw,12px)}
 .gg-party-status[data-urgent="true"]{padding:1px 2px}
}
@media(max-width:760px) and (orientation:portrait){
 .gg-combo[data-party-active="true"]{
  left:8px;top:var(--gg-portrait-second-row,130px);width:calc(100% - 16px);transform:none
 }
 .gg-party-scoreboard{
  display:grid;grid-template-columns:minmax(0,1fr) auto;align-content:center;gap:2px 4px;padding:2px 7px
 }
 .gg-party-head,.gg-party-metrics{grid-column:1 / -1}
 .gg-party-clock-label,.gg-party-metric-label{font-size:9px}
 .gg-party-goal{text-align:left}
 .gg-party-status{text-align:right}
}
/* Live SVG terrain is clipped inside the transparent PNG ring. */
.gg-map-panel{position:absolute;right:clamp(8px,1.15vw,22px);top:clamp(6px,.7vw,12px);width:clamp(190px,17vw,290px);aspect-ratio:311/337}
.gg-map-frame{position:absolute;left:6%;top:9%;width:88%;aspect-ratio:1;overflow:hidden;border-radius:50%}
.gg-map-frame svg{width:100%;height:100%;display:block}
.ms-pulse{animation:ms-pulse 1.1s ease-in-out infinite;transform-origin:center;transform-box:fill-box}@keyframes ms-pulse{50%{transform:scale(1.35);opacity:.35}}@media(prefers-reduced-motion:reduce){.ms-pulse{animation:none}}
.gg-map-skin{position:absolute;inset:0;background:var(--gg-minimapRing) center/100% 100% no-repeat}
/* The ring already has a blue medallion centered at (160,34) in its 311×337 art.
   Inset the navy face of the compass sprite into that socket. */
.gg-map-north{position:absolute;top:10.1%;left:51.45%;width:19%;aspect-ratio:1;transform:translate(-50%,-50%)}
.gg-compass{display:block;width:100%;height:100%;object-fit:contain;clip-path:ellipse(32% 33% at 50% 49%)}
.gg-map-location{position:absolute;left:12%;right:12%;bottom:5%;height:13%;display:grid;place-items:center;
 text-wrap:balance;text-align:center;line-height:1.02;font-size:clamp(11px,1.25vw,19px);color:#fff5d4;letter-spacing:.1px}
.gg-gig-card{position:absolute;right:clamp(10px,1.2vw,23px);top:clamp(234px,19vw,316px);width:clamp(280px,23.5vw,390px);height:clamp(150px,12.4vw,208px)}
/* Shadow only the illustrated panel: filtering the card itself rasterizes its
   live copy and makes the tiny footer glyphs look blurred. */
.gg-gig-card::before{content:"";position:absolute;inset:0;background:var(--gg-gigCard) center/100% 100% no-repeat;filter:drop-shadow(0 5px 2px #281b4890);pointer-events:none}
.gg-gig-header{position:absolute;top:17.5%;left:31%;right:14%;height:18%;display:grid;place-items:center;color:#fff0b7;font-size:clamp(15px,1.4vw,23px);line-height:1;white-space:nowrap;letter-spacing:.3px;text-shadow:0 1px 1px #522714}
/* A running gig shows the painted clipboard badge in the card's icon slot. */
.gg-gig-checkbox{position:absolute;left:7.6%;top:47%;width:11.5%;height:28%;background:var(--gg-gigClipboard) center/contain no-repeat;filter:drop-shadow(0 2px 1px #6a411755);pointer-events:none}
/* The sprite ribbon reaches below the CURRENT GIG text box (~43% of the art).
   Start the live copy below that painted edge while keeping room above the footer. */
.gg-gig-paper{position:absolute;left:20.5%;right:10%;top:47%;bottom:20%;display:flex;flex-direction:column;align-items:stretch;gap:1px;min-width:0;min-height:0;color:#4e312b;text-shadow:none}
.gg-gig-title{flex:0 0 auto;font-size:clamp(9px,.77vw,13px);font-weight:1000;line-height:1.04;text-transform:uppercase;letter-spacing:.2px;color:#a55c30;margin:0;min-width:0;overflow-wrap:anywhere}
.gg-gig-task{flex:0 1 auto;min-height:0;min-width:0;font-size:clamp(11px,.98vw,16px);line-height:1.06;font-weight:1000;margin:0;overflow-wrap:anywhere}
.gg-gig-detail{flex:0 0 auto;min-width:0;font-size:clamp(10px,.72vw,12px);line-height:1.1;color:#93543e;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}

.gg-gig-footer{position:absolute;left:20%;right:12%;bottom:9%;height:10%;display:flex;align-items:center;justify-content:space-between;gap:4px;min-width:0;color:#4e312b;font-family:inherit;font-weight:900;font-size:clamp(8px,.7vw,11px);white-space:nowrap;opacity:1;filter:none;transform:none;text-shadow:none}
.gg-gig-wallet{display:flex;align-items:center;gap:3px;flex-shrink:0;min-width:0}
.gg-gig-footer [data-mode]{flex-shrink:0;text-align:right}
.gg-coin{width:18px;height:18px;flex-shrink:0;object-fit:contain;image-rendering:auto;opacity:1;filter:none;transform:none}
@media(min-width:1101px){
 /* Dock the card to the map and leave room for the map shadow. Cap the
    map's height when a wide, short window cannot fit the full stack. */
 .gg-ui{
  --gg-desktop-panel-gap:12px;
  --gg-desktop-map-top:clamp(6px,.7vw,12px);
  --gg-desktop-gig-height:clamp(220px,16.8vw,270px);
  --gg-desktop-map-height:min(
   calc(clamp(190px,17vw,290px) * 337 / 311),
   max(110px,calc(100vh - var(--gg-desktop-map-top) - var(--gg-desktop-gig-height) - 2 * var(--gg-desktop-panel-gap)))
  );
 }
 .gg-map-panel{
  top:var(--gg-desktop-map-top);height:var(--gg-desktop-map-height);
  width:calc(var(--gg-desktop-map-height) * 311 / 337)
 }
 .gg-gig-card{
  top:calc(var(--gg-desktop-map-top) + var(--gg-desktop-map-height) + var(--gg-desktop-panel-gap));
  width:clamp(372px,29.5vw,468px);height:var(--gg-desktop-gig-height)
 }
 .gg-map-location{font-size:clamp(12px,1.04vw,16px)}
 .gg-gig-task{font-size:clamp(11px,.85vw,14px)}
 .gg-gig-paper{bottom:24.5%}
 .gg-gig-footer{
  --gg-coin-size:clamp(12px,.86vw,16px);
  left:14%;right:11%;bottom:15.5%;height:max(7%,var(--gg-coin-size));gap:6px;
  font-size:clamp(11px,.76vw,13px);line-height:1.15;font-variant-numeric:tabular-nums
 }
 .gg-gig-footer .gg-coin{width:var(--gg-coin-size);height:var(--gg-coin-size)}
}
/* Dim only the spent part of the painted green enamel; the bezel and its centre stay visible. */
.gg-stamina{position:absolute;left:clamp(11px,1.5vw,29px);bottom:clamp(10px,1.5vw,26px);width:clamp(138px,12.7vw,215px);aspect-ratio:1;container-type:inline-size;background:var(--gg-staminaRing) center/100% 100% no-repeat}
.gg-stamina-progress{position:absolute;inset:0;background:var(--gg-staminaRing) center/100% 100% no-repeat;mask:radial-gradient(circle closest-side,transparent 62%,#000 64% 89%,transparent 91%);filter:var(--gg-stamina-tint,none)}
.gg-stamina-progress::after{content:"";position:absolute;inset:0;background:inherit;filter:grayscale(.93) brightness(.4);mask:conic-gradient(transparent var(--gg-stamina,100%),#000 0)}
.gg-stamina-inner{position:absolute;inset:27% 17% 27%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1.3cqw;text-shadow:none}
.gg-hoof{width:26cqw;height:20cqw}
.gg-stamina-label,.gg-stamina-value{margin:0;line-height:1;white-space:nowrap}
.gg-stamina-label{color:#ffe8ad;font-size:8cqw;letter-spacing:.02em}
.gg-stamina-value{font-size:8.5cqw;color:#fff9e6;font-variant-numeric:tabular-nums}
@media(min-width:1101px){.gg-stamina-value{font-size:max(13px,8.5cqw)}}
.gg-stamina[data-low="true"] .gg-stamina-progress{--gg-stamina-tint:hue-rotate(-58deg)}
.gg-stamina[data-low="true"] .gg-stamina-label{font-size:0}
.gg-stamina[data-low="true"] .gg-stamina-label::after{content:"LOW";font-size:8cqw;color:#ffad92}
.gg-hotbar{position:absolute;left:50%;bottom:clamp(3px,.6vw,10px);transform:translateX(-50%);width:clamp(500px,40vw,665px);height:clamp(126px,10.35vw,186px);isolation:isolate}
/* Continue the outer rim beneath the clipped button artwork without moving the tray slots. */
.gg-hotbar[data-active="true"]::before,.gg-hotbar[data-active="true"]::after{content:"";position:absolute;pointer-events:none}
.gg-hotbar[data-active="true"]::before{
 inset:25% 6.8% 2.2%;z-index:-2;border:clamp(3px,.6vw,8px) solid #be7734;border-radius:clamp(10px,2.6vw,23px);
 box-shadow:inset 0 0 0 1px #f4bd74,inset 0 0 6px 2px #704320;background:#895024
}
.gg-hotbar[data-active="true"]::after{
 inset:0;z-index:-1;background:var(--gg-hotbarTray) center/100% 100% no-repeat;
 clip-path:polygon(0 0,100% 0,100% 45%,90.3% 45%,90.3% 79%,100% 79%,100% 100%,0 100%,0 79%,9.7% 79%,9.7% 45%,0 45%)
}
.gg-hotbar-header{position:absolute;left:30%;right:24%;top:9%;height:23%;display:grid;place-items:center;padding-left:38px;color:#ffe4a3;font-size:clamp(17px,1.42vw,24px);line-height:1;white-space:nowrap;letter-spacing:.5px;text-shadow:2px 3px #5b2e42}
.gg-hotbar-slots{position:absolute;left:11%;right:11%;top:37%;height:54%;display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:1.8%}
.gg-slot{position:relative;min-width:0;min-height:0;border:11px solid transparent;background:var(--gg-hotbarSlot) center/100% 100% no-repeat border-box}
.gg-slot.is-selected{background-image:var(--gg-hotbarSlotSelected);z-index:1;filter:drop-shadow(0 0 4px #ffe450)}
.gg-slot.is-empty .gg-piece-art{opacity:.55}
.gg-slot.is-selected.is-empty{filter:none}
.gg-slot-key{position:absolute;z-index:4;left:-14%;top:-16%;width:clamp(23px,2vw,34px);height:clamp(24px,2.1vw,36px);display:grid;place-items:center;border:8px solid transparent;background:var(--gg-keyBadge) center/100% 100% no-repeat border-box;color:#633c26;font-size:clamp(11px,.94vw,16px);line-height:1;text-shadow:none}
.gg-piece-art{position:absolute;width:74%;height:76%;left:13%;top:9%;filter:drop-shadow(0 3px 2px #3d2528a0)}
.gg-slot-count{position:absolute;right:3%;bottom:0;z-index:3;font-size:clamp(12px,1.04vw,18px);line-height:1;color:#fff7da;text-shadow:2px 2px #33243e}
.gg-slot-name{position:absolute;width:1px;height:1px;clip-path:inset(50%);overflow:hidden;white-space:nowrap}
.gg-supply{
 display:flex;flex-direction:column;justify-content:center;gap:1px;min-width:0;padding:1px clamp(2px,.55vw,7px);
 border:3px solid transparent;border-radius:12%;
 background:radial-gradient(ellipse at 50% 22%,#6a4136,#3a2229 72%) padding-box,var(--gg-hotbarSlot) center/100% 100% no-repeat border-box;
 color:#f9deb0;font-size:clamp(7px,min(1.55vw,2.38vh),11px);line-height:1.06;text-shadow:0 1px #24131a;
 box-shadow:inset 0 2px 3px #00000040
}
.gg-supply-title{text-align:center;font-size:.84em;letter-spacing:.06em;color:#ffe08a;border-bottom:1px solid #e3b86e80;padding-bottom:1px}
.gg-supply-amounts{display:grid;grid-template-columns:1fr auto;gap:0 2px;font-variant-numeric:tabular-nums}
.gg-supply-amounts b{color:#fff3c4}
.gg-hotbar-charge{position:absolute;left:16%;right:16%;bottom:4.5%;height:3px;border-radius:6px;background:#442742;overflow:hidden}
.gg-hotbar-charge>div{height:100%;width:0;background:linear-gradient(90deg,#f6a32c,#fff071);transition:width .12s linear}
/* Sample each painted prompt, key and slot as one continuous image. */
.gg-ui[data-dancing] .gg-keepsake-receipt{top:31%}.gg-ui[data-dancing] :is(.gg-board-hint,.gg-hint){display:none}
.gg-prompts{position:absolute;left:50%;top:calc(clamp(4px,.7vw,12px) + clamp(155px,12.7vw,217px) + 10px);transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:5px}
.gg-board-hint,.gg-hint{display:flex;flex-wrap:nowrap;align-items:center;justify-content:center;gap:6px;width:max-content;max-width:82vw;min-height:37px;padding:1px 11px;border:13px solid transparent;background:var(--gg-promptPill) center/100% 100% no-repeat border-box;text-align:center;color:#5a352c;font-size:clamp(11px,.88vw,14px);line-height:1.15;text-shadow:none;white-space:nowrap}
.gg-hint{order:-1}
.gg-prompt-key{display:grid;place-items:center;flex:0 0 auto;min-width:28px;height:26px;padding:0 5px;border:7px solid transparent;background:var(--gg-keyBadge) center/100% 100% no-repeat border-box;color:#603827;text-shadow:none}
.gg-prompt-copy{flex:0 0 auto;white-space:nowrap}
@media(min-width:1101px) {
 .gg-board-hint,.gg-hint{width:clamp(340px,31vw,460px);height:54px}
 .gg-prompt-copy{min-width:0;flex:0 1 auto;white-space:normal}
}
/* A drawn mouse on the key badge: body outline with a scroll wheel, in the badge's ink colour. */
.gg-prompt-mouse::before{content:"";display:block;width:8px;height:12px;border:2px solid currentColor;border-radius:5px 5px 6px 6px;
 background:linear-gradient(currentColor,currentColor) 50% 2px/2px 4px no-repeat}
.gg-debug{position:absolute;left:20px;top:230px;background:#192542e8;border:2px solid #b7dfbc;border-radius:12px;padding:10px;font:12px/1.5 monospace;white-space:pre;color:#d7ffc9;text-shadow:none}
@media(max-width:1380px){
 .gg-meter{left:12px;top:13px}
 .gg-map-panel{right:10px}
 .gg-gig-card{right:9px}
}
@media(max-width:760px){
 .gg-meter{left:6px;top:8px;width:min(270px,51vw);height:clamp(105px,21vw,128px)}
 .gg-meter-label{font-size:clamp(10px,2vw,15px)}
 .gg-meter-stage-labels span{font-size:9px}
 .gg-combo{left:35%;top:130px;width:min(290px,56vw);height:126px}
 .gg-combo-title{font-size:clamp(16px,3.6vw,24px);-webkit-text-stroke:.6px #802847}
 .gg-combo-count{font-size:8px}
 .gg-score{font-size:clamp(18px,4vw,28px)}
 .gg-map-panel{top:5px;right:5px;width:clamp(115px,27vw,160px)}
 .gg-map-location{font-size:9px}
 .gg-gig-card{top:clamp(172px,39vw,265px);right:6px;width:min(235px,39vw);height:clamp(115px,24vw,146px)}
 .gg-gig-header{font-size:clamp(10px,2.2vw,14px)}
 .gg-gig-task{font-size:clamp(9px,2vw,12px)}
 .gg-gig-title,.gg-gig-detail{font-size:7px}
 .gg-gig-footer{font-size:7px}
 .gg-stamina{left:7px;bottom:125px;width:102px}
 .gg-hotbar{width:calc(100% - 9px);height:115px;bottom:2px}
 .gg-hotbar-header{font-size:clamp(12px,3vw,19px)}
 .gg-slot{border-width:7px;border-image-width:7px}
 .gg-slot-key{width:21px;height:23px;font-size:10px;border-width:5px;border-image-width:5px}
 .gg-slot-count{font-size:10px}.gg-slot-name{font-size:6px}
 .gg-prompts{left:31%;top:262px;width:54vw}
 .gg-board-hint,.gg-hint{font-size:9px;white-space:normal;max-width:100%;padding:0 5px;width:auto;flex-wrap:wrap}
 .gg-prompt-copy{flex:0 1 auto;white-space:normal}
 .gg-prompt-key{min-width:22px;height:22px}
 .gg-debug{top:280px;left:5px;font-size:9px}
}
@media(max-height:680px) and (min-width:761px){
 .gg-combo{height:155px}.gg-stamina{width:130px}
 .gg-prompts{top:calc(clamp(4px,.7vw,12px) + 165px)}
 .gg-hotbar{height:125px}
}
@media(min-width:761px) and (max-width:1100px){
 .gg-ui{
  --gg-compact-score-height:clamp(92px,11.6vw,128px);
  --gg-compact-map-width:clamp(146px,17vw,188px);
  --gg-compact-prompt-height:42px;
 }
 .gg-meter{left:10px;top:9px;width:clamp(226px,29vw,319px);height:auto;aspect-ratio:535/205}
 .gg-meter-label{font-size:clamp(13px,1.45vw,17px)}
 .gg-meter-stage-labels span{font-size:clamp(10px,1.12vw,13px)}
 .gg-combo{top:9px;width:clamp(226px,29vw,319px);height:var(--gg-compact-score-height)}
 .gg-combo-title{font-size:clamp(17px,2.15vw,24px);-webkit-text-stroke:.8px #802847}
 .gg-combo-count{font-size:clamp(8px,1vw,11px)}
 .gg-score{font-size:clamp(21px,2.5vw,29px)}
 .gg-score-caption{font-size:clamp(6px,.7vw,8px)}

 .gg-prompts{
  top:calc(21px + var(--gg-compact-score-height));
  width:min(330px,34vw);
  display:grid;
  grid-template-rows:repeat(2,var(--gg-compact-prompt-height));
  justify-items:center;
  gap:5px;
 }
 .gg-hint{grid-column:1;grid-row:1}
 .gg-board-hint{grid-column:1;grid-row:2}
 .gg-board-hint,.gg-hint{
  gap:5px;max-width:100%;height:var(--gg-compact-prompt-height);min-height:0;padding:0 8px;
  border-width:9px;border-image-width:9px;font-size:clamp(9px,1vw,11px);white-space:normal;
 }
 .gg-prompt-key{min-width:22px;height:21px;padding:0 3px;border-width:5px;border-image-width:5px}
 .gg-prompt-copy{flex:0 1 auto;min-width:0;white-space:normal}

 .gg-map-panel{top:8px;right:10px;width:var(--gg-compact-map-width)}
 .gg-map-location{
  display:flex;align-items:center;justify-content:center;padding-inline:2px;text-align:center;
  white-space:normal;text-wrap:balance;line-height:1.04;font-size:clamp(8.5px,.98vw,11px);
 }
 .gg-gig-card{
  right:10px;top:calc(26px + var(--gg-compact-map-width) * 337 / 311);
  width:clamp(204px,23vw,253px);height:clamp(120px,14vw,154px);
 }
 .gg-gig-header{font-size:clamp(12px,1.25vw,15px)}
 .gg-gig-paper{top:45%;bottom:22%}
 .gg-gig-checkbox[hidden] + .gg-gig-paper{left:10%}
 .gg-gig-footer{left:10%;right:10%;bottom:14%;height:8%}
 .gg-coin{width:12px;height:12px}

 .gg-stamina{left:12px;bottom:10px;width:clamp(95px,11.5vw,122px)}
 .gg-hotbar{bottom:8px;width:clamp(366px,46vw,490px);height:auto;aspect-ratio:4/1}
 .gg-hotbar-header{padding-left:clamp(19px,3.2vw,33px);font-size:clamp(13px,1.45vw,16px)}
 .gg-slot{border-width:9px;border-image-width:9px}
 .gg-slot-key{
  width:clamp(19px,2.13vw,24px);height:clamp(21px,2.24vw,27px);
  border-width:6px;border-image-width:6px;font-size:clamp(9px,1.03vw,11px);
 }
 .gg-slot-count{font-size:clamp(10px,1.04vw,12px)}
}

/* Short landscape gives the top panels independent columns and the tray its own bottom row. */
@media (max-width:760px) and (min-height:270px) and (max-height:460px) and (orientation:landscape){
 .gg-ui{
   --gg-landscape-meter-width:min(31vw,57vh,212px);
   --gg-landscape-meter-height:calc(var(--gg-landscape-meter-width) * .5);
   --gg-landscape-score-width:min(29vw,56vh,204px);
   --gg-landscape-score-height:calc(var(--gg-landscape-score-width) * .47);
   --gg-landscape-map-width:min(19vw,29vh,118px);
   --gg-landscape-gig-width:min(37vw,234px);
   --gg-landscape-stamina-width:clamp(52px,12vw,68px);
   --gg-landscape-tray-height:clamp(58px,22vh,80px);
 }
 .gg-meter{left:6px;top:7px;width:var(--gg-landscape-meter-width);height:var(--gg-landscape-meter-height)}
 .gg-meter-label{font-size:clamp(8px,1.85vw,13px);letter-spacing:.2px}
 .gg-meter-stage-labels span{font-size:clamp(7px,1.5vw,10px)}
 .gg-combo{left:50%;top:7px;width:var(--gg-landscape-score-width);height:var(--gg-landscape-score-height)}
 .gg-ui:has(.gg-combo[data-party-active="true"]){
   display:grid;grid-template-rows:minmax(var(--gg-landscape-meter-height),max-content) auto;
   align-content:start;padding-top:7px
 }
 .gg-combo[data-party-active="true"]{
   position:relative;inset:auto;grid-row:1;justify-self:center;align-self:start;transform:none;
   width:min(34vw,218px,calc(100% - 2 * var(--gg-landscape-meter-width) - 24px));height:auto
 }
 .gg-combo[data-party-active="true"] .gg-party-scoreboard{
   position:relative;inset:auto;min-height:var(--gg-landscape-score-height)
 }
 .gg-combo-title{font-size:clamp(10px,2.5vw,18px)}
 .gg-combo-count{font-size:clamp(6px,1.48vw,9px)}
 .gg-score{font-size:clamp(13px,3.25vw,22px);letter-spacing:.3px}
 .gg-score-caption{left:5%;right:8%;font-size:clamp(5.5px,1.34vw,8px);letter-spacing:0}
 .gg-map-panel{right:6px;top:7px;width:var(--gg-landscape-map-width)}
 .gg-map-location{left:10%;right:10%;bottom:4.3%;height:15%;font-size:clamp(7px,1.35vw,9px);line-height:1;letter-spacing:0;text-align:center;white-space:normal}
 .gg-gig-card{
   top:calc(15px + var(--gg-landscape-map-width) * 337 / 311);
   right:6px;width:var(--gg-landscape-gig-width);height:clamp(96px,34vh,132px)
 }
 .gg-gig-header{font-size:clamp(9px,2vw,13px)}
 .gg-gig-paper{top:43%;right:9%;bottom:21%;gap:1px}
 .gg-gig-checkbox[hidden] + .gg-gig-paper{left:9%}
 .gg-gig-title,.gg-gig-detail{font-size:8px}
 .gg-gig-task{font-size:clamp(9px,1.85vw,12px)}
 .gg-gig-footer{left:9%;right:9%;bottom:13%;height:8%;font-size:clamp(7px,1.48vw,9px)}
 .gg-coin{width:11px;height:11px}
 .gg-prompts{
   left:8px;top:calc(15px + max(var(--gg-landscape-meter-height),var(--gg-landscape-score-height)));
   width:calc(100% - var(--gg-landscape-gig-width) - 24px);transform:none;gap:5px
 }
 .gg-ui:has(.gg-combo[data-party-active="true"]) .gg-prompts{
   position:relative;inset:auto;grid-row:2;margin:8px 0 0 8px
 }
 .gg-board-hint,.gg-hint{
   flex-wrap:nowrap;width:max-content;max-width:100%;min-height:38px;
   padding:0 5px;border-width:8px;border-image-width:8px;font-size:10px
 }
 .gg-prompt-copy{min-width:0}
 .gg-stamina{left:8px;bottom:5px;width:var(--gg-landscape-stamina-width)}
 /* At 52–68px the ring fits the icon. Stack the two readings below the rim. */
 .gg-stamina{height:calc(var(--gg-landscape-stamina-width) + 25px);aspect-ratio:auto;background-size:100% auto;background-position:top}
 .gg-stamina-progress{inset:0 0 auto;aspect-ratio:1}
 .gg-stamina-inner{inset:auto 0 0;height:26px;gap:2px;border-radius:6px;background:#382b36f5}
 .gg-stamina-inner .gg-hoof{position:absolute;bottom:calc(25px + 30cqw);width:28cqw;height:30cqw}
 .gg-stamina-label,.gg-stamina[data-low="true"] .gg-stamina-label::after{font-size:9px}
 .gg-stamina-value{font-size:10px}
 .gg-hotbar{
   bottom:4px;width:min(calc(100% - 2 * (var(--gg-landscape-stamina-width) + 18px)),460px);
   height:var(--gg-landscape-tray-height)
 }
 .gg-hotbar-header{font-size:clamp(11px,2.45vw,15px);padding-left:clamp(12px,4vw,25px)}
 .gg-slot{border-width:5px;border-image-width:5px}
 .gg-slot-key{width:17px;height:18px;border-width:4px;border-image-width:4px}
}
@media (max-width:760px) and (orientation:portrait){
 .gg-ui{
  --gg-portrait-meter-width:min(53vw,244px);
  --gg-portrait-meter-height:calc(var(--gg-portrait-meter-width) * .51);
  --gg-portrait-map-width:clamp(88px,min(29vw,15vh),143px);
  --gg-portrait-left-width:clamp(110px,35vw,188px);
  --gg-portrait-score-height:calc(var(--gg-portrait-left-width) * .47);
  --gg-portrait-second-row:calc(18px + max(var(--gg-portrait-meter-height),var(--gg-portrait-map-width) * 337 / 311));
 }
 .gg-meter{left:8px;top:8px;width:var(--gg-portrait-meter-width);height:var(--gg-portrait-meter-height)}
 .gg-meter-label{font-size:clamp(10px,2.7vw,14px)}
 .gg-meter-caption{font-size:clamp(9px,2.5vw,12px)}
 .gg-meter-caption [data-meter]{display:block;padding:0 4px;border-radius:6px;background:#301f33db}
 .gg-map-panel{top:8px;right:8px;width:var(--gg-portrait-map-width)}
 .gg-map-location{
  left:8%;right:8%;bottom:4.3%;height:15%;padding-inline:1px;display:flex;align-items:center;justify-content:center;
  white-space:normal;text-align:center;text-wrap:balance;font-size:clamp(7px,2.1vw,10px);line-height:1.04;letter-spacing:0
 }
 .gg-combo{
  left:8px;top:var(--gg-portrait-second-row);width:var(--gg-portrait-left-width);
  height:var(--gg-portrait-score-height);transform:none
 }
 .gg-combo-title{font-size:clamp(10px,2.75vw,15px);text-shadow:1px 1px #682a46,2px 2px #fff2a4}
 .gg-combo-count{font-size:clamp(6px,1.52vw,8px)}
 .gg-score{font-size:clamp(14px,3.8vw,21px);line-height:1}
 .gg-score-caption{left:7%;right:16%;font-size:clamp(5.5px,1.55vw,7px);letter-spacing:0}
 /* Give the copy its own rows and let this card grow with the objective. */
 .gg-gig-card{
  right:8px;top:var(--gg-portrait-second-row);width:calc(100% - var(--gg-portrait-left-width) - 24px);
  height:auto;display:grid;grid-template-rows:auto 1fr auto;align-content:start;
  border:2px solid #dca354;border-radius:13px;overflow:hidden;
  background:linear-gradient(140deg,#fff4d9,#efd9ae);box-shadow:0 3px 0 #643628,0 5px 8px #281b4860
 }
 .gg-gig-card::before{content:none}
 .gg-gig-card .gg-gig-checkbox{display:none}
 .gg-gig-header{
  position:static;display:block;height:auto;padding:4px 8px;border-bottom:1px solid #dca354;
  background:#643928;color:#ffe194;font-size:clamp(11px,2.8vw,14px);line-height:1.15;
  letter-spacing:.4px;-webkit-text-stroke:0;text-shadow:none
 }
 .gg-gig-paper{
  position:static;display:grid;gap:3px;min-height:52px;
  padding:7px 8px 6px;align-content:start
 }
 /* The illustrated card's inline fit can survive until the next HUD update
    after rotation. The flowing portrait card must take its readable size immediately. */
 .gg-gig-title{font-size:clamp(10px,2.6vw,13px)!important}
 .gg-gig-task{font-size:clamp(12px,3.1vw,15px)!important}
 .gg-gig-detail{font-size:clamp(10px,2.6vw,12px)!important}
 .gg-gig-footer{
  position:static;height:auto;min-height:23px;margin:0 8px;padding:4px 0;flex-wrap:wrap;row-gap:2px;
  border-top:1px solid #b88658;white-space:normal;font-size:clamp(9px,2.3vw,11px)!important;line-height:1.15
 }
 .gg-gig-footer :is(.gg-gig-wallet,[data-mode]){min-width:0;flex-shrink:1;overflow-wrap:anywhere}
 .gg-coin{width:12px;height:12px}
 .gg-stamina{
  position:absolute;left:8px;top:calc(var(--gg-portrait-second-row) + var(--gg-portrait-score-height) + 8px);
  bottom:auto;width:var(--gg-portrait-left-width);height:34px;aspect-ratio:auto;border:1px solid #d5a15c;
  border-radius:9px;background:#352b3c;filter:none;text-shadow:none
 }
 .gg-stamina-progress{inset:auto 6px 5px;height:5px;border-radius:3px;overflow:hidden;background:var(--gg-growthFill) center/100% 100% no-repeat;mask:none}
 .gg-stamina-progress::after{mask:none;clip-path:inset(0 0 0 var(--gg-stamina,100%))}
 .gg-stamina-inner{inset:4px 6px auto;display:flex;flex-direction:row;justify-content:space-between;gap:2px}
 .gg-stamina-inner .gg-hoof{display:none}
 .gg-stamina-label,.gg-stamina-value{margin:0;font-size:clamp(9px,2.55vw,11px);line-height:1.15;transform:none;text-shadow:none}
 .gg-stamina-value{font-variant-numeric:tabular-nums;white-space:nowrap}
 .gg-stamina[data-low="true"] .gg-stamina-label::after{font-size:clamp(9px,2.55vw,11px);color:#ffac93}
 .gg-prompts{
  left:8px;top:calc(var(--gg-portrait-second-row) + var(--gg-portrait-score-height) + 50px);
  width:var(--gg-portrait-left-width);transform:none;align-items:stretch;gap:5px
 }
 .gg-board-hint,.gg-hint{
  width:100%;min-height:36px;gap:4px;flex-wrap:nowrap;padding:0 3px;
  border-width:6px;border-image-width:6px;font-size:clamp(9px,2.5vw,11px)
 }
 .gg-prompt-copy{min-width:0;overflow-wrap:anywhere}
 .gg-hotbar{width:min(calc(100% - 16px),420px);height:clamp(82px,24vw,105px);bottom:max(8px,env(safe-area-inset-bottom))}
}
.gg-build-controls{
 position:absolute;bottom:100%;left:50%;transform:translateX(-50%);width:max-content;max-width:calc(100% - 12px);
 display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:1px 8px;min-height:25px;padding:3px 9px;
 border:1px solid #eebf76;border-radius:9px;background:#3b231eea;color:#fff3d8;
 font-size:clamp(9px,1.7vw,12px);line-height:1.16;letter-spacing:.1px;text-shadow:none;text-align:center
}
.gg-toy-info{display:inline-flex;align-items:center;gap:6px;text-align:left;border-left:1px solid #ad8255;padding-left:7px}
.gg-toy-info[hidden],.gg-toy-hint[hidden]{display:none}
.gg-toy-info i{width:clamp(32px,2.1vw,40px);height:clamp(32px,2.1vw,40px);flex:none;border:1px solid #ddac64;border-radius:7px;background:url('${toyIcons}') 0 0/300% 200%}
.gg-toy-info meter{display:block;appearance:none;height:4px;width:100%;margin-top:2px;border:0;background:#1b160e;border-radius:4px}
.gg-toy-info meter[hidden]{display:none}.gg-toy-info meter::-webkit-meter-bar{height:4px;border:0;background:#1b160e}
.gg-toy-info meter::-webkit-meter-optimum-value{background:linear-gradient(90deg,#6fc934,#dfed42)}
.gg-toy-info b,.gg-toy-info small{display:block}.gg-toy-info b{font-size:clamp(13px,.8vw,16px);color:#ffe59f}.gg-toy-info small{font-size:clamp(11px,.66vw,13px);letter-spacing:.06em;color:#fbf0dd}
.gg-toy-hint{position:absolute;bottom:calc(100% + 3px);left:50%;transform:translateX(-50%);width:max-content;max-width:min(55vw,300px);padding:4px 8px;border-radius:6px;background:#312437ee;color:white}
@media(max-width:570px){.gg-toy-info i{width:23px;height:23px}.gg-toy-info b{font-size:10px}.gg-toy-info small{font-size:8px}.gg-toy-info{gap:3px;padding-left:4px}}
@media(max-width:420px){.gg-toy-info i{display:none}}
.gg-build-placement{color:#ffc0b4}
.gg-build-placement[data-ready="true"]{color:#c4ffdf}
.gg-hotbar[data-active="false"]{width:max-content;height:auto;aspect-ratio:auto;background:none}
.gg-hotbar[data-active="false"] .gg-build-controls{position:static;transform:none;max-width:none}
.gg-hotbar[data-active="false"] :is(.gg-hotbar-header,.gg-hotbar-slots,.gg-hotbar-charge){display:none}
.gg-gig-card[data-festival] {
  height:auto; min-height:0; padding:16px 21px 19px; color:#fff5db; text-shadow:none;
  background:url('${statFrame}') center/100% 100% no-repeat;
}
.gg-gig-card[data-festival]::before {
  inset:-12px auto auto -11px; width:53px; height:53px; transform:rotate(-9deg);
  background:var(--gg-festivalGift) center/contain no-repeat;
}
.gg-gig-card[data-festival] :is(.gg-gig-header,.gg-gig-footer) { display:none }
.gg-gig-card[data-festival] .gg-gig-paper { position:static; gap:7px; color:inherit }
.gg-gig-card[data-festival] .gg-gig-title { color:#ffda88; padding-left:27px; font-size:clamp(12px,1vw,15px); line-height:1.24 }
.gg-gig-card[data-festival] .gg-gig-task { font:700 clamp(17px,1.36vw,22px)/1.1 Georgia,serif; text-wrap:pretty }
.gg-gig-card[data-festival] .gg-gig-detail { white-space:normal; font-size:clamp(14px,1vw,17px); line-height:1.23; color:#b3f4ef }
.gg-gig-card[data-costume]::before { background-image:var(--gg-gigClipboard) }
.gg-gig-card[data-costume] .gg-gig-title { font-size:clamp(14px,1.1vw,18px) }
.gg-gig-card[data-costume] .gg-gig-task { font-family:inherit; font-weight:900; line-height:1.2 }
.gg-gig-card[data-costume] .gg-gig-detail { white-space:pre-line; color:#ffdf85; line-height:1.35 }
.gg-gig-card[data-guide-face]{
  display:grid;grid-template-columns:auto minmax(0,1fr);grid-template-rows:auto auto;
  align-items:center;align-content:center;gap:8px 12px;height:auto;min-height:0;padding:12px 14px;
  border:2px solid transparent;border-radius:8px;
  background:url('${statFrame}') center/100% 100% no-repeat border-box;color:#fff5db;text-shadow:none}
@media(min-width:1101px){.gg-gig-card[data-guide-face]{height:clamp(132px,10vw,166px)}}
.gg-gig-card[data-guide-face]::before{
  content:"";display:block;position:static;inset:auto;width:clamp(28px,3.1vw,45px);aspect-ratio:1;
  background:var(--gg-mapPin) center/contain no-repeat;filter:none}
.gg-gig-card[data-guide-face="find"]::before{background-image:var(--gg-goatBilly);filter:sepia(.8) saturate(1.7)}
.gg-gig-card[data-guide-face] .gg-gig-header{display:none}
.gg-gig-card[data-guide-face] .gg-gig-paper{
  position:static;min-height:0;display:grid;gap:3px;padding:0;color:#fff5db}
.gg-gig-card[data-guide-face] .gg-gig-title{font-size:clamp(9px,.75vw,12px)!important;color:#ffdd8a;letter-spacing:.7px}
.gg-gig-card[data-guide-face] .gg-gig-task{font:bold clamp(15px,1.5vw,23px)/1.06 Georgia,serif!important}
.gg-gig-card[data-guide-face] .gg-gig-detail{font-size:clamp(10px,.91vw,14px)!important;color:#edddfc}
.gg-gig-card[data-guide-face] .gg-gig-footer{position:static;grid-column:1/-1;
  margin:0;padding:5px 0 0;height:auto;min-height:0;border:0;
  color:#f2dfb8;background:transparent;font-size:clamp(8px,.75vw,11px)!important}
@media(max-width:700px){
  .gg-gig-card[data-guide-face]{grid-template-columns:1fr;gap:4px;padding:6px 8px}
  .gg-gig-card[data-guide-face]::before{display:none}
}
@media(prefers-reduced-motion:no-preference){
  .gg-gig-card[data-guide-face="find"]{animation:gg-find-in .28s ease-out}
  @keyframes gg-find-in{from{transform:translateY(5px);border-color:#fff3be}to{transform:translateY(0)}}
}
`;

/** Sampled from renderer.info after a submitted frame (renderMs is CPU submit time). */
export interface FramePerformance {
  fps: number;
  frameMs: number;
  physicsMs: number;
  renderMs: number;
  drawCalls: number;
  triangles: number;
  triangleBudget: number;
  nearDetailScale: number;
  textures: number;
  pixelRatio: number;
  playerRig?: string;
}

import toyIcons from './assets/toybox.webp?url';
import { toyIconBackground } from './ToyIcons';

const CART_HUD_CSS = `
.gg-form-story{position:absolute;top:6.4%;left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:12px;width:clamp(400px,36vw,570px);background:url('${statFrame}') center/100% 100% no-repeat;padding:12px 24px 12px 16px;color:#fff4db;font-size:clamp(13px,1.04vw,18px);line-height:1.23;filter:drop-shadow(0 4px 3px #30163677)}
.gg-form-story img{width:clamp(56px,4.7vw,78px);aspect-ratio:1;border-radius:50%;background:#ffd45b;border:3px solid #ffac39}
.gg-form-story b{display:block;font-size:1.25em;line-height:1.25;color:#ffdf68}
.gg-form-story span{font-weight:750}
.gg-cart-dash{display:none}
.gg-mail-course{position:absolute;top:3%;left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:12px;background:url('${statFrame}') center/100% 100% no-repeat;padding:15px 29px;color:#fff5db;font-size:clamp(16px,1.25vw,23px);font-weight:850;filter:drop-shadow(0 4px 3px #30163677)}
.gg-mail-course[hidden]{display:none}
.gg-mail-course b{font-size:2em;color:#ffda5b;line-height:1}
.gg-mail-course strong{display:block;color:#ffda75}
.gg-mail-course[data-lock] strong{color:#85ffcd}
.gg-driving-cart .gg-meter,.gg-driving-cart .gg-combo,.gg-driving-cart:not([data-job]) .gg-gig-card,.gg-driving-cart .gg-stamina,.gg-driving-cart .gg-hotbar{display:none}
/* An island job has only three short lines, so they fill the card. */
@media(min-width:1101px){
 .gg-gig-card[data-job] .gg-gig-paper{left:10%;right:9%;top:46%;bottom:23%;justify-content:center}
 .gg-gig-card[data-job] .gg-gig-title{font-size:clamp(12px,.9vw,15px)}
 .gg-gig-card[data-job] .gg-gig-task{font-size:clamp(16px,1.28vw,21px);line-height:1.08;text-wrap:balance}
 .gg-gig-card[data-job] .gg-gig-detail{font-size:clamp(14px,1.1vw,18px);font-weight:900;color:#6d3a8f}
}
/* The map shrinks on the road, so the job card moves up under it. */
@media(min-width:1101px){.gg-driving-cart[data-job] .gg-gig-card{top:clamp(172px,14.4vw,232px)}}
.gg-driving-cart .gg-map-panel{width:clamp(132px,12vw,190px);height:auto;aspect-ratio:311/337}
.gg-driving-cart .gg-cart-dash{position:absolute;left:max(16px,env(safe-area-inset-left));bottom:max(16px,env(safe-area-inset-bottom));display:grid;grid-template-columns:auto minmax(0,1fr);gap:2px 16px;align-items:center;min-width:clamp(300px,24vw,420px);max-width:min(560px,calc(100% - 32px));box-sizing:border-box;padding:6px 22px 8px;border:22px solid transparent;border-image:var(--gg-promptPill) 46 fill/22px stretch;color:#5a352c;text-shadow:none;filter:drop-shadow(0 5px 2px #281b4890);font-family:inherit;font-weight:900}
.gg-cart-speed{display:flex;align-items:baseline;gap:5px;font-variant-numeric:tabular-nums}
.gg-cart-speed b{font-size:clamp(30px,2.6vw,44px);font-weight:900;line-height:1;color:#6d3a8f;text-shadow:0 2px 0 #f7d06a}
.gg-cart-speed small{font-size:clamp(12px,.9vw,15px);font-weight:900;color:#7b4b35}
.gg-cart-load{font-size:clamp(15px,1.15vw,20px);line-height:1.15;color:#4e2f45;text-transform:uppercase;letter-spacing:.02em}
.gg-cart-keys{grid-column:1/-1;margin-top:3px;padding-top:4px;border-top:2px solid #d9a35b80;color:#6b4532;font-size:clamp(12px,.85vw,15px);letter-spacing:.02em;font-weight:800}
`;

export class GameHud {
  private readonly root = document.createElement('div');
  private readonly styles = document.createElement('style');
  private readonly receipt: HTMLElement;
  private readonly story:HTMLElement;
  private readonly storyHeading:HTMLElement;
  private readonly storyText:HTMLElement;
  private readonly fill: HTMLElement;
  private readonly meterText: HTMLElement;
  private readonly stages: HTMLElement[];
  private readonly stageLabels: HTMLElement[];
  private readonly comboTitle: HTMLElement;
  private readonly comboCount: HTMLElement;
  private readonly comboInfo: HTMLElement;
  private readonly score: HTMLElement;
  private readonly scorePanel: HTMLElement;
  private readonly partyScoreboard: HTMLElement;
  private readonly partyTitle: HTMLElement;
  private readonly partyClock: HTMLElement;
  private readonly partyClockLabel: HTMLElement;
  private readonly partyMetrics: HTMLElement;
  private readonly partyGoal: HTMLElement;
  private readonly partyStatus: HTMLElement;
  private partyHudKey: string | null = null;
  private readonly place: HTMLElement;
  private readonly mapCanvas: SVGElement;
  private playerArrow: SVGElement | null = null;
  private mapSceneryClearance: SVGElement | null = null;
  private mapObjectives: SVGGElement | null = null;
  private mapWaypoint: SVGElement | null = null;
  private missionMarks: MapMarks | null = null;
  private mapOrigin: { x: number; z: number } | null = null;
  private mapZone = '';
  private mapScale = MAP_SCALE;
  private hayMapMarker: SVGGElement | null = null;
  private festivalMapMarker: SVGGElement | null = null;
  private readonly stamina: HTMLElement;
  private readonly staminaNumber: HTMLElement;
  private readonly staminaLabel: HTMLElement;
  private readonly charge: HTMLElement;
  private readonly mode: HTMLElement;
  private readonly buildStatus: HTMLElement;
  private readonly buildPlacement: HTMLElement;
  private readonly toyInfo: HTMLElement;
  private readonly toyName: HTMLElement;
  private readonly toyState: HTMLElement;
  private readonly toyHint: HTMLElement;
  private readonly toyIcon: HTMLElement;
  private readonly gasDial: HTMLMeterElement;
  private buildControlsKey = '';
  private readonly slots: HTMLElement[];
  private readonly buildKeys: HTMLElement[];
  private readonly quantities: Array<HTMLElement | null>;
  private readonly supplies: Record<'hay' | 'wood' | 'scrap', HTMLElement>;
  private readonly stageElements: HTMLElement[];
  private readonly hint: HTMLElement;
  private readonly hintKey: HTMLElement;
  private readonly hintCopy: HTMLElement;
  private inputDevice: InputDevice = 'keyboard-mouse';
  private readonly debug: HTMLElement;
  private readonly wallet: HTMLElement;
  private readonly cartSpeed:HTMLElement;
  private readonly cartLoad:HTMLElement;
  private readonly cartKeys:HTMLElement;
  private readonly course:HTMLElement;
  private readonly gigHeader: HTMLElement;
  private readonly gigCard: HTMLElement;
  private readonly discoveryStatus: HTMLElement;
  private readonly gigCheckbox: HTMLElement;
  private readonly gigTitle: HTMLElement;
  private readonly gigTask: HTMLElement;
  private readonly gigDetail: HTMLElement;
  private readonly board: HTMLElement;
  private readonly boardKey: HTMLElement;
  private readonly boardCopy: HTMLElement;
  private readonly hotbar: HTMLElement;

  constructor(host: HTMLElement) {
    this.styles.textContent = CSS + CART_HUD_CSS + '\n.gg-ui{' + hudSpriteVariables() + '}';
    document.head.appendChild(this.styles);
    this.root.className = 'gg-ui';
    this.root.setAttribute('role', 'group');
    this.root.setAttribute('aria-label', 'Gigga-Goat game HUD');
    const stages = ['Kid', 'Billy', 'Big', 'GIGGA'] as const;
    const stageHtml = stages.map(name =>
      '<span class="gg-meter-stage" data-stage="' + name + '">' +
      goatArtwork(name) + '</span>').join('');
    const stageLabels = stages.map(name =>
      '<span data-stage-label="' + name + '">' + name.toUpperCase() + '</span>').join('');

    const hotbar = HUD_PIECES.map(piece =>
      '<div class="gg-slot" data-sprite="' + HUD_SPRITES.hotbarSlot +
      '" data-sprite-selected="' + HUD_SPRITES.hotbarSlotSelected +
      '" data-slot="' + piece.type + '" title="' + piece.label + '">' +
      '<span class="gg-slot-key" data-build-key data-sprite="' + HUD_SPRITES.keyBadge + '">' +
      piece.key + '</span>' + buildArtwork(piece.type) +
      '<span class="gg-slot-name">' + piece.label + '</span>' +
      '<span class="gg-slot-count" data-quantity>×0</span></div>').join('');
    this.root.innerHTML =
      '<section class="gg-meter" data-sprite="' + HUD_SPRITES.sizeMeterFrame +
      '" aria-label="Gigga size meter">' +
      '<div class="gg-meter-label">GIGGA SIZE METER</div>' +
      '<div class="gg-meter-icons">' + stageHtml + '</div>' +
      '<div class="gg-meter-track"><div class="gg-meter-fill" data-fill></div>' +
      '</div>' +
      '<div class="gg-meter-stage-labels">' + stageLabels + '</div>' +
      '<div class="gg-meter-caption"><b data-meter>0 / 100</b></div></section>' +
      '<section class="gg-combo" data-sprite="' + HUD_SPRITES.scoreStarburst +
      '" data-score-panel aria-label="Chaos combo and score">' +
      '<div class="gg-combo-title" data-combo-title></div>' +
      '<div class="gg-combo-count" data-combo-count></div>' +
      '<div class="gg-current-score"><span class="gg-score-caption" data-combo-info>STYLE SCORE</span>' +
      '<div class="gg-score-ribbon"><strong class="gg-score" data-score>0</strong></div></div>' +
      '<div class="gg-party-scoreboard" data-party-scoreboard hidden>' +
      '<div class="gg-party-head"><strong class="gg-party-title" data-party-title></strong>' +
      '<div class="gg-party-clock"><span class="gg-party-clock-label" data-party-clock-label></span>' +
      '<strong class="gg-party-clock-time" data-party-clock></strong></div></div>' +
      '<div class="gg-party-metrics" data-party-metrics></div>' +
      '<strong class="gg-party-goal" data-party-goal></strong>' +
      '<span class="gg-party-status" data-party-status hidden></span></div></section>' +
      '<section class="gg-map-panel" data-sprite="' + HUD_SPRITES.minimapRing +
      '" aria-label="Island minimap">' +
      '<div class="gg-map-frame"><svg data-map viewBox="0 0 280 280" aria-hidden="true"></svg></div>' +
      '<div class="gg-map-skin" aria-hidden="true"></div>' +
      '<div class="gg-map-north" aria-label="North">' +
      hudSpriteImage(HUD_SPRITES.compassN, 'gg-compass') + '</div>' +
      '<div class="gg-map-location"><strong data-place>HOOFINGTON</strong></div></section>' +
      '<section class="gg-mail-course" data-course hidden><b>➤</b><div><strong></strong><span></span></div></section>' +
      '<section class="gg-cart-dash" aria-label="Driving instruments"><span class="gg-cart-speed"><b data-cart-speed></b><small>km/h</small></span>' +
      '<strong class="gg-cart-load" data-cart-load></strong><span class="gg-cart-keys" data-cart-keys></span></section>' +
      '<section class="gg-gig-card" data-sprite="' + HUD_SPRITES.gigCard +
      '" data-gig-card aria-label="Current gig">' +
      '<div class="gg-gig-header" data-gig-header>CURRENT GIG</div>' +
      '<span class="gg-gig-checkbox" data-gig-checkbox aria-hidden="true" hidden></span>' +
      '<div class="gg-gig-paper"><h2 class="gg-gig-title" data-gig-title>YOUR NEXT GIG</h2>' +
      '<p class="gg-gig-task" data-gig-task></p>' +
      '<small class="gg-gig-detail" data-gig-detail></small></div>' +
      '<div class="gg-gig-footer"><span class="gg-gig-wallet">' +
      hudSpriteImage(HUD_SPRITES.cudCoin, 'gg-coin') +
      '<span data-wallet>0 CUD COINS</span></span><span data-mode>FREE ROAM</span></div></section>' +
      '<section class="gg-stamina" data-sprite="' + HUD_SPRITES.staminaRing +
      '" data-stamina aria-label="Stamina">' +
      '<div class="gg-stamina-progress" aria-hidden="true"></div>' +
      '<div class="gg-stamina-inner">' +
      hudSpriteImage(HUD_SPRITES.staminaHooves, 'gg-hoof') +
      '<strong class="gg-stamina-label" data-stamina-label>STAMINA</strong>' +
      '<span class="gg-stamina-value" data-stamina-number>100 / 100</span></div></section>' +
      '<section class="gg-hotbar" data-sprite="' + HUD_SPRITES.hotbarTray +
      '" data-hotbar data-active="false" aria-label="Hay-Build hotbar">' +
      '<div class="gg-build-controls"><span data-build-status>B · BUILD</span>' +
      '<span class="gg-toy-info" data-toy-info hidden><i data-toy-icon></i><span><b data-toy-name></b><small data-toy-state></small><meter data-gas-dial min="0" max="100" aria-label="Fart pressure"></meter></span></span>' +
      '<small class="gg-toy-hint" data-toy-hint hidden></small>' +
      '<strong class="gg-build-placement" data-build-placement hidden></strong></div>' +
      '<div class="gg-hotbar-header">HAY-BUILD</div>' +
      '<div class="gg-hotbar-slots">' + hotbar +
      '<div class="gg-supply" aria-label="Supplies inventory">' +
      '<strong class="gg-supply-title">SUPPLIES</strong><div class="gg-supply-amounts">' +
      '<span>HAY</span><b data-supply-hay>0</b><span>WOOD</span><b data-supply-wood>0</b>' +
      '<span>SCRAP</span><b data-supply-scrap>0</b></div></div></div>' +
      '<div class="gg-hotbar-charge"><div data-charge></div></div></section>' +
      '<div class="gg-prompts"><div class="gg-board-hint" data-sprite="' + HUD_SPRITES.promptPill +
      '" data-board-hint hidden><span class="gg-prompt-key" data-board-key data-sprite="' +
      HUD_SPRITES.keyBadge + '">E</span><span class="gg-prompt-copy" data-board-copy>GOAT GIGS</span></div>' +
      '<div class="gg-hint" data-sprite="' + HUD_SPRITES.promptPill +
      '" data-hint><span class="gg-prompt-key gg-prompt-mouse" data-hint-key data-sprite="' +
      HUD_SPRITES.keyBadge + '" aria-hidden="true"></span>' +
      '<span class="gg-prompt-copy" data-hint-copy>MOUSE / IJKL LOOK · C CAPTURE MOUSE</span></div></div>' +
      '<section class="gg-form-story" data-story role="status" hidden><img alt="" src="'+romanPortrait+'"><div><b data-story-title></b><span data-story-text></span></div></section>'+
      '<div class="gg-keepsake-receipt" data-keepsake-receipt role="status" hidden></div>' +
      '<div class="gg-discovery-status" role="status" data-discovery-status></div>' +
      '<div class="gg-debug" data-debug hidden></div>';
    host.appendChild(this.root);
    const get = (name: string): HTMLElement => {
      const element = this.root.querySelector<HTMLElement>('[data-' + name + ']');
      if (!element) throw new Error('HUD element missing: ' + name);
      return element;
    };
    this.story=get('story');this.storyHeading=get('story-title');this.storyText=get('story-text');
    this.receipt = get('keepsake-receipt');
    this.fill = get('fill'); this.meterText = get('meter');
    this.discoveryStatus = get('discovery-status');
    this.stages = Array.from(this.root.querySelectorAll<HTMLElement>('[data-stage]'));
    this.stageLabels = Array.from(this.root.querySelectorAll<HTMLElement>('[data-stage-label]'));
    this.stageElements = this.stages.concat(this.stageLabels);
    this.comboTitle = get('combo-title'); this.comboCount = get('combo-count');
    this.comboInfo = get('combo-info'); this.score = get('score');
    this.scorePanel = get('score-panel'); this.partyScoreboard = get('party-scoreboard');
    this.partyTitle = get('party-title'); this.partyClock = get('party-clock');
    this.partyClockLabel = get('party-clock-label'); this.partyMetrics = get('party-metrics');
    this.partyGoal = get('party-goal'); this.partyStatus = get('party-status');
    this.place = get('place');
    const map = this.root.querySelector<SVGElement>('[data-map]');
    if (!map) throw new Error('HUD minimap missing');
    this.mapCanvas = map;
    this.stamina = get('stamina'); this.staminaNumber = get('stamina-number');
    this.staminaLabel = get('stamina-label');
    this.charge = get('charge'); this.mode = get('mode');
    this.toyInfo = get('toy-info'); this.toyName = get('toy-name');
    this.toyState = get('toy-state'); this.toyHint = get('toy-hint'); this.toyIcon = get('toy-icon');
    this.gasDial = get('gas-dial') as HTMLMeterElement;
    this.buildStatus = get('build-status'); this.buildPlacement = get('build-placement');
    this.slots = Array.from(this.root.querySelectorAll<HTMLElement>('[data-slot]'));
    this.buildKeys = Array.from(this.root.querySelectorAll<HTMLElement>('[data-build-key]'));
    this.quantities = this.slots.map(element => element.querySelector<HTMLElement>('[data-quantity]'));
    this.supplies = {
      hay: get('supply-hay'), wood: get('supply-wood'), scrap: get('supply-scrap'),
    };
    this.hint = get('hint'); this.hintKey = get('hint-key'); this.hintCopy = get('hint-copy');
    this.debug = get('debug'); this.wallet = get('wallet');
    this.gigHeader = get('gig-header');
    this.cartSpeed=get('cart-speed');this.cartLoad=get('cart-load');this.cartKeys=get('cart-keys');
    this.course=get('course');
    this.gigCard = get('gig-card'); this.gigCheckbox = get('gig-checkbox');
    this.gigTitle = get('gig-title'); this.gigTask = get('gig-task');
    this.gigDetail = get('gig-detail'); this.board = get('board-hint'); this.boardKey = get('board-key'); this.boardCopy = get('board-copy');
    this.hotbar = get('hotbar');
  }

  private updateMap(game: Game, location: string, hayHaul: HayHaulGuidance | null,
    tideTarget?: Vec3, costumeTarget?: Vec3): void {
    const position = game.goat.torso.translation();
    const site = game.island.pois.find(poi => poi.name.toUpperCase() === location);
    // In the air the street-level map shows only sea: zoom out so the island stays in view.
    const ride = game.travel?.active;
    const scale = ride === 'plane' ? MAP_SCALE * .3 : ride === 'balloon' ? MAP_SCALE * .45 : MAP_SCALE;
    const reach = 96 * MAP_SCALE / scale;
    const zone = scale === MAP_SCALE ? site?.id ?? 'open-island' : 'air';
    if (!this.mapOrigin || this.mapZone !== zone || this.mapScale !== scale ||
      Math.hypot(position.x - this.mapOrigin.x, position.z - this.mapOrigin.z) > reach) {
      this.mapOrigin = site && zone !== 'air' ? { x: site.center.x, z: site.center.z } :
        { x: position.x, z: position.z };
      // When far from a site's centre, follow the goat rather than clipping the marker.
      if (Math.hypot(position.x - this.mapOrigin.x, position.z - this.mapOrigin.z) > reach) {
        this.mapOrigin = { x: position.x, z: position.z };
      }
      this.mapZone = zone;
      this.mapScale = scale;
      this.mapCanvas.innerHTML = renderHudMinimap(game.island, this.mapOrigin, scale,
        game.playgrounds?.sites.map(site => site.position) ?? []);
      this.hayMapMarker = null;
      this.festivalMapMarker = null;
      this.missionMarks = null;
      this.playerArrow = this.mapCanvas.querySelector('[data-player]');
      this.mapSceneryClearance = this.mapCanvas.querySelector('[data-map-player-clearance]');
      this.mapObjectives = this.mapCanvas.querySelector('[data-map-objectives]');
      this.mapWaypoint = this.mapObjectives?.querySelector('[data-map-waypoint]') ?? null;
    }
    const point = projectHudMap(position, this.mapOrigin, this.mapScale);
    const degrees = game.goat.locomotion.heading * 180 / Math.PI;
    const translate = 'translate(' + point.x.toFixed(1) + ' ' + point.y.toFixed(1) + ')';
    this.playerArrow?.setAttribute('transform', translate + ' rotate(' + degrees.toFixed(0) + ')');
    if (this.mapSceneryClearance && this.mapSceneryClearance.getAttribute('transform') !== translate) {
      this.mapSceneryClearance.setAttribute('transform', translate);
    }
    const match = game.party.match;
    if (this.mapObjectives && game.missions) {
      const origin = this.mapOrigin, layer = this.missionMarks ??= new MapMarks(this.mapObjectives);
      layer.draw(match || !game.travelAvailable ? [] : marksFor(game, position, at => projectHudMap(at, origin, this.mapScale)));
    }
    if (this.mapWaypoint) {
      const destination = costumeTarget ? {position:costumeTarget} : game.exploring && game.exploration.destination;
      this.mapWaypoint.setAttribute('visibility', destination ? 'visible' : 'hidden');
      if (destination) {
        const { x, y } = gigMapPoint(destination.position, this.mapOrigin, this.mapScale);
        this.mapWaypoint.setAttribute('transform', 'translate(' + x.toFixed(1) + ' ' + y.toFixed(1) + ')');
      }
    }
    this.updateHayMap(match ? hayHeistGuidance(match, position, 'player') : hayHaul, point);
    const mail = game.sleigh?.flying ? game.sleigh : undefined;
    const festivalTarget = mail ? mail.target : !costumeTarget && game.winterlightAvailable ? game.jamboree?.guide ?? game.wonders?.guide ?? game.winterlight?.destination(position) : undefined;
    if (festivalTarget && this.mapObjectives) {
      if (!this.festivalMapMarker) {
        this.festivalMapMarker = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        this.festivalMapMarker.setAttribute('data-map-winterlight', '');
        this.festivalMapMarker.innerHTML = '<title>Winterlight quest destination</title>' +
          '<circle r="7.2" fill="#4e315f" stroke="#ffe3a0" stroke-width="1.6"/>' +
          '<path d="M0-4.7v9.4M-4-2.35l8 4.7M-4 2.35l8-4.7" stroke="#b8f5f2" stroke-width="1.5" stroke-linecap="round"/>';
        this.mapObjectives.appendChild(this.festivalMapMarker);
      }
      const destination = separateMapObjective(gigMapPoint(festivalTarget.position, this.mapOrigin, this.mapScale), point);
      this.festivalMapMarker.setAttribute('transform', `translate(${destination.x.toFixed(1)} ${destination.y.toFixed(1)})`);
      this.festivalMapMarker.setAttribute('visibility', 'visible');
    } else this.festivalMapMarker?.setAttribute('visibility', 'hidden');
    const run = game.gigs.active;
    const contractTarget = !match && run?.status === 'running' && run.objective.kind === 'summit'
      ? run.objective.next : undefined;
    const postalTarget = game.travelAvailable ? game.post?.target?.position : undefined;
    const trial = game.travel?.trials?.active;
    const berth = trial?.id === 'boat' && trial.stage === 2 ? game.travel.craft.boat.home : undefined;
    const target = match?.mode === 'rising-tide' && match.phase !== 'results' ? tideTarget : contractTarget ?? berth ?? postalTarget;
    const flag = this.mapObjectives?.querySelector('[data-map-climb-target]');
    if (flag) {
      flag.setAttribute('visibility', target ? 'visible' : 'hidden');
      if (target) {
        const { x, y } = gigMapPoint(target, this.mapOrigin, this.mapScale);
        flag.setAttribute('transform', 'translate(' + x.toFixed(1) + ' ' + y.toFixed(1) + ')');
      }
    }
  }

  private updateHayMap(target: HayMapGuidance | null,
    player: ReturnType<typeof projectHudMap>): void {
    const marker = this.hayMapMarker;
    const kind = marker?.dataset.hayHeistMarker ?? marker?.dataset.hayHaulMarker;
    if (marker && (kind !== target?.kind || marker.dataset.team !== target?.teamId)) {
      marker.remove();
      this.hayMapMarker = null;
    }
    if (!target || !this.mapOrigin || !this.mapObjectives) return;
    if (!this.hayMapMarker) {
      this.hayMapMarker = createHayMapMarker(target);
      this.mapObjectives.append(this.hayMapMarker);
    }
    const anchor = gigMapPoint(target.position, this.mapOrigin, this.mapScale);
    const badge = separateMapObjective(anchor, player);
    const leader = this.hayMapMarker.querySelector('line');
    leader?.setAttribute('x2', (anchor.x - badge.x).toFixed(1));
    leader?.setAttribute('y2', (anchor.y - badge.y).toFixed(1));
    this.hayMapMarker.setAttribute('transform', 'translate(' + badge.x.toFixed(1) + ' ' +
      badge.y.toFixed(1) + ')');
  }

  private updatePartyScoreboard(game: Game): void {
    const match = game.party.match;
    if (!match) {
      if (this.partyHudKey !== null) {
        this.partyHudKey = null;
        delete this.scorePanel.dataset.partyActive;
        this.scorePanel.setAttribute('aria-label', 'Chaos combo and score');
        this.partyScoreboard.hidden = true;
      }
      return;
    }

    const state = derivePartyHudState(match.toJSON(), game.island.tideLevels, 'player');
    const title = game.party.title;
    const key = JSON.stringify([title, state]);
    if (key === this.partyHudKey) return;
    if (this.partyHudKey === null || this.partyTitle.textContent !== title) {
      this.scorePanel.dataset.partyActive = 'true';
      this.scorePanel.setAttribute('aria-label', title + ' scoreboard');
      this.partyTitle.textContent = title;
      this.partyScoreboard.hidden = false;
    }
    this.partyHudKey = key;
    this.partyClockLabel.textContent = state.clockLabel;
    this.partyClock.textContent = state.clock;
    this.partyGoal.textContent = state.goal;
    this.partyStatus.textContent = state.status;
    this.partyStatus.hidden = !state.status;
    this.partyStatus.dataset.urgent = String(state.urgent);
    this.partyMetrics.replaceChildren(...state.metrics.map(metric => {
      const item = document.createElement('div');
      item.className = 'gg-party-metric';
      if (metric.ownTeam) item.dataset.own = 'true';
      const label = document.createElement('span');
      label.className = 'gg-party-metric-label';
      label.textContent = metric.label;
      const value = document.createElement('strong');
      value.className = 'gg-party-metric-value';
      value.textContent = metric.value;
      item.append(label, value);
      return item;
    }));
  }


  update(game: Game, fps: number, stepMilliseconds: number, debugVisible: boolean,
    pointerLocked: boolean, perf?: FramePerformance, hayHaul: HayHaulGuidance | null = null,
    device: InputDevice = 'keyboard-mouse', pointerLockUnavailable = false, tideTarget?: Vec3,
    lookHintNeeded = true, cameraYaw = 0): void {
    const rules = game.rules;
    const toys = game.toys;
    this.toyInfo.hidden = !toys?.available || game.buildMode || !!game.travel?.active;
    this.toyHint.hidden = this.toyInfo.hidden || game.physics.time >= toys.messageUntil;
    if (!this.toyInfo.hidden) {
      const pad = device === 'gamepad';
      this.gasDial.hidden = toys.selected.id !== 'gas';
      if (!this.gasDial.hidden) this.gasDial.value = toys.gas;
      this.toyName.textContent = toys.selected.name + ' · ' + toys.status();
      this.toyState.textContent = pad ? '↑ USE   ↔ SWAP' : 'X USE   V SWAP   T TOYS';
      if (this.toyIcon.dataset.toy !== toys.selected.id) {
        this.toyIcon.dataset.toy = toys.selected.id;
        this.toyIcon.style.background = toyIconBackground(toys.index);
      }
      if (!this.toyHint.hidden) this.toyHint.textContent = toys.message;
    }
    const inventory = rules.inventory.all;
    const activeGig = game.gigs.active;
    const run = activeGig?.status === 'running' ? activeGig : game.pendingGigResult;
    // Enter a little inside the interaction radius to avoid blinking at its edge.
    const wonderPrompt = game.wonderPrompt;
    const festivalStation = game.atWinterlightStation || !!wonderPrompt;
    const bleatAtCounter = game.atPostalStop || game.atRecordCounter || game.atPlayground || festivalStation;
    const ride = game.travel?.active;
    this.hotbar.hidden = !!ride;
    const mailbox = !bleatAtCounter && game.atMailbox;
    const boardInRange = !game.costumeTrial && !game.prizes?.booth && !ride && !mailbox && !bleatAtCounter && game.gigs.nearBoard(this.board.hidden ? 8.75 : 9) !== null;
    const carryStamina = carryStaminaForHud(game.party.match, 'player');
    const stackLiftCue = game.gigs.stackLiftCue;
    const stackLiftPrompt = stackLiftCue === 'ready' ?
      (device === 'gamepad' ? 'Press right stick to lift' : 'R · Lift crate') :
      stackLiftCue === 'moving' ? 'Lifting crate' :
        stackLiftCue === 'clear' ? 'Step clear of the pad' : undefined;
    const station=!ride && !mailbox && !bleatAtCounter && game.travelAvailable ? game.travel.station(game.goat.torso.translation()) : null;
    const instruments = ride ? game.travel.instruments() : '';
    const route = ride ? game.travel.trials?.message(instruments) ?? { title: RIDES[ride].name,
      task: game.travel.controls(device === 'gamepad', game.physics.time), detail: instruments } : undefined;
    const cart=game.cart?.ridden ? game.cart : undefined;
    const mail=game.sleigh?.flying ? game.sleigh : undefined;
    const midway=ride && isMidway(ride) ? ride : undefined;
    this.root.classList.toggle('gg-driving-cart',!!cart || !!midway || !!mail);
    this.course.hidden = !mail;
    if (mail) {
      const pad = device==='gamepad';
      this.course.toggleAttribute('data-lock',mail.locked);
      this.course.querySelector('b')!.style.transform = 'rotate('+(mail.turn-Math.PI/2)+'rad)';
      this.course.querySelector('strong')!.textContent = mail.shot?.hit ? 'Present away!' :
        mail.burst && mail.burst.age<.6 ? (mail.burst.ice ? 'Ice cracked!' : 'Nice work!') :
        mail.locked ? (pad ? 'RT' : 'Space')+(mail.iced ? ' · Blast the ice!' : ' · Fire a present!') :
        mail.ring ? 'Fly through the wreath' : 'Follow the star';
      this.course.querySelector('span')!.textContent = mail.target.name+' · '+Math.round(mail.range)+' m';
      this.cartSpeed.textContent = String(Math.round(Math.abs(mail.speed)*3.6));
      this.cartLoad.textContent = mail.flight.title+' · '+mail.stop+' / '+mail.flight.stops.length;
      this.cartKeys.textContent = (pad ? 'Stick drive · RB boost' : 'WASD drive · Shift boost') +
        (mail.ring ? '' : pad ? ' · RT fire' : ' · Space fire') + (pad ? ' · X park' : ' · E park');
    } else if (midway) {
      const [reading,status]=instruments.split(' · ');
      const speed=reading?.split(' ')[0]??'0';
      const load=[RIDES[midway].name,status].filter(Boolean).join(' · ');
      const keys=game.travel.controls(device==='gamepad',game.physics.time)+' · '+(device==='gamepad'?'X':'E')+' exit';
      if(this.cartSpeed.textContent!==speed)this.cartSpeed.textContent=speed;
      if(this.cartLoad.textContent!==load)this.cartLoad.textContent=load;
      if(this.cartKeys.textContent!==keys)this.cartKeys.textContent=keys;
    } else if (cart) {
      const speed=String(Math.round(cart.speed*3.6));
      const load=cart.result || cart.cargoLabel;
      const keys=device==='gamepad' ? 'Stick drive   ·   LB load   ·   L3 toss   ·   A bail   ·   B retry   ·   X exit' :
        'WASD drive   ·   R load   ·   F toss   ·   Space bail   ·   Q retry   ·   E exit';
      if(this.cartSpeed.textContent!==speed)this.cartSpeed.textContent=speed;
      if(this.cartLoad.textContent!==load)this.cartLoad.textContent=load;
      if(this.cartKeys.textContent!==keys)this.cartKeys.textContent=keys;
    }
    const pad=device==='gamepad';
    // A job keeps its card on the road. The dash already says how to drive.
    const job = (midway || cart) && !mail && game.missions?.active ? game.happeningMessage : undefined, onJob = job?.source === 'mission' ? job : undefined;
    if (!!onJob !== this.root.hasAttribute('data-job')) this.root.toggleAttribute('data-job', !!onJob);
    const messageCard: HappeningMessage | undefined = onJob ?? route ?? game.happeningMessage;
    const costume = messageCard?.source === 'costume';
    const happening = costume ? {
      ...messageCard,
      task: messageCard.task.replace(/\bLick\b/g,pad?'LB':'right mouse').replace(/\bJump\b/g,pad?'A':'Space')
        .replace(/\b(Bleat|Interact)\b/g,pad?'X':'E').replace(/\bSprint\b/g,pad?'RB':'Shift'),
    } : messageCard;
    const receipt=!game.party.match && game.keepsakes?.notice(game.physics.time);
    const hiccup=pad?'D-pad down':'H';
    const age=game.physics.time-game.formChangedAt;
    const intro=game.form && game.physics.time<9 && !game.party.match && !run && !ride && !game.buildMode;
    const loading=game.physics.time<game.formUnavailableUntil;
    const title=loading ? 'One second!' : age<4 ? game.form==='roman' ? 'HIC! Roman’s Runway Leap' :
      'BAA! Goat’s Ram Rush' : 'Roman’s magic hiccups';
    const message=loading ? 'Roman is still getting dressed. Try again in a moment!' :
      age<4 ? game.form==='roman' ?
        'Run with '+(pad?'RB and tap A':'Shift and tap Space')+' to leap higher. '+(pad?'X':'E')+' whistles!' :
        'Hold '+(pad?'RB and release RT':'Shift and release left mouse')+' to dash forward and send crates flying!' :
      intro && !Number.isFinite(age) ? 'I blew the goat whistle backwards. Now I have hooves! Press '+hiccup+' to hiccup me back.' : '';
    this.story.hidden=!!mail || !message || !!receipt || !!game.party.match || rules.style.combo.count>1;
    if(this.storyHeading.textContent!==title)this.storyHeading.textContent=title;
    if(this.storyText.textContent!==message)this.storyText.textContent=message;
    const announcement=receipt ? receipt.title+' · '+receipt.detail+
      (receipt.task==='Costume won' ? (pad?'  Pause → Gear':'  O · Wardrobe') : '') : '';
    this.receipt.hidden=!announcement;
    if(this.receipt.textContent!==announcement)this.receipt.textContent=announcement;
    const postal = happening?.source === 'island-post';
    const state = deriveHudState({
      tier: rules.style.tier, meter: rules.style.meter, score: rules.style.score,
      combo: rules.style.combo, stamina: carryStamina ?? rules.abilities.stamina,
      headbuttCharge: rules.abilities.headbuttCharge,
      inventory, buildMode: game.buildMode,
      buildPiece: game.buildPiece, ragdoll: game.goat.isRagdoll,
      location: game.location, coins: rules.wallet.coins, boardInRange,
      happening,
      partyTitle: game.party.match ? game.party.title : undefined,
      gig: run && (!happening || run.status === 'running' || game.pendingGigResult) ? {
        title: run.setup.info.title, status: run.status, objective: run.objective,
        elapsedTicks: run.elapsedTicks, maxTicks: run.setup.maxTicks,
        goldTicks: run.setup.goldTicks, silverTicks: run.setup.silverTicks,
        rating: run.rating, payout: run.payout, stackLiftPrompt,
      } : null,
    });

    // The dance card sits where the prompts usually are.
    const dancing=!!game.missions?.currentMove;
    if(dancing!==this.root.hasAttribute('data-dancing'))this.root.toggleAttribute('data-dancing',dancing);
    const human=game.form==='roman';
    if(human!==this.root.hasAttribute('data-roman')){
      this.root.toggleAttribute('data-roman',human);
      const emblem=this.stamina.querySelector('img')!;
      emblem.src=human?flyingShoe:hudSpriteUrl(HUD_SPRITES.staminaHooves);
      emblem.dataset.sprite=human?'player/flying-shoe':HUD_SPRITES.staminaHooves;
      this.story.querySelector('img')!.src=human?romanPortrait:hudSpriteUrl(HUD_SPRITES.goatKid);
    }
    this.fill.style.setProperty('--gg-growth', state.meter.toFixed(2) + '%');
    this.meterText.textContent = Math.floor(state.meter) + ' / 100';
    for (const element of this.stageElements) {
      const label = element.getAttribute('data-stage') ?? element.getAttribute('data-stage-label');
      element.classList.toggle('is-active', label === state.tier);
    }
    // A single bump (crate, fence) is not a combo yet: the starburst waits for a chain.
    const comboActive = state.comboCount > 1;
    this.scorePanel.toggleAttribute('data-combo-active', comboActive);
    this.comboTitle.textContent = state.comboTitle;
    this.comboCount.textContent = comboActive ? '×' + state.comboCount + '\nCOMBO!' : '';
    this.comboInfo.textContent = comboActive ?
      '+' + state.comboPoints + ' COMBO POINTS · STYLE SCORE' : 'STYLE SCORE';
    this.score.textContent = state.score;
    this.place.textContent = state.location;
    this.wallet.textContent = state.coins + ' CUD COINS';
    this.updateMap(game, state.location, hayHaul, tideTarget, happening?.target);

    this.stamina.style.setProperty('--gg-stamina', state.stamina.toFixed(2) + '%');
    const staminaLow = String(state.staminaLow);
    const staminaLabel = carryStamina === undefined ? 'STAMINA' : 'CARRY';
    if (staminaLow !== this.stamina.dataset.low || this.staminaLabel.textContent !== staminaLabel) {
      this.stamina.dataset.low = staminaLow;
      this.staminaLabel.textContent = staminaLabel;
      const name = carryStamina === undefined ? 'stamina' : 'carry stamina';
      this.stamina.setAttribute('aria-label', state.staminaLow ? 'Low ' + name :
        name[0]!.toUpperCase() + name.slice(1));
    }
    this.staminaNumber.textContent = Math.floor(state.stamina) + ' / 100';
    this.charge.style.width = state.headbutt.toFixed(2) + '%';
    this.mode.textContent = state.mode;
    for (let i = 0; i < state.slots.length; i++) {
      const slot = state.slots[i]!, element = this.slots[i]!;
      element.classList.toggle('is-selected', slot.selected);
      element.dataset.sprite = slot.selected ? HUD_SPRITES.hotbarSlotSelected : HUD_SPRITES.hotbarSlot;
      element.classList.toggle('is-empty', slot.available === 0);
      const count = this.quantities[i];
      if (count) count.textContent = '×' + slot.available;
      const binding = device === 'gamepad' ? PAD_BUILD_BINDINGS[slot.type].label : 'key ' + slot.key;
      element.title = slot.label + ' · ' + slot.available + ' can be built now · ' + binding;
    }
    for (const material of ['hay', 'wood', 'scrap'] as const) {
      this.supplies[material].textContent = String(inventory[material]);
    }
    const guide = game.exploring && !cart && !ride && !happening ? game.exploration : null;
    const destination = guide?.destination;
    const notice = guide?.notice && guide.notice.until > game.physics.time ? guide.notice : null;
    const guideKey = (device === 'gamepad' ? 'VIEW' : 'M') + ' · FIELD GUIDE';
    const face = notice ? 'find' : destination ? 'route' : undefined;
    this.gigCard.hidden = !!game.party.match || (happening?.source === 'wonder' && !!game.wonderRiddle) || !(face || happening || run || cart || ride);
    if (this.gigCard.dataset.guideFace !== face) {
      if (face) this.gigCard.dataset.guideFace = face;
      else delete this.gigCard.dataset.guideFace;
    }
    const header = onJob ? 'CURRENT GIG' : cart ? 'MARKET CART' : ride ? 'ISLAND TRAVEL' : postal ? 'ISLAND POST' :
      happening?.source === 'winterlight' ? 'WINTERLIGHT FESTIVAL' : happening?.source === 'wonder' ? 'WINTERLIGHT WONDERS' :
      happening?.source === 'playground' ? 'PLAYGROUND' : happening?.source === 'foreman' ? 'CRANE YARD' : happening?.source === 'town' ? 'TOWN RUMOURS' : happening?.source === 'keepsakes' ? 'KEEPSAKES' : face ? 'FIELD GUIDE' : 'CURRENT GIG';
    const cardLabel = onJob ? 'Current gig' : cart ? 'Market cart controls' : ride ? 'Travel instruments' : postal ? 'Island Post dispatch' :
      happening?.source === 'winterlight' ? 'Winterlight Festival' : happening?.source === 'wonder' ? 'Winterlight Wonders' :
      happening?.source === 'playground' ? 'Free-roam playground' : happening?.source === 'foreman' ? 'Port foreman' : happening?.source === 'town' ? 'Town rumours' : happening?.source === 'keepsakes' ? 'Keepsakes' : face ? 'Field guide' : 'Current gig';
    if (header !== this.gigHeader.textContent) this.gigHeader.textContent = header;
    // Festival hints and announcements are whole sentences: they get a second line, not an ellipsis.
    this.gigCard.toggleAttribute('data-costume',costume);
    this.gigCard.toggleAttribute('data-job',happening?.source === 'mission' || !!happening?.job);
    const festival = (costume || header === 'WINTERLIGHT FESTIVAL' || header === 'WINTERLIGHT WONDERS') && !face;
    if (festival !== (this.gigCard.dataset.festival !== undefined)) {
      if (festival) this.gigCard.dataset.festival = '';
      else delete this.gigCard.dataset.festival;
    }
    const labelText = costume ? 'Costume challenge' : cardLabel;
    if (labelText !== this.gigCard.getAttribute('aria-label')) this.gigCard.setAttribute('aria-label', labelText);
    this.gigTitle.textContent = notice?.heading ?? (destination ?
      (guide?.waypoint?.kind === 'relic' ? 'Tracked relic' : 'District waypoint') : state.gig.title);
    this.gigTask.textContent = notice?.title ?? destination?.district.name ?? hayHaul?.task ?? state.gig.task;
    this.gigDetail.textContent = costume && happening?.target ?
      state.gig.detail+'\n'+waypointBearing(game.goat.torso.translation(),happening.target,cameraYaw) : notice?.detail ?? (destination
      ? waypointBearing(game.goat.torso.translation(), destination.position, cameraYaw)
      : guide && !boardInRange ? guideKey : state.gig.detail);
    const discovery = notice ? notice.heading + '. ' + notice.title + '. ' + notice.detail :
      happening?.source === 'winterlight' || happening?.source === 'wonder' || happening?.source==='costume' ? happening.title + '. ' + happening.task + '. ' + happening.detail : '';
    if (discovery !== this.discoveryStatus.textContent) this.discoveryStatus.textContent = discovery;
    const runningGig = run?.status === 'running' && !game.party.match;
    this.gigCheckbox.hidden = !runningGig;
    this.updatePartyScoreboard(game);
    const dinner = !boardInRange && game.atDinnerCounter;
    const canStepOut = ride && game.travel.canDisembark(game.water.seaLevel);
    const driver=!ride && !station && !mailbox && !boardInRange && !bleatAtCounter && game.ambientLifeEnabled &&
      game.traffic?.driverNear(game.goat.torso.translation(),7*game.traffic.scale);
    const prize=this.gamePrizePrompt(game);
    const sharkStand=game.atSharkStand && !game.landShark.trial;
    const town = !boardInRange && !bleatAtCounter && game.townPrompt;
    // The same order the interact key follows: people with news first, then counters, then a friendly chat.
    const speaker = !festivalStation && game.travelAvailable ? game.missions?.talkable(game.feet) : undefined;
    const news = !!speaker && game.missions.urgent(speaker, game.feet);
    const talk = speaker && (news || !bleatAtCounter) ? speaker.giver ? 'TALK TO ' + speaker.name.toUpperCase() : 'SAY HELLO' : '';
    this.board.hidden = !!mail || !!game.costumeTrial || !!cart || !!midway || !(festivalStation || game.atPrankCounter || dinner || prize || sharkStand || station || canStepOut || mailbox || boardInRange || driver || town || talk);
    const postPrompt = mailbox && game.postmaster?.nearby(game.goat.torso.translation()) ? 'TALK TO MARNIE' : 'CHECK MAIL';
    const label=wonderPrompt?wonderPrompt:festivalStation?(game.form==='roman'?'WHISTLE':'FESTIVE BAA'):ride?'DISEMBARK':news?talk:prize?prize:sharkStand?(game.keepsakes.earned.has('land-shark')?'REPLAY LAND SHARK':'TRY LAND SHARK'):mailbox?postPrompt:station?'BOARD '+RIDES[station].name.toUpperCase():
      game.atPrankCounter?'SNOT SHOP':talk?talk:dinner?'ORDER SUPPER':town || (driver?'BLEAT AT DRIVER':'GOAT GIGS');
    if (this.boardCopy.textContent !== label) this.boardCopy.textContent = label;
    // One prompt pill at a time: any interaction prompt (board, mail, ride station,
    // driver, town) stands in for the look hint until it clears.
    this.setPointerLockHint(pointerLocked, !this.board.hidden || !!mail, device, pointerLockUnavailable, runningGig, lookHintNeeded && !cart && !ride && !game.prizes?.active);
    this.debug.hidden = !debugVisible;
    if (debugVisible) this.debug.textContent = 'F3 · PERFORMANCE\n' +
      'FPS: ' + (perf?.fps ?? fps).toFixed(0) + '\n' +
      'FRAME: ' + (perf?.frameMs ?? 1000 / Math.max(1, fps)).toFixed(2) + ' ms\n' +
      'PHYSICS/SIM: ' + (perf?.physicsMs ?? stepMilliseconds).toFixed(2) + ' ms\n' +
      'RENDER CPU: ' + (perf?.renderMs ?? 0).toFixed(2) + ' ms\n' +
      'DRAW CALLS: ' + (perf?.drawCalls ?? 0) + '\n' +
      'TRIANGLES: ' + (perf?.triangles ?? 0).toLocaleString() + '\n' +
      'TEXTURES: ' + (perf?.textures ?? 0) + '\n' +
      'PIXEL RATIO: ' + (perf?.pixelRatio ?? 1).toFixed(2) + '×\n' +
      (perf?.playerRig ? 'PLAYER: ' + perf.playerRig + '\n' : '') +
      'BODIES: ' + game.bodyCount + '\n' +
      'TICK: ' + game.physics.stepCount;
  }

  private gamePrizePrompt(game:Game):string|undefined {
    if (game.cartPrompt) return game.cartPrompt;
    const site=game.prizes?.booth;
    if(site && game.prizes.trial!==site)return (game.keepsakes.earned.has(site.id)?'REPLAY ':'TRY ')+({'ufo-claw':'UFO CLAW','ghost-sheet':'GHOST SHEET','wreck-a-rex':'WRECK-A-REX','slime-sling':'SLIME SLING'} as const)[site.id];
  }

  setBuildPreview(validation: Validation | null, device: InputDevice, missing = ''): void {
    const state = validation === null ? 'idle' : validation.valid ? 'ready' : validation.reason;
    const key = state + ':' + device + ':' + missing;
    if (key === this.buildControlsKey) return;
    this.buildControlsKey = key;

    const gamepad = device === 'gamepad';
    this.buildKeys.forEach((badge, i) => {
      const piece = HUD_PIECES[i]!;
      badge.textContent = gamepad ? PAD_BUILD_BINDINGS[piece.type].key : piece.key;
    });
    this.hotbar.dataset.active = String(validation !== null);
    this.buildStatus.textContent = validation
      ? (gamepad ? 'D-PAD SELECT · RT PLACE · Y EXIT' : '1–4 SELECT · LMB PLACE · B EXIT')
      : (gamepad ? 'Y · BUILD' : 'B · BUILD');
    this.buildPlacement.hidden = validation === null;
    if (!validation) return;
    this.buildPlacement.dataset.ready = String(validation.valid);
    const reasons: Record<PlacementFailure, string> = {
      'out-of-bounds': 'OUT OF BOUNDS',
      'invalid-rotation': 'INVALID ROTATION',
      overlap: 'SPACE OCCUPIED',
      'no-support': 'NEEDS SUPPORT',
      cost: missing ? 'NEED ' + missing : 'NEED MATERIALS',
    };
    this.buildPlacement.textContent = validation.valid ? 'READY' : reasons[validation.reason];
  }

  setPointerLockHint(pointerLocked: boolean, boardInRange = false,
    device: InputDevice = 'keyboard-mouse', pointerLockUnavailable = false, activeGig = false,
    lookHintNeeded = true): void {
    const gamepad = device === 'gamepad';
    if (device !== this.inputDevice) {
      this.inputDevice = device;
      this.hintKey.className = gamepad ? 'gg-prompt-key' : 'gg-prompt-key gg-prompt-mouse';
      this.hintKey.textContent = gamepad ? 'RS' : '';
      this.boardKey.textContent = gamepad ? 'X' : 'E';
    }
    const copy = gamepad ? 'RIGHT STICK TO LOOK' : pointerLockUnavailable
      ? 'MOUSE / IJKL LOOK · HOLD EDGE TO TURN' : 'MOUSE / IJKL LOOK · C CAPTURE MOUSE';
    if (this.hintCopy.textContent !== copy) this.hintCopy.textContent = copy;
    const hideLookHint = !lookHintNeeded || activeGig || boardInRange || (pointerLocked && !gamepad);
    if (this.hint.hidden !== hideLookHint) this.hint.hidden = hideLookHint;
  }

  setVisible(visible: boolean): void { this.root.style.display = visible ? '' : 'none'; }
  dispose(): void { this.root.remove(); this.styles.remove(); }
}
