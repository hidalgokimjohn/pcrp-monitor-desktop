// ===================================================================
// ACTIONS — one dispatcher for every data-act control in the app.
//
// Nine modules used to attach their own document-level click listener,
// each calling closest('[data-act]'), so every click in the app ran all
// nine. Nothing stopped two of them from answering the same action: the
// names only stayed apart because everyone remembered to prefix them.
//
// A module now declares the names it owns. Two modules claiming the same
// ground is a load-time error, an action nobody owns is reported instead
// of silently doing nothing, and one listener per event type finds the
// owner and calls only that module.
// ===================================================================

var ACTION_OWNERS = [];           // { owner, owns: [...], click, change, input }
var ACTION_UNOWNED = Object.create(null);   // reported once each

/** Does a pattern ('vol-' prefix, or an exact name) cover this action? */
function actionPatternCovers(pattern, act) {
  return pattern.charAt(pattern.length - 1) === '-' ? act.indexOf(pattern) === 0 : act === pattern;
}

/** Would two patterns ever answer the same action? */
function actionPatternsClash(a, b) {
  var aPrefix = a.charAt(a.length - 1) === '-', bPrefix = b.charAt(b.length - 1) === '-';
  if (aPrefix && bPrefix) return a.indexOf(b) === 0 || b.indexOf(a) === 0;
  if (aPrefix) return b.indexOf(a) === 0;
  if (bPrefix) return a.indexOf(b) === 0;
  return a === b;
}

/**
 * Claim a set of data-act names and say what to do with them.
 *
 *   registerActions('kpis.js', {
 *     owns: ['kpi-'],                       // trailing '-' is a prefix
 *     click: function (act, v, el, ev) { ... },
 *     change: function (act, v, el, ev) { ... }
 *   });
 *
 * Handlers are called only for actions this module owns, so they can drop
 * the closest() lookup and the prefix test they all used to start with.
 *
 * A control inside a dialog or a single container is often better served by a
 * listener on that element. Name those in `scoped` instead of `owns`: the
 * dispatcher leaves them alone, and the build guard still counts them as
 * accounted for, so it can tell a locally handled control from a dead one.
 */
function registerActions(owner, spec) {
  if (!owner) throw new Error('registerActions: every owner needs a name.');
  var owns = (spec && spec.owns) ? spec.owns.slice() : [];
  var scoped = (spec && spec.scoped) ? spec.scoped.slice() : [];
  var allNew = owns.concat(scoped);
  if (!allNew.length) throw new Error('registerActions: ' + owner + ' claims no actions.');
  for (var i = 0; i < allNew.length; i++) {
    for (var m = 0; m < i; m++) {
      if (actionPatternsClash(allNew[i], allNew[m])) {
        throw new Error('registerActions: ' + owner + ' claims "' + allNew[i] + '", which overlaps its own "' + allNew[m] + '".');
      }
    }
    for (var j = 0; j < ACTION_OWNERS.length; j++) {
      var existing = ACTION_OWNERS[j].owns.concat(ACTION_OWNERS[j].scoped);
      for (var k = 0; k < existing.length; k++) {
        if (actionPatternsClash(allNew[i], existing[k])) {
          throw new Error('registerActions: ' + owner + ' claims "' + allNew[i] + '", which ' +
            ACTION_OWNERS[j].owner + ' already covers with "' + existing[k] + '".');
        }
      }
    }
  }
  ACTION_OWNERS.push({ owner: owner, owns: owns, scoped: scoped,
    click: spec.click, change: spec.change, input: spec.input });
}

/** The module that owns this action, or null. */
function actionOwnerFor(act) {
  for (var i = 0; i < ACTION_OWNERS.length; i++) {
    for (var j = 0; j < ACTION_OWNERS[i].owns.length; j++) {
      if (actionPatternCovers(ACTION_OWNERS[i].owns[j], act)) return ACTION_OWNERS[i];
    }
  }
  return null;
}

/** Did some module declare this action as handled by its own element listener? */
function actionIsScoped(act) {
  for (var i = 0; i < ACTION_OWNERS.length; i++) {
    for (var j = 0; j < ACTION_OWNERS[i].scoped.length; j++) {
      if (actionPatternCovers(ACTION_OWNERS[i].scoped[j], act)) return true;
    }
  }
  return false;
}

/** Every pattern claimed, for the build guard and for debugging. */
function registeredActions() {
  var all = [];
  ACTION_OWNERS.forEach(function (o) {
    o.owns.forEach(function (p) { all.push({ pattern: p, owner: o.owner, dispatched: true }); });
    o.scoped.forEach(function (p) { all.push({ pattern: p, owner: o.owner, dispatched: false }); });
  });
  return all.sort(function (a, b) { return a.pattern < b.pattern ? -1 : a.pattern > b.pattern ? 1 : 0; });
}

function dispatchAction(kind, ev) {
  // A click is delegated: the target may be an icon or a span inside the button,
  // so walk up to the control. A change or input event is raised by the form
  // element itself, and the listeners this replaced read data-act straight off
  // the target — walking up there would fire a handler for a field that merely
  // sits inside a control, which never used to happen.
  var el = kind === 'click'
    ? (ev.target && ev.target.closest ? ev.target.closest('[data-act]') : null)
    : ev.target;
  if (!el || !el.getAttribute) return;
  var act = el.getAttribute('data-act');
  if (!act) return;
  var owner = actionOwnerFor(act);
  if (!owner) {
    // Declared as handled by its own element's listener: not ours, and not a
    // mistake either.
    if (actionIsScoped(act)) return;
    // A typo in a data-act, or a module that forgot to claim it. Silence here
    // is a control that does nothing when clicked, so say it once.
    if (!ACTION_UNOWNED[act]) {
      ACTION_UNOWNED[act] = true;
      if (typeof console !== 'undefined' && console.warn) console.warn('No module owns the action "' + act + '".');
    }
    return;
  }
  var fn = owner[kind];
  if (fn) fn(act, el.getAttribute('data-v'), el, ev);
}

if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('click', function (ev) { dispatchAction('click', ev); });
  document.addEventListener('change', function (ev) { dispatchAction('change', ev); });
  document.addEventListener('input', function (ev) { dispatchAction('input', ev); });
}
