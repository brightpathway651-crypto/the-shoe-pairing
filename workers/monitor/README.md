# Monitoring Worker (general)

Runs a site's checks every 10 minutes and alerts (Telegram and/or a webhook) after N failures in a row, once when it
recovers, and sends a weekly summary. No niche code: the site lists its own checks.

```js
import {createMonitor} from '../monitor/src/index.mjs';
export default createMonitor({config:{site:'example.com',failuresBeforeAlert:2,alert:{telegram:true},weeklyCron:'0 8 * * 1',
  checks:[{id:'home',url:'https://example.com/',expectText:'<h1',maxMs:3000},
          {id:'api',url:'https://example.com/api/config',expectJson:{adsEnabled:'$exists'}}]}});
```

Check options: `expectStatus`, `expectText`, `expectHeader:{name:value}`, `expectJson:{'a.b':value|'$exists'}`, `maxMs`, `timeoutMs`, `method`, `headers`, `body`.
`GET /` returns the last state without secrets. Tests: `node workers/monitor/test.mjs`.
A site-specific check (for example "this platform's extraction still works") is written in that site's own config, not here.
