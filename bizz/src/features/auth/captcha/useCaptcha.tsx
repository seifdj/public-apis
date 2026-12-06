import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Modal, StyleSheet, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

import { colors } from '@/theme/theme';

import { captchaError, captchaSiteKey, HCAPTCHA_API, type CaptchaResult, type UseCaptcha } from './shared';

interface Pending {
  resolve: (token: string | null) => void;
  reject: (error: Error) => void;
}

/** Invisible hCaptcha run in a WebView: most people get a token at once, the others see the challenge. */
function pageHtml(siteKey: string): string {
  return `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width, initial-scale=1">
<style>html,body{margin:0;height:100%;background:transparent}</style>
<script>
function post(m){window.ReactNativeWebView.postMessage(JSON.stringify(m))}
function onLoad(){try{var id=hcaptcha.render('c',{sitekey:${JSON.stringify(siteKey)},size:'invisible',
callback:function(t){post({token:t})},
'error-callback':function(e){post({error:String(e)})},
'expired-callback':function(){post({error:'expired'})},
'chalexpired-callback':function(){post({error:'challenge-expired'})},
'close-callback':function(){post({cancel:true})}});hcaptcha.execute(id)}catch(e){post({error:String(e)})}}
</script>
<script src="${HCAPTCHA_API}&onload=onLoad" async defer onerror="post({error:'script'})"></script>
</head><body><div id="c"></div></body></html>`;
}

export function useCaptcha(): UseCaptcha {
  const pending = useRef<Pending | null>(null);
  const [open, setOpen] = useState(false);

  const settle = useCallback((fn: (p: Pending) => void) => {
    const p = pending.current;
    pending.current = null;
    setOpen(false);
    if (p) fn(p);
  }, []);

  const getCaptchaToken = useCallback((): Promise<CaptchaResult> => {
    if (!captchaSiteKey) return Promise.resolve(undefined);
    pending.current?.resolve(null);
    return new Promise<string | null>((resolve, reject) => {
      pending.current = { resolve, reject };
      setOpen(true);
    });
  }, []);

  const onMessage = (event: WebViewMessageEvent) => {
    let message: { token?: unknown; cancel?: unknown; error?: unknown };
    try {
      message = JSON.parse(event.nativeEvent.data) as typeof message;
    } catch {
      return;
    }
    if (typeof message.token === 'string') settle((p) => p.resolve(message.token as string));
    else if (message.cancel) settle((p) => p.resolve(null));
    else if (message.error) settle((p) => p.reject(captchaError(message.error)));
  };

  const captchaElement = captchaSiteKey ? (
    <Modal visible={open} transparent animationType="fade" statusBarTranslucent onRequestClose={() => settle((p) => p.resolve(null))}>
      <View style={styles.backdrop}>
        <ActivityIndicator color={colors.onInkStrong} />
        {open ? (
          <WebView
            source={{ html: pageHtml(captchaSiteKey), baseUrl: 'https://hcaptcha.com' }}
            originWhitelist={['*']}
            onMessage={onMessage}
            onError={() => settle((p) => p.reject(captchaError('network')))}
            style={styles.web}
            containerStyle={StyleSheet.absoluteFill}
          />
        ) : null}
      </View>
    </Modal>
  ) : null;

  return { captchaElement, getCaptchaToken };
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.scrim },
  web: { backgroundColor: 'transparent' },
});
