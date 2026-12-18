import React, { useEffect, useRef, useState } from 'react';
import { Download, RefreshCw, Share2 } from 'lucide-react';

const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent)
  || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export default function PwaControls() {
  const [installPrompt, setInstallPrompt] = useState(null);
  const [iosHelp, setIosHelp] = useState(false);
  const [isInstalled, setIsInstalled] = useState(false);
  const [updateRegistration, setUpdateRegistration] = useState(null);
  const [registrationError, setRegistrationError] = useState('');
  const updateAccepted = useRef(false);

  useEffect(() => {
    const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
    setIsInstalled(standalone);

    const onInstallPrompt = event => {
      event.preventDefault();
      setInstallPrompt(event);
    };
    const onInstalled = () => {
      setIsInstalled(true);
      setInstallPrompt(null);
      setIosHelp(false);
    };
    const onControllerChange = () => {
      if (updateAccepted.current) window.location.reload();
    };

    window.addEventListener('beforeinstallprompt', onInstallPrompt);
    window.addEventListener('appinstalled', onInstalled);

    let active = true;
    let registration;
    let focusHandler;
    let updateFoundHandler;
    if (import.meta.env.PROD && 'serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);
      navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' })
        .then(result => {
          if (!active) return;
          registration = result;
          const checkWaiting = () => {
            if (registration.waiting && navigator.serviceWorker.controller) {
              setUpdateRegistration(registration);
            }
          };
          checkWaiting();
          updateFoundHandler = () => {
            const installing = registration.installing;
            installing?.addEventListener('statechange', () => {
              if (installing.state === 'installed' && navigator.serviceWorker.controller) {
                setUpdateRegistration(registration);
              }
            });
          };
          registration.addEventListener('updatefound', updateFoundHandler);
          focusHandler = () => {
            if (navigator.onLine) {
              registration.update().catch(error => {
                if (active) setRegistrationError('Could not check for app updates. Reload this page later to retry.');
                console.error('Service worker update check failed:', error);
              });
            }
          };
          window.addEventListener('focus', focusHandler);
        })
        .catch(error => {
          if (active) setRegistrationError('Offline app support could not be enabled. Pass & Play still works while this page is open.');
          console.error('Service worker registration failed:', error);
        });
    }

    return () => {
      active = false;
      window.removeEventListener('beforeinstallprompt', onInstallPrompt);
      window.removeEventListener('appinstalled', onInstalled);
      window.removeEventListener('focus', focusHandler);
      navigator.serviceWorker?.removeEventListener('controllerchange', onControllerChange);
      registration?.removeEventListener('updatefound', updateFoundHandler);
    };
  }, []);

  const install = async () => {
    if (!installPrompt) {
      setIosHelp(value => !value);
      return;
    }
    try {
      await installPrompt.prompt();
      await installPrompt.userChoice;
      setInstallPrompt(null);
    } catch (error) {
      setRegistrationError('Installation did not complete. Try your browser’s install option.');
      console.error('PWA installation prompt failed:', error);
    }
  };

  const acceptUpdate = () => {
    const waitingWorker = updateRegistration?.waiting;
    if (!waitingWorker) return;
    updateAccepted.current = true;
    waitingWorker.postMessage({ type: 'SKIP_WAITING' });
  };

  return (
    <div className="pwa-controls">
      {!isInstalled && (installPrompt || isIos()) && (
        <button className="pwa-control" onClick={install} aria-label="Install AfterHours">
          {isIos() ? <Share2 size={16}/> : <Download size={16}/>} <span>Install</span>
        </button>
      )}
      {updateRegistration?.waiting && (
        <button className="pwa-control" onClick={acceptUpdate} aria-label="Install app update">
          <RefreshCw size={16}/> <span>Update</span>
        </button>
      )}
      {iosHelp && <div className="pwa-help" role="status">Tap Share, then choose “Add to Home Screen”.</div>}
      {registrationError && <span className="pwa-error" role="status">{registrationError}</span>}
    </div>
  );
}
