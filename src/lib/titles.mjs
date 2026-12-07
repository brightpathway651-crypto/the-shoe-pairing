// A8: the <title> of a page. The brand suffix follows site.seo.titleSuffix:
//   never (default) — the page title alone; fit — " | Brand" only when the result stays within TITLE_MAX characters;
//   always — always appended. A title that already names the brand never gets it twice.
export const TITLE_MAX=60;
const norm=s=>String(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'');
export function documentTitle(pageTitle,site){
  const mode=site?.seo?.titleSuffix||'never';const brand=site?.name||'';
  if(mode==='never'||!brand||norm(pageTitle).includes(norm(brand)))return pageTitle;
  const withBrand=`${pageTitle} | ${brand}`;
  if(mode==='always')return withBrand;
  return [...withBrand].length<=TITLE_MAX?withBrand:pageTitle;
}
