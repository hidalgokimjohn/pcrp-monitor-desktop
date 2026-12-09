// ===================================================================
// CORE — the small shared helpers every page uses.
//
// Materialised from vendor/monitor/JS_Core.html, which the build used to
// parse by brace-matching at build time. vendor/monitor/ is edited here
// now, so these live as real source instead. Keep them in step with
// JS_Core.html by hand if that file is ever refreshed upstream.
// ===================================================================

function esc(s) {
  return String(s === null || s === undefined ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
function n(v) { return (v === null || v === undefined) ? '' : Number(v).toLocaleString(); }
function pct(v, dp) {
  if (v === null || v === undefined) return '—';
  var val = Number(v) * 100;
  if (isNaN(val)) return '—';
  if (val <= 0) return '0.0%';
  if (val >= 100) return '100.0%';
  var places = (dp === undefined ? 1 : dp);
  var factor = Math.pow(10, places);
  var truncated = Math.floor(val * factor) / factor;
  return truncated.toFixed(places) + '%';
}
function normSearch(s) {
  if (!s) return '';
  return String(s)
    .toLowerCase()
    .replace(/ñ/g, 'n')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}
function labelFor(code) {
  var o = S.overview, out = code;
  if (o && o.activities && Array.isArray(o.activities)) {
    o.activities.forEach(function (a) { if (a.code === code) out = a.label; });
  }
  if (o && o.volunteers && String(code).indexOf('CV_') === 0) {
    (o.volunteers.bodies || []).forEach(function (b) { if ('CV_' + b.code === code) out = '1st BA volunteers · ' + b.short; });
  }
  return out;
}
