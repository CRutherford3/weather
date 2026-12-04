/* Cross-promo ads for DopplerIQ, ClaimSheet and DialCheck.
   Same file on all three sites. Drop <div class="xpromo-slot" data-rotate="claimsheet,doppleriq"></div>
   (or data-brand="doppleriq" / "dialcheck" / "any") anywhere and include this script.
   data-size="wide" (default), "box" or "mini" picks the layout.
   Photos are public domain (NOAA, FEMA, BLM) from Wikimedia Commons. */
(function () {
  var SRC = (location.hostname.indexOf('claimsheet') > -1) ? 'claimsheet'
    : (location.hostname.indexOf('weather') > -1 || location.hostname.indexOf('doppler') > -1) ? 'doppleriq' : 'dialcheck';
  function photo(file) { return /^https?:/.test(file) ? file : 'https://commons.wikimedia.org/wiki/Special:FilePath/' + file + '?width=960'; }

  var ADS = {
    doppleriq: {
      url: 'https://doppleriq.app/', name: 'DopplerIQ', color: '#2563eb',
      items: [
        { tag: 'Severe weather', img: 'Dszpics1.jpg', h: 'Stay aware of severe weather.', s: 'Live radar, tornado warnings and alerts for where you are.', cta: 'Open live radar' },
        { tag: 'Pro radar', img: 'Supercell7_-_NOAA.jpg', h: 'Try a professional weather app.', s: 'Doppler velocity, storm tracks and the radar the pros use.', cta: 'Try DopplerIQ' },
        { tag: 'Lightning', img: 'Lightning_NOAA.jpg', h: 'Lightning close by? Know first.', s: 'Lightning and storm alerts for the places you care about.', cta: 'Get alerts' },
        { tag: 'Hail', img: 'Hailstorm.jpg', h: 'Hail on the way?', s: 'See hail cores on live radar before they reach you.', cta: 'Check the radar' },
        { tag: 'Wildfire', img: 'Deerfire.jpg', h: 'Fires and smoke, on one map.', s: 'Track wildfires, smoke and air quality live.', cta: 'See the map' },
        { tag: 'Hurricanes', img: 'Effects_of_Hurricane_Charley_from_FEMA_Photo_Library_7.jpg', h: 'Hurricane season? Be ready.', s: 'Live cones, tracks and spaghetti models in one app.', cta: 'Track storms' },
        { tag: 'Tornado warnings', img: 'Isolated_supercell_-_NOAA.jpg', h: 'Seconds matter. Get the warning.', s: 'Tornado and severe thunderstorm warnings drawn right on the map.', cta: 'See warnings now' },
        { tag: 'Live radar', img: 'Supercell7_-_NOAA.jpg', h: 'Radar that keeps up with the storm.', s: 'Velocity, echo tops, rain rate and more.', cta: 'Open DopplerIQ' }
      ]
    },
    claimsheet: {
      url: 'https://claimsheet.io/', name: 'ClaimSheet', color: '#16a34a',
      items: [
        { tag: 'Storm ready', img: 'Isolated_supercell_-_NOAA.jpg', h: 'Be prepared for when the weather strikes.', s: 'Make your home inventory now, before you ever need it.', cta: 'Get storm ready' },
        { tag: 'Tornado damage', img: 'FEMA_-_44359_-_Oklahoma_tornado_destroyed_home.jpg', h: 'Tornado took your stuff?', s: 'List everything you lost in one place. Adjuster-ready.', cta: 'Start my list' },
        { tag: 'Hurricane damage', img: 'Effects_of_Hurricane_Charley_from_FEMA_Photo_Library_7.jpg', h: "Don't leave money on the table.", s: 'Every item counts. Build your contents list tonight.', cta: 'Start my list' },
        { tag: 'Storm damage', img: 'Hurricane_damage_to_mobile_home_in_Davie_Florida.jpg', h: 'Storm damage? Get your claim ready.', s: 'Photos, prices and ages for every item, organized.', cta: 'Start my list' },
        { tag: 'Hail damage', img: 'Golf_ball_sized_hail_-_NOAA.jpg', h: 'Hail damage? Document it right.', s: 'Your adjuster will want a list. Make it in minutes.', cta: 'Start my list' },
        { tag: 'Fire loss', img: 'Deerfire.jpg', h: 'Lost it all in a fire?', s: 'Rebuild your contents list room by room, item by item.', cta: 'Start my list' },
        { tag: 'From an adjuster', img: 'Effects_of_Hurricane_Charley_from_FEMA_Photo_Library_7.jpg', h: 'Built by a former claims adjuster.', s: 'Snap a photo and we fill in the item, brand and price.', cta: 'Try ClaimSheet' },
        { tag: 'Tree damage', img: 'Hurricane_damage_to_mobile_home_in_Davie_Florida.jpg', h: 'Tree came through the roof?', s: 'Get every damaged item on paper before cleanup starts.', cta: 'Start my list' }
      ]
    },
    dialcheck: {
      url: 'https://dialcheck.io/', name: 'DialCheck', color: '#f2a516',
      items: [
        { tag: 'Number lookup', h: 'Who keeps calling you?', s: 'Look up any number. See spam reports first.', cta: 'Check a number', caller: 'Unknown', label: 'Spam Risk' },
        { tag: 'Scam alert', h: 'Spam or legit? Check it.', s: 'Thousands of scam and robocall numbers reported.', cta: 'Look it up', caller: '(478) 555-0193', label: 'Possible Scam' },
        { tag: 'Caller ID', h: "Don't answer blind.", s: 'Caller name, carrier and spam reports in seconds.', cta: 'Check a number', caller: 'No Caller ID', label: 'Reported 42 times' },
        { tag: 'Robocalls', h: 'Tired of robocalls?', s: 'See if a number is a known robocaller before you pick up.', cta: 'Check it', caller: '(800) 555-0148', label: 'Robocall' },
        { tag: 'Missed call', h: 'Missed a call? See who it was.', s: 'Reverse phone lookup. No sign-up.', cta: 'Look it up', caller: '(321) 555-0172', label: 'Unknown Caller' },
        { tag: 'Scam alert', h: 'Is that call a scam?', s: 'Check spam reports from people who got the same call.', cta: 'Check a number', caller: 'Spam Likely', label: 'Reported 118 times' },
        { tag: 'Caller ID', img: 'https://dialcheck.io/img/ad-safe-call.webp', pos: 'center 30%', h: "Know who's calling before you pick up.", s: 'Free reverse phone lookup for any US number.', cta: 'Search a number' },
        { tag: 'Scam alert', img: 'https://dialcheck.io/img/ad-scam-likely.webp', pos: 'center 85%', h: 'Got a call that felt off?', s: 'Check it free before you call back.', cta: 'Check a number' },
        { tag: 'Number lookup', img: 'https://dialcheck.io/img/ad-id-scan.webp', pos: 'center 40%', h: 'Texting someone new? Check them first.', s: 'See the line type and location of any US number.', cta: 'Look up a number' }
      ]
    }
  };

  var CSS = '.xp-ad{position:relative;display:block;overflow:hidden;border-radius:16px;color:#fff!important;text-decoration:none!important;background:#0b1220;min-height:180px;box-shadow:0 10px 30px rgba(0,0,0,.28);isolation:isolate;font-family:inherit;transition:transform .2s,box-shadow .2s}'
    + '.xp-ad:hover{transform:translateY(-2px);box-shadow:0 16px 40px rgba(0,0,0,.35)}'
    + '.xp-ad .xp-bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:-2;transform:scale(1.02);transition:transform 6s ease}'
    + '.xp-ad:hover .xp-bg{transform:scale(1.08)}'
    + '.xp-ad:after{content:"";position:absolute;inset:0;z-index:-1;background:linear-gradient(90deg,rgba(5,8,15,.92) 0%,rgba(5,8,15,.72) 45%,rgba(5,8,15,.15) 100%)}'
    + '.xp-body{position:relative;display:grid;gap:6px;align-content:center;padding:20px 22px;max-width:62%;min-height:inherit;box-sizing:border-box}'
    + '.xp-tag{justify-self:start;white-space:nowrap;max-width:100%;overflow:hidden;text-overflow:ellipsis;box-sizing:border-box;font:800 10.5px/1 system-ui,sans-serif;letter-spacing:.12em;text-transform:uppercase;padding:6px 9px;border-radius:999px;background:var(--xp);color:#fff}'
    + '.xp-h{font-weight:800;font-size:clamp(19px,2.3vw,26px);line-height:1.12;letter-spacing:-.01em;text-shadow:0 2px 10px rgba(0,0,0,.4)}'
    + '.xp-s{font-size:14px;line-height:1.4;color:rgba(255,255,255,.86)}'
    + '.xp-cta{justify-self:start;margin-top:6px;font-weight:800;font-size:14px;padding:10px 16px;border-radius:10px;background:var(--xp);color:#fff;box-shadow:0 4px 14px rgba(0,0,0,.3)}'
    + '.xp-brand{position:absolute;right:12px;bottom:10px;font:700 11px/1 system-ui,sans-serif;letter-spacing:.06em;color:rgba(255,255,255,.75)}'
    + '.xp-adlabel{position:absolute;right:12px;top:10px;font:600 9px/1 system-ui,sans-serif;letter-spacing:.1em;text-transform:uppercase;color:rgba(255,255,255,.6)}'
    + '.xp-ad.xp-dial{background:radial-gradient(120% 140% at 100% 0%,#3b2a06 0%,#120d03 55%,#0a0a0a 100%)}'
    + '.xp-ad.xp-dial:after{display:none}'
    + '.xp-phone{position:absolute;right:26px;top:16px;bottom:16px;transform:rotate(4deg);width:124px;max-height:250px;box-sizing:border-box;border-radius:26px;background:#111;border:4px solid #2a2a2a;box-shadow:0 18px 40px rgba(0,0,0,.6);display:grid;align-content:start;justify-items:center;padding-top:34px;gap:4px;text-align:center}'
    + '.xp-phone b{font-size:14px}.xp-phone i{font-style:normal;font-size:10.5px;font-weight:700;color:#fff;background:#dc2626;padding:3px 7px;border-radius:999px}'
    + '.xp-phone .xp-btns{position:absolute;bottom:18px;display:flex;gap:26px}.xp-phone .xp-btns span{width:30px;height:30px;border-radius:50%;background:#ef4444}.xp-phone .xp-btns span+span{background:#22c55e}'
    + '.xp-ad.xp-box{min-height:250px}.xp-ad.xp-box .xp-body{max-width:none;align-content:end;padding:18px}.xp-ad.xp-box:after{background:linear-gradient(0deg,rgba(5,8,15,.95) 0%,rgba(5,8,15,.6) 55%,rgba(5,8,15,.1) 100%)}'
    + '.xp-ad.xp-box .xp-phone{top:12px;bottom:auto;height:96px;width:118px;padding-top:12px;right:14px;border-radius:18px}.xp-ad.xp-box .xp-phone b{font-size:12px}.xp-ad.xp-box .xp-phone i{font-size:9.5px}.xp-ad.xp-box .xp-phone .xp-btns{display:none}'
    + '.xp-ad.xp-mini{min-height:0;height:100%;border-radius:12px}.xp-ad.xp-mini .xp-body{max-width:none;padding:8px 12px;gap:2px}.xp-ad.xp-mini .xp-s,.xp-ad.xp-mini .xp-tag,.xp-ad.xp-mini .xp-brand,.xp-ad.xp-mini .xp-phone,.xp-ad.xp-mini .xp-adlabel{display:none}.xp-ad.xp-mini .xp-h{font-size:14px}.xp-ad.xp-mini .xp-cta{margin:0;padding:0;background:none;box-shadow:none;font-size:12px;color:var(--xp)}'
    + '.xp-row{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:16px}'
    + '.xp-stage{display:grid}.xp-stage>.xp-ad{grid-area:1/1;transition:opacity .6s ease,transform .2s,box-shadow .2s}.xp-stage>.xp-ad.xp-in,.xp-stage>.xp-ad.xp-out{opacity:0}'
    + '@media (max-width:560px){.xp-body{max-width:none;padding-top:70px}.xp-ad:after{background:linear-gradient(0deg,rgba(5,8,15,.95) 0%,rgba(5,8,15,.75) 55%,rgba(5,8,15,.2) 100%)}.xp-ad.xp-dial .xp-body{padding-top:20px}.xp-ad.xp-dial .xp-body{max-width:60%}.xp-phone{width:100px;right:12px}.xp-h{font-size:20px}}';

  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  var used = {};
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  // Build a rotation list. Several brands are interleaved: A, B, A, B...
  function pool(brands) {
    var lists = brands.map(function (br) { return shuffle(ADS[br].items.map(function (it) { return { b: br, a: it }; })); });
    var out = [], max = Math.max.apply(null, lists.map(function (l) { return l.length; }));
    for (var i = 0; i < max; i++) for (var k = 0; k < lists.length; k++) if (lists[k][i]) out.push(lists[k][i]);
    // avoid showing the same creative as another slot on first paint
    for (var n = 0; n < out.length; n++) { var key = out[0].b + out[0].a.h; if (!used[key]) { used[key] = 1; break; } out.push(out.shift()); }
    return out;
  }
  function card(br, a, size) {
    var b = ADS[br], href = b.url + '?s=' + SRC;
    return '<a class="xp-ad xp-' + size + (br === 'dialcheck' && a.caller ? ' xp-dial' : '') + '" style="--xp:' + b.color + '" href="' + href + '" target="_blank" rel="noopener">'
      + (a.img ? '<img class="xp-bg" alt="" src="' + photo(a.img) + '"' + (a.pos ? ' style="object-position:' + a.pos + '"' : '') + ' onerror="this.remove()">' : '')
      + (a.caller ? '<span class="xp-phone" aria-hidden="true"><small style="font-size:9.5px;color:#aaa">incoming call</small><b>' + esc(a.caller) + '</b><i>' + esc(a.label) + '</i><span class="xp-btns"><span></span><span></span></span></span>' : '')
      + '<span class="xp-adlabel">Ad</span>'
      + '<span class="xp-body"><span class="xp-tag">' + b.name + ' &middot; ' + esc(a.tag) + '</span><span class="xp-h">' + esc(a.h) + '</span><span class="xp-s">' + esc(a.s) + '</span><span class="xp-cta">' + esc(a.cta) + ' &rsaquo;</span></span>'
      + '</a>';
  }
  function render(el) {
    var spec = el.getAttribute('data-rotate') || el.getAttribute('data-brand') || 'any', brands;
    if (spec === 'any') brands = ['doppleriq', 'claimsheet', 'dialcheck'].filter(function (x) { return x !== SRC; });
    else brands = spec.split(',').map(function (x) { return x.trim(); }).filter(function (x) { return ADS[x]; });
    if (!brands.length) return;
    var list = pool(brands), size = el.getAttribute('data-size') || 'wide', i = 0;
    el.classList.add('xp-stage');
    el.innerHTML = card(list[0].b, list[0].a, size);
    if (list.length < 2) return;
    var every = +(el.getAttribute('data-every') || 8000), paused = false, visible = true;
    el.addEventListener('mouseenter', function () { paused = true; });
    el.addEventListener('mouseleave', function () { paused = false; });
    if ('IntersectionObserver' in window) new IntersectionObserver(function (e) { visible = e[0].isIntersecting; }).observe(el);
    function preload(k) { var it = list[k % list.length].a; if (it.img) { var im = new Image(); im.src = photo(it.img); } }
    preload(1);
    setInterval(function () {
      if (paused || !visible || document.hidden) return;
      i = (i + 1) % list.length;
      var old = el.firstElementChild, tmp = document.createElement('div');
      tmp.innerHTML = card(list[i].b, list[i].a, size);
      var nu = tmp.firstElementChild; nu.classList.add('xp-in');
      el.appendChild(nu);
      requestAnimationFrame(function () { requestAnimationFrame(function () { nu.classList.remove('xp-in'); if (old) old.classList.add('xp-out'); }); });
      setTimeout(function () { if (old && old.parentNode) old.parentNode.removeChild(old); }, 700);
      preload(i + 1);
    }, every);
  }
  function run(root) {
    if (!document.getElementById('xp-css')) { var s = document.createElement('style'); s.id = 'xp-css'; s.textContent = CSS; document.head.appendChild(s); }
    var slots = (root || document).querySelectorAll('.xpromo-slot:not([data-done])');
    for (var i = 0; i < slots.length; i++) { slots[i].setAttribute('data-done', '1'); render(slots[i]); }
  }
  window.XPromo = { run: run, ads: ADS, photo: photo };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { run(); }); else run();
})();
