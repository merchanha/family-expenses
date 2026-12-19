import { proxyRequest, type ProxyEnv } from '../_lib/proxy';

/** `/api/*` → Render API (FOR-147). Static assets never reach this; see public/_routes.json. */
export const onRequest: PagesFunction<ProxyEnv> = ({ request, env }) =>
  proxyRequest(request, env, (input, init) => fetch(input, init));
