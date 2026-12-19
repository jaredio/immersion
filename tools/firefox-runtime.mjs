// Optional separate Playwright installation for hosts where the pinned Firefox cannot launch.
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
const entry = pathToFileURL(path.resolve(process.env.KR_FIREFOX_PLAYWRIGHT, 'index.mjs')).href;
registerHooks({
  resolve(specifier, context, next) {
    return next(specifier === 'playwright' ? entry : specifier, context);
  }
});
