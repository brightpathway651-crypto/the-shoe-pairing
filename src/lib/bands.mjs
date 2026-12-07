// Band system tokens (Design Profile layout.page "bands"). Every value is per site, from the Design Profile; the
// defaults derive from the site's own colours, so a profile that sets only colours still gets a coherent look.
// Nothing here belongs to one site: no colours, logos, pictures or wording of any brand.
//
// Profile keys read here (all optional):
//   bands   {white,tint,page,ink,brand,onBrand,onInk,brandSoft}   colours of the section bands and text on them
//   shape   {card,panel,input: px number, button: pill|rounded|square}
//   shadow  {rest,raised}                                          CSS box-shadow values (two steps only)
//   scale   {h3,lead: [desktop,tablet,mobile] px}                  besides the required h1/h2/p
//   type    {tracking, strongWeight, h3Weight}
//   spacing {section:[mobile,desktop] px}                          space above/below each band
//   header  {style: bar|pill|plain, logoHeight: px}; footer {style: ink|brand}
//   sections{faq,steps,cards,split,mediaStart,accent,marks,closing,align}  variants (SECTION_OPTIONS, first = default)
//   pictures{slots:{name:{width:[mobile,desktop]}}, hero:{<role>|default: image id}, sections:[image ids], every:N}
//   hero    {variant, lead: description|intro}
export const SECTION_OPTIONS={faq:['grid','accordion'],steps:['row','cards'],cards:['top','side'],split:['brand','ink'],mediaStart:['end','start'],accent:['auto','none'],marks:['icon','none'],closing:['content','none'],align:['center','left']};
const SECTION_DEFAULTS=Object.fromEntries(Object.entries(SECTION_OPTIONS).map(([k,v])=>[k,v[0]]));
/** Named picture slots with fixed display widths [mobile, desktop] in px; a profile adds or overrides slots. */
export const DEFAULT_SLOTS={portrait:{width:[200,264]},landscape:{width:[320,560]},square:{width:[220,320]}};
const px=v=>typeof v==='number'?`${v}px`:String(v);

export function bandSystem(p,c){
  const radius=parseFloat(c.radius)||16;
  const bands={white:'#ffffff',tint:`color-mix(in srgb,${c.accent} 7%,#ffffff)`,page:c.background,ink:c.heading,brand:c.accent,onBrand:'#ffffff',onInk:'#e2e8f0',brandSoft:`color-mix(in srgb,${c.accent} 30%,#ffffff)`,...(p.bands||{})};
  const shape={card:radius,panel:Math.round(radius*1.5),button:c.components?.button==='pill'?'pill':'rounded',input:Math.round(radius*.75),...(p.shape||{})};
  const sc=p.scale||{};const tri=(v,d)=>Array.isArray(v)&&v.length===3?v:d;
  const body=c.scale.p;
  return{
    bands,shape,
    type:{h3:tri(sc.h3,[20,19,18]),lead:tri(sc.lead,[Math.round(body[0]*1.12),Math.round(body[1]*1.1),Math.round(body[2]*1.06)]),tracking:p.type?.tracking??'-0.02em',strongWeight:p.type?.strongWeight??600,h3Weight:p.type?.h3Weight??600},
    shadows:{rest:p.shadow?.rest||`0 2px 8px color-mix(in srgb,${c.heading} 7%,transparent)`,raised:p.shadow?.raised||`0 18px 40px color-mix(in srgb,${c.accent} 15%,transparent)`},
    bandSpace:Array.isArray(p.spacing?.section)&&p.spacing.section.length===2?p.spacing.section:[56,96],
    header:{style:['bar','pill','plain'].includes(p.header?.style)?p.header.style:(c.components?.header||'bar'),logoHeight:Number(p.header?.logoHeight)||32},
    footer:{style:['ink','brand'].includes(p.footer?.style)?p.footer.style:'ink'},
    sections:{...SECTION_DEFAULTS,...Object.fromEntries(Object.entries(p.sections||{}).filter(([k,v])=>SECTION_OPTIONS[k]?.includes(v)))},
    pictures:{slots:{...DEFAULT_SLOTS,...(p.pictures?.slots||{})},hero:p.pictures?.hero||null,pool:Array.isArray(p.pictures?.sections)?p.pictures.sections:[],every:Number(p.pictures?.every)||3},
    heroLead:p.hero?.lead==='intro'?'intro':'description',
  };
}
/** CSS for the band system: custom properties plus one rule per picture slot (fixed display sizes). */
export function bandCss(d){
  const v=[`--band-white:${d.bands.white}`,`--band-tint:${d.bands.tint}`,`--band-page:${d.bands.page}`,`--band-ink:${d.bands.ink}`,`--band-brand:${d.bands.brand}`,`--on-brand:${d.bands.onBrand}`,`--on-ink:${d.bands.onInk}`,`--brand-soft:${d.bands.brandSoft}`,
    `--r-card:${px(d.shape.card)}`,`--r-panel:${px(d.shape.panel)}`,`--r-input:${px(d.shape.input)}`,`--r-btn:${d.shape.button==='pill'?'999px':d.shape.button==='square'?'4px':px(Math.round(Number(d.shape.card)*.6)||10)}`,
    `--sh-rest:${d.shadows.rest}`,`--sh-raised:${d.shadows.raised}`,`--band-space-m:${d.bandSpace[0]/16}rem`,`--band-space-d:${d.bandSpace[1]/16}rem`,`--logo-h:${d.header.logoHeight/16}rem`,
    ...['h3','lead'].flatMap(k=>['d','t','m'].map((s,i)=>`--${k}-${s}:${d.type[k][i]/16}rem`)),`--tracking:${d.type.tracking}`,`--strong-weight:${d.type.strongWeight}`,`--h3-weight:${d.type.h3Weight}`];
  const slots=Object.entries(d.pictures.slots).map(([n,s])=>{const [m,w]=s.width;return `.pic[data-slot="${n}"]{width:clamp(${m/16}rem,52vw,${w/16}rem)}`}).join('');
  return `:root{${v.join(';')}}${slots}`;
}
/** The hero picture for a page: its own heroImage wins, then the profile's per-role or default pick. */
export function heroPictureId(page,d){
  if(page?.heroImage)return page.heroImage;
  if(page?.role==='utility')return null;
  const h=d.pictures?.hero;if(!h)return null;
  return typeof h==='string'?h:(h[page?.role]||h.default||null);
}
