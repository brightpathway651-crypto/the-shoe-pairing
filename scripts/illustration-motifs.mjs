// General ideas as flat drawings (560x420), coloured by the site: a = action, b = progress, k = ink, t = tint,
// l = hairline. Nothing here belongs to one niche; add an idea when a site needs one.
const R=(x,y,w,h,fill,rx=12,extra='')=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" ${extra}/>`;
const C=(x,y,r,fill,extra='')=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${extra}/>`;
const P=(d,stroke,w=14,extra='')=>`<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
const F=(d,fill)=>`<path d="${d}" fill="${fill}"/>`;
const phone=(x,c,inner='')=>R(x,56,176,308,c.k,28)+R(x+10,70,156,280,'#fff',18)+R(x+62,62,52,6,'#fff',3)+inner;
const win=(x,y,w,h,c,inner='')=>R(x,y,w,h,'#fff',16,`stroke="${c.k}" stroke-width="8"`)+F(`M${x} ${y+36}h${w}`,'none')+P(`M${x+6} ${y+40}h${w-12}`,c.k,6)+C(x+24,y+21,6,c.a)+C(x+44,y+21,6,c.b)+inner;
const doc=(x,y,c,fill)=>F(`M${x} ${y}h92l44 44v132a10 10 0 01-10 10H${x}a10 10 0 01-10-10V${y+10}a10 10 0 0110-10z`,'#fff')+P(`M${x} ${y}h92l44 44v132a10 10 0 01-10 10H${x}a10 10 0 01-10-10V${y+10}a10 10 0 0110-10zM${x+92} ${y}v44h44`,c.k,8)+R(x+14,y+118,98,40,fill,8);
const arrowDown=(x,y,col,s=1)=>P(`M${x} ${y}v${70*s}M${x-30*s} ${y+42*s}l${30*s} ${30*s} ${30*s}-${30*s}`,col,16);
const chain=(c)=>P('M250 210a62 62 0 01-62 62h-30a62 62 0 010-124h30M310 210a62 62 0 0162-62h30a62 62 0 010 124h-30',c.k,26)+P('M232 210h96',c.a,26);
const image=(x,y,w,h,c)=>R(x,y,w,h,'#fff',14,`stroke="${c.k}" stroke-width="8"`)+C(x+w*.72,y+h*.3,h*.1,c.a)+F(`M${x+14} ${y+h-14}l${w*.28}-${h*.42} ${w*.2} ${h*.24} ${w*.14}-${h*.14} ${w*.24} ${h*.32}z`,c.b);

export const MOTIFS={
  'link':c=>chain(c),
  'copy-link':c=>R(140,70,200,240,'#fff',18,`stroke="${c.l}" stroke-width="10"`)+R(214,112,200,240,'#fff',18,`stroke="${c.k}" stroke-width="10"`)+P('M276 232a26 26 0 010-52h20M352 180a26 26 0 010 52h-20M292 206h46',c.a,16)+P('M254 284h120M254 314h80',c.l,14),
  'paste-field':c=>R(70,168,420,86,'#fff',20,`stroke="${c.k}" stroke-width="8"`)+P('M104 211h190',c.l,18)+R(360,182,114,58,c.a,14)+P('M398 202v22M386 214l12 12 12-12M428 226h20',"#fff",9)+P('M310 190v44',c.k,6),
  'phone-save':c=>phone(192,c,image(222,112,116,96,c)+arrowDown(280,226,c.a,.9)+P('M240 322h80',c.b,14)),
  'devices':c=>win(70,96,250,170,c,arrowDown(195,152,c.a,.8))+P('M160 306h70M195 268v38',c.k,10)+phone(340,c,arrowDown(428,170,c.b,.9)),
  'folder':c=>F('M96 110h126l34 40h208v180a20 20 0 01-20 20H116a20 20 0 01-20-20z',c.k)+F('M96 170h368v160a20 20 0 01-20 20H116a20 20 0 01-20-20z',c.a)+arrowDown(280,208,'#fff',1),
  'file-types':c=>doc(80,116,c,c.a)+doc(222,96,c,c.b)+doc(364,116,c,c.k),
  'video-file':c=>R(90,90,380,240,c.k,22)+F('M242 158l96 52-96 52z','#fff')+P('M122 304h200',c.a,12)+P('M122 304h316',c.l,6),
  'audio-wave':c=>[40,90,150,70,190,120,60,160,100,46].map((h,i)=>R(98+i*38,210-h/2,22,h,i%3===0?c.b:c.a,11)).join(''),
  'muted':c=>F('M130 176h56l70-60v188l-70-60h-56z',c.k)+P('M320 168l90 90M410 168l-90 90',c.a,22),
  'image':c=>image(110,84,340,252,c),
  'blur-vs-sharp':c=>image(52,120,210,170,c)+R(52,120,210,170,'#ffffff',14,'opacity="0.62"')+image(298,120,210,170,c)+P('M268 205h24M280 192l14 13-14 13',c.k,8),
  'gif-frames':c=>[0,1,2].map(i=>image(86+i*70,70+i*52,250,180,c)).join('')+P('M470 96a56 56 0 11-56 56M414 120v36h36',c.a,12),
  'grid-board':c=>[0,1,2].map(col=>[0,1].map(row=>R(104+col*122,86+row*130,108,col===1?(row?96:150):(row?118:114),[c.a,c.b,c.k,'#fff',c.a,c.b][col*2+row],16,`stroke="${c.l}" stroke-width="4"`)).join('')).join(''),
  'profile':c=>C(280,200,130,'#fff',`stroke="${c.k}" stroke-width="10"`)+C(280,166,48,c.a)+F('M192 292c8-60 44-80 88-80s80 20 88 80c-50 46-126 46-176 0z',c.b),
  'list-count':c=>[0,1,2,3].map(i=>R(100,82+i*66,360,48,'#fff',14,`stroke="${c.l}" stroke-width="4"`)+C(130,106+i*66,14,i<3?c.b:c.a)+P(`M162 ${106+i*66}h${200-i*30}`,c.k,10)).join(''),
  'quality-bars':c=>[80,130,180,240].map((h,i)=>R(112+i*92,330-h,64,h,[c.l,c.k,c.b,c.a][i],12)).join('')+P('M96 340h370',c.k,8),
  'resize':c=>R(96,92,368,236,'none',16,`stroke="${c.l}" stroke-width="8" stroke-dasharray="16 14"`)+R(96,180,240,148,c.a,16)+P('M364 160l66-48M430 112h-44M430 112v44',c.k,12),
  'file-size':c=>doc(120,100,c,c.b)+C(380,226,82,'#fff',`stroke="${c.k}" stroke-width="10"`)+P('M380 226l42-38',c.a,12)+P('M322 226a58 58 0 01116 0',c.l,10)+C(380,226,10,c.k),
  'steps':c=>[0,1,2].map(i=>R(78+i*140,250-i*56,124,90+i*56,[c.k,c.b,c.a][i],16)+C(140+i*140,214-i*56,24,'#fff',`stroke="${[c.k,c.b,c.a][i]}" stroke-width="8"`)).join(''),
  'search-check':c=>C(250,190,100,'#fff',`stroke="${c.k}" stroke-width="18"`)+P('M324 264l80 80',c.k,30)+P('M204 192l34 34 62-66',c.b,22),
  'question':c=>C(280,210,140,'#fff',`stroke="${c.k}" stroke-width="10"`)+P('M232 168c6-58 104-60 104 2 0 40-54 42-54 88',c.a,24)+C(282,302,15,c.a),
  'warning':c=>P('M280 86l170 258H110z',c.k,18)+F('M280 108l148 224H132z','#fff')+P('M280 190v66',c.a,24)+C(280,298,15,c.a),
  'lock':c=>R(170,196,220,160,c.k,24)+P('M212 196v-42a68 68 0 01136 0v42',c.k,24)+C(280,262,22,'#fff')+P('M280 276v36','#fff',14),
  'shield-check':c=>F('M280 60l150 52v100c0 88-62 140-150 168-88-28-150-80-150-168V112z','#fff')+P('M280 60l150 52v100c0 88-62 140-150 168-88-28-150-80-150-168V112z',c.b,14)+P('M214 214l46 46 88-96',c.b,26),
  'law-scales':c=>P('M280 78v262M186 348h188M124 126h312',c.k,14)+P('M124 128l-52 96h104zM436 128l-52 96h104z',c.l,8)+F('M70 224a54 34 0 00108 0z',c.a)+F('M382 224a54 34 0 00108 0z',c.b)+C(280,78,18,c.a),
  'copyright':c=>C(280,210,134,'#fff',`stroke="${c.k}" stroke-width="16"`)+P('M322 172a56 56 0 100 76',c.a,26),
  'repost':c=>P('M150 190v-30a34 34 0 0134-34h200M350 88l42 38-42 38',c.b,20)+P('M410 230v30a34 34 0 01-34 34H176M210 332l-42-38 42-38',c.a,20),
  'bell':c=>F('M280 90c-62 0-94 46-94 104v62l-28 40h244l-28-40v-62c0-58-32-104-94-104z',c.k)+C(280,332,26,c.k)+C(368,128,30,c.a),
  'report-flag':c=>P('M176 78v274',c.k,16)+F('M184 90h200l-44 58 44 58H184z',c.a)+P('M128 356h110',c.k,14),
  'server-none':c=>[0,1,2].map(i=>R(130,86+i*88,300,70,'#fff',14,`stroke="${c.k}" stroke-width="8"`)+C(168,121+i*88,10,c.b)+P(`M200 ${121+i*88}h90`,c.l,10)).join('')+P('M110 356L450 66',c.a,20),
  'browser-process':c=>win(100,80,360,260,c,C(280,236,52,'none',`stroke="${c.b}" stroke-width="22" stroke-dasharray="18 12"`)+C(280,236,18,c.a)),
  'phone-link':c=>phone(192,c,R(214,120,132,44,c.t,12)+P('M256 142h48M250 142a14 14 0 010-0',c.k,8)+R(214,182,132,96,'#fff',12,`stroke="${c.l}" stroke-width="5"`)+P('M262 250a20 20 0 010-40h14M298 210a20 20 0 010 40h-14M268 230h24',c.a,12)+R(232,300,96,30,c.a,15)),
  'zip-box':c=>R(150,110,260,230,c.a,20)+R(150,110,260,60,c.k,20)+[0,1,2,3,4].map(i=>R(i%2?280:262,128+i*34,18,24,'#fff',4)).join('')+arrowDown(350,214,'#fff',.9),
  'choose-two':c=>doc(110,118,c,c.a)+doc(310,118,c,c.l)+C(214,306,38,c.b)+P('M196 306l13 13 24-26','#fff',10)+C(414,306,38,'#fff',`stroke="${c.k}" stroke-width="8"`),
  'headphones':c=>P('M160 250v-34a120 120 0 01240 0v34',c.k,22)+R(136,232,66,104,c.a,28)+R(358,232,66,104,c.a,28)+P('M246 262v44M280 244v80M314 266v36',c.b,14),
  'download-tray':c=>arrowDown(280,96,c.a,2)+P('M130 270v52a24 24 0 0024 24h252a24 24 0 0024-24v-52',c.k,22),
  'gallery':c=>[0,1,2].flatMap(x=>[0,1].map(y=>R(112+x*116,100+y*116,100,100,(x+y)%2?'#fff':c.l,12,`stroke="${c.k}" stroke-width="5"`)+F(`M${122+x*116} ${188+y*116}l28-38 18 20 12-12 26 30z`,x===1&&y===0?c.a:c.b))).join(''),
  'pin-card':c=>R(180,70,200,280,'#fff',24,`stroke="${c.k}" stroke-width="9"`)+R(198,88,164,186,c.l,16)+C(280,181,44,c.a)+F('M266 158l40 23-40 23z','#fff')+P('M204 304h96M204 326h60',c.k,10),
  'compare-columns':c=>R(120,150,110,180,c.l,14)+R(330,100,110,230,c.a,14)+P('M100 340h360',c.k,8)+P('M150 118h50M360 70h50',c.k,10)+P('M244 190l58-30M302 160h-26M302 160l-8 24',c.b,10),
  'app-none':c=>phone(192,c,[0,1,2].flatMap(x=>[0,1,2].map(y=>R(216+x*48,112+y*52,32,32,x===1&&y===1?c.a:c.l,9))).join(''))+P('M170 340L390 90',c.a,18),
  'link-check':c=>chain(c)+C(402,300,48,c.b)+P('M380 300l16 16 28-30','#fff',12),
  'message':c=>R(100,90,360,190,'#fff',26,`stroke="${c.k}" stroke-width="9"`)+F('M170 276l-8 66 76-62z',c.k)+C(158,160,22,c.a)+P('M204 150h200M204 190h150M150 232h230',c.l,16),
  'film-size':c=>R(84,120,250,170,c.k,18)+F('M182 168l66 37-66 37z','#fff')+P('M390 110v190M366 134l24-24 24 24M366 276l24 24 24-24',c.a,14),
  'phone-gallery':c=>phone(192,c,[0,1].flatMap(x=>[0,1,2].map(y=>R(216+x*68,104+y*70,60,62,(x+y)%2?c.a:c.l,10))).join('')+arrowDown(280,296,c.b,.4)),
  'paste-download':c=>R(80,110,400,70,'#fff',18,`stroke="${c.k}" stroke-width="8"`)+P('M112 145h200',c.l,16)+P('M334 126v38',c.k,6)+arrowDown(280,214,c.a,1.2)+P('M190 338h180',c.b,16),
  'screen-sizes':c=>R(80,90,280,190,'#fff',16,`stroke="${c.k}" stroke-width="9"`)+R(250,170,150,110,c.t,12,`stroke="${c.a}" stroke-width="9"`)+R(400,220,80,120,'#fff',14,`stroke="${c.b}" stroke-width="9"`)+P('M170 330h120M220 282v46',c.k,10),
  'loop-video':c=>R(110,100,340,210,c.k,22)+F('M248 160l80 45-80 45z','#fff')+C(420,310,52,'#fff')+P('M396 304a26 26 0 0146-14M444 316a26 26 0 01-46 14M444 272v20h-20M396 348v-20h20',c.a,10),
  'plug-error':c=>P('M90 210h100M470 210h-100',c.k,18)+R(186,166,64,88,c.k,14)+R(310,166,64,88,c.k,14)+P('M250 190h22M250 230h22',c.k,12)+P('M292 130l-12 34M300 290l-12-34M276 186l32 48M308 186l-32 48',c.a,10),
};
