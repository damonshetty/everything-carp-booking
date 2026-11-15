/* Everything Carp TEST-ONLY "Book now" embed.
   Loads the booking iframe only when the angler clicks. Do not put this on
   the live everythingcarp.co.uk site. Coordinate any real widget with Carp Directory. */
(function () {
  if (window.ecBookNowLoaded) return; window.ecBookNowLoaded = true;
  function open(btn) {
    if (btn.getAttribute('data-ec-open') === '1') return;
    var src = btn.getAttribute('data-ec-src'); if (!src) return;
    var wrap = document.createElement('div');
    wrap.setAttribute('data-testid', 'ec-widget-frame-wrap');
    wrap.style.cssText = 'margin:12px 0;border:1px solid #ccd;border-radius:12px;overflow:hidden;background:#fff';
    var frame = document.createElement('iframe');
    frame.src = src;
    frame.title = 'Book a swim';
    frame.setAttribute('data-testid', 'ec-widget-frame');
    frame.setAttribute('loading', 'eager');
    frame.style.cssText = 'display:block;width:100%;height:640px;border:0';
    wrap.appendChild(frame);
    btn.insertAdjacentElement('afterend', wrap);
    btn.setAttribute('data-ec-open', '1');
    btn.setAttribute('aria-expanded', 'true');
    btn.textContent = 'Booking form is open below';
  }
  function bind(root) {
    (root || document).querySelectorAll('[data-ec-book-now]').forEach(function (btn) {
      if (btn.getAttribute('data-ec-bound') === '1') return;
      btn.setAttribute('data-ec-bound', '1');
      btn.setAttribute('aria-expanded', 'false');
      btn.addEventListener('click', function () { open(btn); });
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { bind(document); });
  else bind(document);
  window.ecBookNow = { bind: bind };
})();
