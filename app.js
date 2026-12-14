// Fill these in from Supabase: Project Settings -> API -> Project URL / anon public key.
// The anon key is meant to be public in front-end code; access is controlled by the
// Row Level Security policy on the quote_requests table (see supabase_setup.sql).
var SUPABASE_URL = "https://husfnbzhgudmrrmhjqqc.supabase.co";
var SUPABASE_ANON_KEY = "sb_publishable_JsyLHn2vc3AMCGFjAq_xKw_B4-IcVDv";

document.getElementById('year').textContent = new Date().getFullYear();

var menuBtn = document.getElementById('menuBtn');
var navLinks = document.getElementById('navLinks');
if (menuBtn && navLinks) {
  menuBtn.addEventListener('click', function () {
    var open = navLinks.classList.toggle('open');
    menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  });
  navLinks.querySelectorAll('a').forEach(function (a) {
    a.addEventListener('click', function () { navLinks.classList.remove('open'); });
  });
}

var d = new Date();
var stamp = 'AR-' + d.getFullYear().toString().slice(2) + (d.getMonth() + 1).toString().padStart(2, '0') +
  d.getDate().toString().padStart(2, '0') + '-' + Math.floor(100 + Math.random() * 900);
var ticketEl = document.getElementById('ticketNum');
if (ticketEl) ticketEl.textContent = stamp;

// Power quote: category group + pill picker
var pqGroups = document.querySelectorAll('.pq-group');
var pqPanels = document.querySelectorAll('.pq-subpanel');
var pqPills = document.querySelectorAll('.pq-pill');
var categoryInput = document.getElementById('categoryInput');
var pqSelectedLabel = document.getElementById('pqSelectedLabel');

pqGroups.forEach(function (btn) {
  btn.addEventListener('click', function () {
    var g = btn.getAttribute('data-group');
    pqGroups.forEach(function (b) { b.classList.toggle('active', b === btn); });
    pqPanels.forEach(function (p) { p.hidden = p.getAttribute('data-group-panel') !== g; });
  });
});

pqPills.forEach(function (pill) {
  pill.addEventListener('click', function () {
    pqPills.forEach(function (p) { p.classList.remove('active'); });
    pill.classList.add('active');
    var val = pill.getAttribute('data-value');
    if (categoryInput) categoryInput.value = val;
    if (pqSelectedLabel) pqSelectedLabel.textContent = 'Selected: ' + val;
  });
});

var quoteForm = document.querySelector('form.quote-form');
if (quoteForm) {
  quoteForm.addEventListener('submit', function (e) {
    e.preventDefault();

    var statusEl = quoteForm.querySelector('.form-status');
    var submitBtn = quoteForm.querySelector('button[type="submit"]');

    var isPickupCity = quoteForm.pickupCity !== undefined;
    var pickupVal = isPickupCity
      ? [quoteForm.pickupCity.value, quoteForm.pickupState.value].filter(Boolean).join(', ')
      : quoteForm.pickup.value;
    var dropoffVal = isPickupCity
      ? [quoteForm.dropoffCity.value, quoteForm.dropoffState.value].filter(Boolean).join(', ')
      : quoteForm.dropoff.value;

    var payload = {
      category: quoteForm.category.value,
      pickup: pickupVal,
      dropoff: dropoffVal,
      timing: quoteForm.timing.value,
      details: quoteForm.details.value,
      name: quoteForm.name.value,
      email: quoteForm.email.value,
      phone: quoteForm.phone.value || null,
      budget: quoteForm.budget ? (quoteForm.budget.value || null) : null,
      source_page: window.location.pathname.split('/').pop() || 'index.html'
    };

    var LANG = document.documentElement.lang;
    var ES = LANG === 'es';
    var MSG = LANG === 'vi' ? {
      choose: 'Vui lòng chọn bạn cần gì trước khi gửi.',
      busy: 'Đang gửi...',
      done: 'Đã nhận. Hãy kiểm tra email ngay: chúng tôi vừa gửi 3 câu hỏi nhanh để bắt đầu tìm người chạy việc cho bạn.',
      sent: 'Đã gửi',
      fail: 'Có lỗi khi gửi. Vui lòng email anyrunlogistics@gmail.com.'
    } : ES ? {
      choose: 'Por favor elija qué quiere enviar antes de continuar.',
      busy: 'Enviando...',
      done: 'Recibido. Revise su correo ahora: le enviamos 3 preguntas rápidas para empezar a buscar su runner.',
      sent: 'Enviada',
      fail: 'Algo salió mal al enviar. Por favor escriba a anyrunlogistics@gmail.com o llame al (602) 623-5550.'
    } : {
      choose: 'Please choose what\'s moving before submitting.',
      busy: 'Submitting...',
      done: 'Check your email now. We just sent you 3 quick questions so we can start finding your runner.',
      sent: 'Submitted',
      fail: 'Something went wrong submitting this. Please email anyrunlogistics@gmail.com directly for now.'
    };
    if (!submitBtn.getAttribute('data-label')) submitBtn.setAttribute('data-label', submitBtn.textContent);

    if (!payload.category) {
      if (statusEl) { statusEl.textContent = MSG.choose; statusEl.className = 'form-status err'; }
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = MSG.busy;
    if (statusEl) { statusEl.textContent = ''; statusEl.className = 'form-status'; }

    fetch(SUPABASE_URL + '/rest/v1/quote_requests', {
      method: 'POST',
      headers: {
        'apikey': SUPABASE_ANON_KEY,
        'Authorization': 'Bearer ' + SUPABASE_ANON_KEY,
        'Content-Type': 'application/json',
        'Prefer': 'return=minimal'
      },
      body: JSON.stringify(payload)
    })
      .then(function (res) {
        if (!res.ok) throw new Error('Request failed: ' + res.status);
        quoteForm.reset();
        if (statusEl) {
          statusEl.textContent = MSG.done;
          statusEl.className = 'form-status ok';
        }
        submitBtn.textContent = MSG.sent;
      })
      .catch(function () {
        if (statusEl) {
          statusEl.textContent = MSG.fail;
          statusEl.className = 'form-status err';
        }
        submitBtn.disabled = false;
        submitBtn.textContent = submitBtn.getAttribute('data-label') || 'Get My Quote';
      });
  });
}

// Simple first-party visit counter. No cookies, no IP stored, no third parties.
// Writes one row per page per browser tab session to the page_views table (insert-only via RLS).
(function () {
  try {
    var host = location.hostname;
    if (host !== 'anyrunlogistics.com' && host !== 'www.anyrunlogistics.com') return;
    if (location.search.indexOf('owner=1') !== -1) localStorage.setItem('ar_owner', '1');
    if (localStorage.getItem('ar_owner') === '1') return;
    if (navigator.webdriver) return;
    if (/bot|crawl|spider|slurp|headless|lighthouse/i.test(navigator.userAgent)) return;

    var page = location.pathname.split('/').pop() || 'index.html';
    var seenKey = 'ar_pv_' + page;
    if (sessionStorage.getItem(seenKey)) return;
    // Count only real people: search engine crawlers render pages but never scroll, tap, click or type.
    // (crawlers can scroll a page by script, so plain 'scroll' does not count; only trusted hand input does)
    var evs = ['pointerdown', 'touchstart', 'keydown', 'wheel', 'mousemove'], sent = false;
    function go(ev) {
      if (sent || (ev && ev.isTrusted === false)) return; sent = true;
      evs.forEach(function (n) { window.removeEventListener(n, go, true); });
      try { send(); } catch (e) {}
    }
    evs.forEach(function (n) { window.addEventListener(n, go, { capture: true, passive: true }); });
    function send() {
    sessionStorage.setItem(seenKey, '1');

    var sid = sessionStorage.getItem('ar_sid');
    if (!sid) {
      sid = Math.random().toString(36).slice(2) + Date.now().toString(36);
      sessionStorage.setItem('ar_sid', sid);
    }

    var ref = '';
    try { ref = document.referrer ? new URL(document.referrer).hostname : ''; } catch (e) {}
    if (ref === host) ref = '';

    fetch(SUPABASE_URL + '/rest/v1/page_views', {
      method: 'POST',
      keepalive: true,
      headers: {
        'apikey': SUPABASE_ANON_KEY,
        'Authorization': 'Bearer ' + SUPABASE_ANON_KEY,
        'Content-Type': 'application/json',
        'Prefer': 'return=minimal'
      },
      body: JSON.stringify({ page: page, referrer: ref || null, sid: sid, width: window.innerWidth })
    }).catch(function () {});
    }
  } catch (e) {}
})();
