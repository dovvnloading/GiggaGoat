"""Draws the job card frame: python scripts/draw-gig-card.py public/assets/ui/sprites/hud/gig_card.svg"""
W,H=468,270
paw='M-3.500 -16C-2 -10 -2.500 -3 -5 3C-8 6 -12 4 -12 0C-12 -6 -8 -12 -3.500 -16ZM3.500 -16C8 -12 12 -6 12 0C12 4 8 6 5 3C2.500 -3 2 -10 3.500 -16ZM0 5C5 5 10 9 9 13C8 17 4 15 0 18C-4 15 -8 17 -9 13C-10 9 -5 5 0 5Z'
svg=f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" preserveAspectRatio="none">
<defs>
<linearGradient id="gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd272"/><stop offset=".18" stop-color="#f3a531"/><stop offset=".6" stop-color="#d9811c"/><stop offset="1" stop-color="#b4610f"/></linearGradient>
<linearGradient id="wood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c9793a"/><stop offset=".5" stop-color="#b0632b"/><stop offset="1" stop-color="#96501f"/></linearGradient>
<linearGradient id="ribbon" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6d3318"/><stop offset=".45" stop-color="#8a4623"/><stop offset="1" stop-color="#66301a"/></linearGradient>
<radialGradient id="paper" cx=".5" cy=".35" r=".85"><stop offset="0" stop-color="#fff3d6"/><stop offset=".7" stop-color="#fde8c0"/><stop offset="1" stop-color="#f6d6a2"/></radialGradient>
<linearGradient id="steel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d5dbe9"/><stop offset=".55" stop-color="#a5afc6"/><stop offset="1" stop-color="#7f8aa6"/></linearGradient>
<filter id="grain" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency=".012 .19" numOctaves="3" seed="7"/><feColorMatrix values="0 0 0 0 .27  0 0 0 0 .11  0 0 0 0 .03  0 0 0 1.5 -.62"/><feComposite in2="SourceGraphic" operator="in"/></filter>
<filter id="fibre" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency=".55" numOctaves="2" seed="3"/><feColorMatrix values="0 0 0 0 .62  0 0 0 0 .4  0 0 0 0 .18  0 0 0 .34 -.13"/><feComposite in2="SourceGraphic" operator="in"/></filter>
<filter id="soft" x="-.2" y="-.2" width="1.4" height="1.4"><feGaussianBlur stdDeviation="3"/></filter>
<clipPath id="sheet"><rect x="23" y="100" width="422" height="140" rx="23"/></clipPath>
</defs>
<rect x="6" y="70" width="456" height="190" rx="40" fill="#6b3410"/>
<rect x="8.5" y="72" width="451" height="185" rx="38" fill="url(#gold)"/>
<path d="M44 74.5H424" stroke="#ffe9a8" stroke-width="2.4" stroke-linecap="round" opacity=".85"/>
<rect x="14.5" y="78.5" width="439" height="172" rx="32.5" fill="#7a3d14"/>
<rect x="16" y="80" width="436" height="169" rx="31" fill="url(#wood)"/><rect x="16" y="80" width="436" height="169" rx="31" filter="url(#grain)" opacity=".75"/>
<rect x="20.5" y="97.5" width="427" height="145" rx="25" fill="#8a4a1b"/><rect x="21.5" y="99" width="425" height="143" rx="24" fill="#f0b160"/>
<rect x="23" y="100" width="422" height="140" rx="23" fill="url(#paper)"/><rect x="23" y="100" width="422" height="140" rx="23" filter="url(#fibre)"/>
<g clip-path="url(#sheet)"><path d="M20 97H448V111H20Z" fill="#a9622c" opacity=".5" filter="url(#soft)"/><path d="M27 236H441" stroke="#fffaf0" stroke-width="3" opacity=".8"/></g>
<g transform="translate(-1 10)"><rect x="104" y="33.5" width="309" height="69" rx="34.5" fill="#4d2310" opacity=".32" filter="url(#soft)"/>
<rect x="92" y="27" width="324" height="70" rx="35" fill="#6b3410"/><rect x="94" y="28.7" width="320" height="66" rx="33" fill="url(#gold)"/>
<path d="M130 31.6H386" stroke="#ffeeb4" stroke-width="2.4" stroke-linecap="round" opacity=".9"/>
<rect x="101" y="36" width="306" height="51.5" rx="25.7" fill="#4a2110"/><rect x="102.5" y="38" width="303" height="49" rx="24.5" fill="url(#ribbon)"/><rect x="102.5" y="38" width="303" height="49" rx="24.5" filter="url(#grain)" opacity=".8"/>
<path d="M126 84.6H384" stroke="#b7693a" stroke-width="1.6" stroke-linecap="round" opacity=".7"/>
</g><g transform="translate(99 70) rotate(-7)">
<rect x="-39" y="-43" width="80" height="96" rx="19" fill="#4d2310" opacity=".35" filter="url(#soft)"/>
<rect x="-41" y="-49" width="82" height="98" rx="19" fill="#6b3410"/><rect x="-39.2" y="-47.4" width="78.4" height="94.4" rx="17.5" fill="url(#gold)"/>
<path d="M-24 -44.8H24" stroke="#fff0b8" stroke-width="2.2" stroke-linecap="round" opacity=".9"/>
<rect x="-33" y="-41" width="66" height="82" rx="12.5" fill="#6d3516"/><rect x="-31.6" y="-39.4" width="63.2" height="79" rx="11.4" fill="url(#wood)"/><rect x="-31.6" y="-39.4" width="63.2" height="79" rx="11.4" filter="url(#grain)" opacity=".8"/>
<rect x="-25" y="-29" width="50" height="63.500" rx="6" fill="#7a3f1a"/><rect x="-24.500" y="-31" width="49" height="63" rx="5.500" fill="url(#paper)"/>
<g transform="translate(0 2) scale(1.120)"><path d="{paw}" fill="#fff8e6" transform="translate(.7 1)"/><path d="{paw}" fill="#b8652a"/></g>
<path d="M-21 -33C-21 -41 -14 -42 -10 -43C-10 -51 -6 -57 0 -57S10 -51 10 -43C14 -42 21 -41 21 -33V-29H-21Z" fill="#4d5672"/>
<path d="M-19.300 -33C-19 -39.500 -13 -40.500 -8.500 -41.600C-8.500 -50 -5 -55.300 0 -55.300S8.500 -50 8.500 -41.600C13 -40.500 19 -39.500 19.300 -33V-30.700H-19.300Z" fill="url(#steel)"/><circle cy="-46.500" r="4" fill="#4a3a4c"/><path d="M-15 -36.500H15" stroke="#f6f9ff" stroke-width="1.800" stroke-linecap="round" opacity=".8"/>
</g></svg>'''
import sys; open(sys.argv[1],'w',encoding='utf-8',newline='\n').write(svg.replace('.500','.5').replace('.300','.3').replace('.600','.6').replace('.700','.7').replace('.800','.8').replace('1.120','1.12'))
