const crypto = require('node:crypto');

const EXPORT_KINDS = ['activityTracker', 'movs', 'baParticipation', 'volunteers', 'mrest', 'sfm'];
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function sanitizePublicPublisher(raw) {
  return String(raw || '').replace(/\s*<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
}

function normIsoDate(v) {
  if (!v) return '';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  const s = String(v).trim().slice(0, 10);
  return ISO_DATE_RE.test(s) ? s : '';
}

function computeSnapshotEtag(payloadObj) {
  const hash = crypto.createHash('sha256').update(JSON.stringify(payloadObj || {})).digest('hex').slice(0, 16);
  return 'W/"' + hash + '"';
}

/**
 * Decides how an incoming municipality publish interacts with the existing live snapshot.
 *
 * Rules:
 *  - No existing snapshot or incoming pullDate > existing pullDate  -> 'advance'
 *  - incoming pullDate === existing pullDate                        -> 'merge' (merges per export kind)
 *  - incoming pullDate < existing pullDate:
 *      - default                                                    -> 'skip' (protects newer PEA pull)
 *      - role === 'rpmo' && overrideOlder === true                  -> 'override'
 */
function evaluateMunicipalPublish(existing, incoming, opts) {
  const o = opts || {};
  const inDate = normIsoDate(incoming && incoming.pullDate);
  if (!inDate) throw new Error('Invalid pullDate: expected YYYY-MM-DD.');
  const curDate = normIsoDate(existing && existing.latestPullDate);

  if (!existing || !curDate || inDate > curDate) {
    return {
      action: 'advance',
      reason: curDate ? ('Advances from ' + curDate + ' to ' + inDate) : ('Initial publish for ' + inDate),
      currentPullDate: curDate || null,
      incomingPullDate: inDate
    };
  }
  if (inDate === curDate) {
    return {
      action: 'merge',
      reason: 'Same pull date (' + inDate + '): merges included export kinds without duplicating trend history.',
      currentPullDate: curDate,
      incomingPullDate: inDate
    };
  }
  if (o.role === 'rpmo' && o.overrideOlder === true) {
    return {
      action: 'override',
      reason: 'RPMO override: replaces newer ' + curDate + ' snapshot with ' + inDate + '.',
      currentPullDate: curDate,
      incomingPullDate: inDate
    };
  }
  return {
    action: 'skip',
    reason: 'Kept newer existing pull (' + curDate + ' > ' + inDate + ').',
    currentPullDate: curDate,
    incomingPullDate: inDate
  };
}

/**
 * Merges a municipality's JSON snapshot payload on a same-day publish or partial upload,
 * preserving previously published export sections that were not part of the incoming upload.
 *
 * For example, if a PEA uploaded Activity Tracker + MOVs + MResT + SFM on Dec 14, and
 * RPMO later uploads a region-wide Activity Tracker on Dec 14, the PEA's MOVs/MResT/SFM
 * sections are retained rather than wiped.
 */
function mergeSnapshotPayload(prevPayload, nextPayload, incomingKinds) {
  const prev = (prevPayload && typeof prevPayload === 'object') ? prevPayload : {};
  const next = (nextPayload && typeof nextPayload === 'object') ? nextPayload : {};
  const kinds = new Set((incomingKinds || []).filter(k => EXPORT_KINDS.indexOf(k) !== -1));

  // If no export-kind metadata was supplied, trust nextPayload wholesale.
  if (!kinds.size) return Object.assign({}, prev, next);

  const merged = Object.assign({}, prev, next);
  // Keep previous module-specific summaries when their backing export wasn't included in this push.
  if (!kinds.has('movs') && prev.movSummary && !next.movSummary) {
    merged.movSummary = prev.movSummary;
  }
  if (!kinds.has('mrest') && !kinds.has('volunteers') && prev.mrestSummary) {
    merged.mrestSummary = prev.mrestSummary;
  }
  if (!kinds.has('volunteers') && prev.volunteerSummary) {
    merged.volunteerSummary = prev.volunteerSummary;
  }
  if (!kinds.has('sfm') && prev.sfmSummary) {
    merged.sfmSummary = prev.sfmSummary;
  }
  if (!kinds.has('baParticipation') && !kinds.has('activityTracker') && prev.hhSummary) {
    merged.hhSummary = prev.hhSummary;
  }

  // Merge v2 PII-free official snapshots by export-kind ownership
  if (prev.official || next.official) {
    const prevOff = (prev.official && typeof prev.official === 'object') ? prev.official : {};
    const nextOff = (next.official && typeof next.official === 'object') ? next.official : {};
    const off = Object.assign({}, prevOff, nextOff);
    if (!kinds.has('activityTracker') && !kinds.has('baParticipation')) {
      if (prevOff.tracker) off.tracker = prevOff.tracker;
      if (prevOff.dqa) off.dqa = prevOff.dqa;
    } else if (!kinds.has('activityTracker') && kinds.has('baParticipation') && prevOff.tracker && nextOff.tracker) {
      // Preserve prior attendance/dates while overlaying BA household quorum counts
      const mergedRows = Object.assign({}, prevOff.tracker.rows || {});
      const inRows = nextOff.tracker.rows || {};
      Object.keys(inRows).forEach(pk => {
        mergedRows[pk] = mergedRows[pk] ? Object.assign({}, mergedRows[pk]) : {};
        Object.keys(inRows[pk]).forEach(code => {
          const prevSlot = mergedRows[pk][code];
          const nextSlot = inRows[pk][code];
          if (Array.isArray(prevSlot) && Array.isArray(nextSlot) && !nextSlot[0]) {
            const copy = prevSlot.slice();
            copy[11] = nextSlot[11];
            copy[12] = nextSlot[12];
            copy[13] = nextSlot[13];
            copy[14] = nextSlot[14];
            mergedRows[pk][code] = copy;
          } else {
            mergedRows[pk][code] = nextSlot;
          }
        });
      });
      off.tracker = Object.assign({}, prevOff.tracker, nextOff.tracker, {
        baSource: !!(prevOff.tracker.baSource || nextOff.tracker.baSource),
        rows: mergedRows
      });
    }
    if (!kinds.has('movs') && prevOff.mov && !nextOff.mov) {
      off.mov = prevOff.mov;
    }
    if (!kinds.has('volunteers') && prevOff.cv && !nextOff.cv) {
      off.cv = prevOff.cv;
    }
    if (!kinds.has('mrest') && !kinds.has('volunteers') && prevOff.mrest && !nextOff.mrest) {
      off.mrest = prevOff.mrest;
    }
    if (!kinds.has('sfm') && prevOff.sfm && !nextOff.sfm) {
      off.sfm = prevOff.sfm;
    }
    off.v = Math.max(Number(prevOff.v) || 0, Number(nextOff.v) || 0, 2);
    merged.official = off;
  }

  // Merge per-export metadata map so the UI accurately reflects every export kind on file.
  merged.exports = Object.assign({}, prev.exports || {}, next.exports || {});
  return merged;
}

/**
 * Merges a flat trend_points record when an update lands on the same (muni_key, pull_date, stage)
 * so partial uploads do not zero out metrics belonging to unincluded export kinds.
 */
function mergeTrendPoint(prevRow, nextRow, incomingKinds) {
  if (!prevRow) return Object.assign({}, nextRow);
  const kinds = new Set((incomingKinds || []).filter(k => EXPORT_KINDS.indexOf(k) !== -1));
  if (!kinds.size) return Object.assign({}, prevRow, nextRow);

  const out = Object.assign({}, prevRow, nextRow);
  if (!kinds.has('movs')) {
    ['mov_ready_slots', 'mov_required', 'mov_submitted', 'mov_backlog'].forEach(k => {
      if (prevRow[k] !== undefined && prevRow[k] !== null && (nextRow[k] === 0 || nextRow[k] === null || nextRow[k] === undefined)) {
        out[k] = prevRow[k];
      }
    });
  }
  if (!kinds.has('mrest') && !kinds.has('volunteers')) {
    ['mrest_formed', 'mrest_kpi110_met', 'mrest_women_share', 'mrest_leader_share', 'mrest_blank_sex'].forEach(k => {
      if (prevRow[k] !== undefined) out[k] = prevRow[k];
    });
  }
  if (!kinds.has('volunteers')) {
    ['brest_formed_pct', 'cspmc_compliant_pct'].forEach(k => {
      if (prevRow[k] !== undefined) out[k] = prevRow[k];
    });
  }
  if (!kinds.has('sfm')) {
    ['sfm_open', 'sfm_overdue_eodb', 'sfm_resolved_pct', 'sfm_gaps'].forEach(k => {
      if (prevRow[k] !== undefined) out[k] = prevRow[k];
    });
  }
  return out;
}

/**
 * Checks whether a user is authorized to publish a given list of municipality keys.
 */
function authorizePublishTargets(user, items) {
  if (!user) return { ok: false, status: 401, error: 'Authentication required.' };
  if (user.role === 'viewer') return { ok: false, status: 403, error: 'Viewers cannot publish monitoring data.' };
  if (!Array.isArray(items) || !items.length) return { ok: false, status: 400, error: 'No municipal snapshots provided.' };
  if (user.role === 'pea_mdm') {
    if (!user.muniKey) return { ok: false, status: 403, error: 'Your account has no municipality assigned. Contact RPMO.' };
    const unauthorized = items.filter(it => it.muniKey !== user.muniKey);
    if (unauthorized.length) {
      return {
        ok: false,
        status: 403,
        error: 'PEA / MDM accounts can only publish their assigned municipality (' + user.muniKey + ').'
      };
    }
  }
  return { ok: true };
}

module.exports = {
  EXPORT_KINDS,
  sanitizePublicPublisher,
  normIsoDate,
  computeSnapshotEtag,
  evaluateMunicipalPublish,
  mergeSnapshotPayload,
  mergeTrendPoint,
  authorizePublishTargets
};
