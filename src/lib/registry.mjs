// G1: one registry for every closed list the engine and its checks share. Adding a page type, hero variant,
// composition or page role means editing this file, adding a fixture page that uses it (sites/fixtures) and a
// regression test — nothing else. Every consumer imports from here; no copies elsewhere.
export const PAGE_ROLES=['hub','pillar','spoke','landing','utility'];
export const PAGE_TYPES=['article','tool','download','local-service','listing','comparison','legal','contact','landing','custom'];
export const HERO_VARIANTS=['standard','action','reference','compact','centered','bold','band','split'];
export const COMPOSITIONS=['prose','steps','cards','table','evidence','cta','faq','split','figures','cases','groups','media','reading','statement'];
// Page layouts: article (reading column), landing (one wide column of sections), bands (full-width colour bands built
// from the section library in src/lib/compose.mjs).
export const PAGE_LAYOUTS=['article','landing','bands'];
// Colour bands a section can sit on (values per site in the Design Profile bands{}).
export const BANDS=['white','tint','page','ink','brand'];
