/**
 * Turns a link into a screen of the app. Pure functions, no Expo import, so they are unit-tested.
 *
 * Understood forms:
 *   bizz://post/<id>            bizz://shop/<slug>            (installed app)
 *   https://<domain>/p/<id>     https://<domain>/s/<slug>     (web links, once the domain exists)
 *   exp://192.168.1.10:8081/--/post/<id>                      (Expo Go)
 */
export type LinkTarget = { pathname: '/post/[id]'; params: { id: string } } | { pathname: '/shop/[slug]'; params: { slug: string } } | { pathname: '/conversation/[id]'; params: { id: string; as: 'client' | 'seller' } };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SLUG = /^[a-z0-9][a-z0-9_.]{1,39}$/i;
/** Schemes whose first part after `://` is a host, not a screen. */
const HOSTED = new Set(['http', 'https', 'exp', 'exps']);

/** Path of the link, without host, query or surrounding slashes: "post/123". */
export function pathFromUrl(url: string): string {
  let rest = url.trim();
  const expoGo = rest.indexOf('/--/');
  if (expoGo >= 0) {
    rest = rest.slice(expoGo + 4);
  } else {
    const scheme = /^([a-z][a-z0-9+.-]*):\/\/(.*)$/i.exec(rest);
    if (scheme) {
      rest = scheme[2] ?? '';
      if (HOSTED.has((scheme[1] ?? '').toLowerCase())) rest = rest.includes('/') ? rest.slice(rest.indexOf('/') + 1) : '';
    }
  }
  return (rest.split(/[?#]/)[0] ?? '').replace(/^\/+|\/+$/g, '');
}

export function targetFromUrl(url: string | null | undefined): LinkTarget | null {
  if (!url) return null;
  const [kind, value] = pathFromUrl(url).split('/');
  if (!kind || !value) return null;
  if ((kind === 'post' || kind === 'p') && UUID.test(value)) return { pathname: '/post/[id]', params: { id: value.toLowerCase() } };
  if ((kind === 'shop' || kind === 's') && SLUG.test(value)) return { pathname: '/shop/[slug]', params: { slug: value.toLowerCase() } };
  if (kind === 'conversation' && UUID.test(value)) return { pathname: '/conversation/[id]', params: { id: value.toLowerCase(), as: /[?&]as=seller\b/.test(url) ? 'seller' : 'client' } };
  return null;
}

/** "/post/123": to compare a target with the screen already displayed. */
export function targetPath(target: LinkTarget): string {
  if (target.pathname === '/post/[id]') return `/post/${target.params.id}`;
  if (target.pathname === '/shop/[slug]') return `/shop/${target.params.slug}`;
  return `/conversation/${target.params.id}`;
}
