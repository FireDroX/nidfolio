export function startViews(window) {
  const { document, location } = window;

  const send = () => {
    const [, username] = location.pathname.split('/');
    Promise.resolve()
      .then(() =>
        window.fetch(`/_views/${username}`, {
          method: 'POST',
          credentials: 'omit',
          keepalive: true,
        }),
      )
      .catch(() => {});
  };

  const sendOnceVisible = () => {
    if (document.visibilityState === 'visible') {
      document.removeEventListener('visibilitychange', sendOnceVisible);
      send();
    }
  };

  document.addEventListener('visibilitychange', sendOnceVisible);
  sendOnceVisible();
}

if (typeof document !== 'undefined') {
  startViews(window);
}
