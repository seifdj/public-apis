import { useCallback } from 'react';

import { captchaError, captchaSiteKey, HCAPTCHA_API, type CaptchaResult, type UseCaptcha } from './shared';

interface HCaptchaApi {
  render: (container: HTMLElement, params: Record<string, unknown>) => string;
  execute: (id: string) => void;
  remove: (id: string) => void;
}

declare global {
  interface Window {
    hcaptcha?: HCaptchaApi;
    bizzHcaptchaLoaded?: () => void;
  }
}

let api: Promise<HCaptchaApi> | null = null;

function loadApi(): Promise<HCaptchaApi> {
  if (window.hcaptcha) return Promise.resolve(window.hcaptcha);
  api ??= new Promise<HCaptchaApi>((resolve, reject) => {
    window.bizzHcaptchaLoaded = () => (window.hcaptcha ? resolve(window.hcaptcha) : reject(captchaError('script')));
    const script = document.createElement('script');
    script.src = `${HCAPTCHA_API}&onload=bizzHcaptchaLoaded`;
    script.async = true;
    script.onerror = () => {
      api = null;
      script.remove();
      reject(captchaError('script'));
    };
    document.head.appendChild(script);
  });
  return api;
}

/** Web: hCaptcha draws its own challenge over the page, nothing to mount. */
export function useCaptcha(): UseCaptcha {
  const getCaptchaToken = useCallback(async (): Promise<CaptchaResult> => {
    if (!captchaSiteKey) return undefined;
    const hcaptcha = await loadApi();
    const host = document.createElement('div');
    document.body.appendChild(host);
    let id: string | null = null;
    try {
      return await new Promise<string | null>((resolve, reject) => {
        id = hcaptcha.render(host, {
          sitekey: captchaSiteKey,
          size: 'invisible',
          callback: (token: string) => resolve(token),
          'error-callback': (e: unknown) => reject(captchaError(e)),
          'expired-callback': () => reject(captchaError('expired')),
          'chalexpired-callback': () => reject(captchaError('challenge-expired')),
          'close-callback': () => resolve(null),
        });
        hcaptcha.execute(id);
      });
    } finally {
      if (id) hcaptcha.remove(id);
      host.remove();
    }
  }, []);

  return { captchaElement: null, getCaptchaToken };
}
