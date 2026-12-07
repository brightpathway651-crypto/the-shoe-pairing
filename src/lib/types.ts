// Shapes of the records the Astro layer reads. The authoritative validation lives in
// scripts/schemas.mjs (runtime); these types let `astro check` catch template mistakes.
export interface LocaleConfig {topLabel?:string;toolsLabel?:string;moreLabel?:string;code:string;name:string;nativeName:string;dir:'ltr'|'rtl';home?:string;skip?:string;navLabel?:string;languageLabel?:string;menuLabel?:string;closing?:{title:string;label:string};tocLabel?:string;footerNavLabel?:string;footerLegalLabel?:string;ogLocale?:string;breadcrumbLabel?:string;notFoundLabel?:string}
export interface LocalBusinessConfig {type:string;telephone?:string;address?:Record<string,string>;areaServed?:string[];evidence:string}
export interface SiteConfig {
  key:string;name:string;origin:string;description:string;defaultLocale:string;production:boolean;currentRun:string;
  i18n:{enabled:boolean;locales:LocaleConfig[];xDefaultLocale:string;strategy:'subdirectory';scope:string;requiredTranslationKeys:string[];rejectIdenticalTranslations:boolean};
  organization?:{contactLocalPart?:string;logo?:string|null;logoMark?:{src:string;width:number;height:number};logoWide?:{src:string;width:number;height:number};logoOnDark?:{src:string;width:number;height:number};icons?:{ico?:string;svg?:string;apple?:string;manifest?:string;themeColor?:string};sameAs?:string[];localBusiness?:LocalBusinessConfig};
  design?:Record<string,string>;voice?:{track:string|null;thirdPartyBrand:boolean|null};seo?:{titleSuffix?:'never'|'fit'|'always';hubBrand?:string;indexNowKey?:string};
  approval:{mode?:'signed-tag'|'deploy-button';ownerKey:string|null;allowedSignersFile?:string|null};
}
export interface Fact {value:string;owner:string;evidence:string;label?:Record<string,string>}
export type Facts=Record<string,Fact>;
export interface Alternate {locale:string;href:string}
export interface Breadcrumb {name:string;href:string}
