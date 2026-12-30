import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';

const TurnstileChallenge = forwardRef(function TurnstileChallenge({ siteKey, onToken }, ref) {
  const containerRef = useRef(null);
  const widgetIdRef = useRef(null);
  const onTokenRef = useRef(onToken);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => { onTokenRef.current = onToken; }, [onToken]);

  useImperativeHandle(ref, () => ({
    reset() {
      onTokenRef.current('');
      if (widgetIdRef.current !== null) {
        window.turnstile?.reset(widgetIdRef.current);
      }
    },
  }), []);

  useEffect(() => {
    let active = true;
    let createdScript = false;
    let script = document.querySelector('script[data-afterhours-turnstile]');

    const renderWidget = () => {
      if (!active || !containerRef.current || !window.turnstile) return;
      try {
        widgetIdRef.current = window.turnstile.render(containerRef.current, {
          sitekey: siteKey,
          callback: token => onTokenRef.current(token),
          'expired-callback': () => onTokenRef.current(''),
          'error-callback': () => {
            onTokenRef.current('');
            setLoadError(true);
          },
        });
        setLoadError(false);
      } catch {
        setLoadError(true);
      }
    };
    const handleScriptError = () => setLoadError(true);

    if (window.turnstile) {
      renderWidget();
    } else {
      if (!script) {
        script = document.createElement('script');
        script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
        script.async = true;
        script.defer = true;
        script.dataset.afterhoursTurnstile = 'true';
        createdScript = true;
      }
      script.addEventListener('load', renderWidget);
      script.addEventListener('error', handleScriptError, { once: true });
      if (createdScript) document.head.appendChild(script);
    }

    return () => {
      active = false;
      script?.removeEventListener('load', renderWidget);
      script?.removeEventListener('error', handleScriptError);
      if (widgetIdRef.current !== null) {
        window.turnstile?.remove(widgetIdRef.current);
        widgetIdRef.current = null;
      }
    };
  }, [siteKey]);

  return <div className="turnstile-challenge" aria-live="polite">
    <div ref={containerRef}/>
    {loadError && <p className="error-note" role="alert">CAPTCHA could not load. Check your connection and Turnstile domain settings, then retry.</p>}
  </div>;
});

export default TurnstileChallenge;
