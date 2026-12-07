import assert from 'node:assert/strict';import {routeFor} from '../src/lib/site-config.mjs';
const site={defaultLocale:'en'};
const cases=[['/','en','/'],['/about/','en','/about/'],['about','en','/about/'],['/','es','/es/'],['/about/','es','/es/about/'],['//deep//page//','de','/de/deep/page/'],['/servicio/','es-MX','/es-MX/servicio/'],['/الأمان/','ar','/ar/الأمان/']];
for(const [input,locale,expected] of cases)assert.equal(routeFor(input,locale,site),expected,`${locale}:${input}`);
assert.equal(routeFor('about','en',site),routeFor('/about/','en',site),'equivalent logical paths must normalize to one route');
assert.notEqual(routeFor('/about/','en',site),routeFor('/about/','es',site),'localized routes must remain distinct');
console.log(`ROUTING PASS: ${cases.length} default/non-default locale, normalization and trailing-slash cases.`);
