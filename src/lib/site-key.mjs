// The site being built. Set by scripts/run-astro.mjs and scripts/astro-check.mjs; there is no default site (B7).
export function activeSiteKey(){
  const key=process.env.SITE_KEY;
  if(!key)throw new Error('SITE_KEY is not set. Build through node scripts/run-astro.mjs build <site> (or astro-check.mjs <site>).');
  return key;
}
