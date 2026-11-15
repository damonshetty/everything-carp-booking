/* Everything Carp TEST-ONLY "Book now" embed.
   Loads the booking iframe only when the angler clicks. Do not put this on
   the live everythingcarp.co.uk site. Coordinate any real widget with Carp Directory. */
(function () {
  if (window.ecBookNowLoaded) return; window.ecBookNowLoaded = true;
  var PANEL_ID = 'ec-widget-panel';
  function closePanel(btn, wrap) {
    if (wrap && wrap.parentNode) wrap.parentNode.removeChild(wrap);
    btn.setAttribute('data-ec-open', '0');
    btn.setAttribute('aria-expanded', 'false');
    btn.focus();
  }
  function open(btn, ev) {
    if (ev) ev.preventDefault();
    if (btn.getAttribute('data-ec-open') === '1') return;
    var src = btn.getAttribute('data-ec-src') || btn.getAttribute('href');
    if (!src) return;
    var panelId = btn.getAttribute('aria-controls') || PANEL_ID;
    btn.setAttribute('aria-controls', panelId);
    var wrap = document.createElement('div');
    wrap.id = panelId;
    wrap.setAttribute('data-testid', 'ec-widget-frame-wrap');
    wrap.style.cssText = 'margin:12px 0;border:1px solid #ccd;border-radius:12px;overflow:hidden;background:#fff';
    var bar = document.createElement('div');
    bar.style.cssText = 'display:flex;justify-content:flex-end;padding:8px';
    var close = document.createElement('button');
    close.type = 'button';
    close.textContent = 'Close';
    close.setAttribute('data-testid', 'ec-widget-close');
    close.setAttribute('aria-label', 'Close booking form');
    close.style.cssText = 'min-height:44px;min-width:44px;padding:8px 16px;border:2px solid #0d0d0d;border-radius:8px;background:#fff;color:#0d0d0d;font-weight:700;cursor:pointer';
    close.addEventListener('click', function () { closePanel(btn, wrap); });
    bar.appendChild(close);
    var frame = document.createElement('iframe');
    frame.src = src;
    frame.title = 'Book a swim';
    frame.id = panelId + '-frame';
    frame.setAttribute('data-testid', 'ec-widget-frame');
    frame.setAttribute('loading', 'eager');
    frame.style.cssText = 'display:block;width:100%;height:min(640px, 85vh);border:0';
    frame.addEventListener('load', function () { try { frame.focus(); } catch (e) {} });
    wrap.appendChild(bar);
    wrap.appendChild(frame);
    btn.insertAdjacentElement('afterend', wrap);
    btn.setAttribute('data-ec-open', '1');
    btn.setAttribute('aria-expanded', 'true');
    try { frame.focus(); } catch (e) {}
  }
  function bind(root) {
    (root || document).querySelectorAll('[data-ec-book-now]').forEach(function (btn) {
      if (btn.getAttribute('data-ec-bound') === '1') return;
      btn.setAttribute('data-ec-bound', '1');
      btn.setAttribute('aria-expanded', 'false');
      if (!btn.getAttribute('aria-controls')) btn.setAttribute('aria-controls', PANEL_ID);
      btn.addEventListener('click', function (ev) { open(btn, ev); });
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { bind(document); });
  else bind(document);
  window.ecBookNow = { bind: bind };
})();
