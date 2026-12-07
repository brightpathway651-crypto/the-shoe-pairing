# API Worker template (general)

For any site whose tool needs a little server code. It carries no niche logic: a site writes its own handlers.

```js
import {createWorker} from '../template/src/index.mjs';
export default createWorker({
  config:{routes:{ lookup:{handler:'lookup',rateLimit:{limit:30,windowSeconds:60},cacheSeconds:300},
                   file:{handler:'file',requireSigned:true} },
          publicConfig:{adsEnabled:true}},
  handlers:{ lookup:async ({url,json})=>json(200,{q:url.searchParams.get('q')}),
             file:async ({request})=>fetch('https://allowed.example/file') }
});
```

Provided: rate limit (`RateCounter` Durable Object bound as `LIMITER`; export the class from your Worker; memory fallback without it), signed expiring links (`ctx.sign('/api/file',120)` → token; route `requireSigned` checks it), GET caching (`cacheSeconds`), `POST /api/report`, `GET /api/config`, JSON errors, same-origin only. Secrets: `SIGNING_KEY` via `wrangler secret put`. Tests: `node workers/template/test.mjs` (also in the regression suite).

Not here: any platform's extraction code or checks — those belong to the site that needs them.
