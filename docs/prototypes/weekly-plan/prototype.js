/* global sessions */
const params = new URLSearchParams(location.search);
const concepts = {
  briefing: 'Your training week',
  measures: 'Week in minutes',
  session: 'Your weekly plan',
};
const scenarioLabels = {
  default: 'Training week',
  recorded: 'Recording without completion',
  insufficient: 'Insufficient evidence',
  missing: 'Missing session',
  empty: 'Empty week',
  unavailable: 'Unavailable week',
};
const concept = Object.hasOwn(concepts, params.get('concept')) ? params.get('concept') : 'briefing';
const scenario = Object.hasOwn(scenarioLabels, params.get('scenario')) ? params.get('scenario') : 'default';
const weekUnavailable = ['empty', 'unavailable'].includes(scenario);
const shortNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const dayNames = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const dateNames = ['Nov 30', 'Dec 1', 'Dec 2', 'Dec 3', 'Dec 4', 'Dec 5', 'Dec 6'];
const dates = ['2026-11-30', ...Array.from({ length: 6 }, (_, index) => `2026-12-0${index + 1}`)];
const days = sessions.map(session => session.day);
const today = 4;
const week = sessions.map((session, index) => {
  if (index === 5 && scenario === 'missing') return null;
  if (index === 0 && scenario === 'recorded') {
    const { completionSource, executionEvaluation, ...plan } = session;
    return { ...plan, completed: false };
  }
  if (index === 0 && scenario === 'insufficient') {
    return { ...session, executionEvaluation: { status: 'INSUFFICIENT_EVIDENCE' } };
  }
  return { ...session };
});
const requestedDay = days.indexOf(params.get('day'));
let selected = requestedDay >= 0 ? requestedDay : today;
const workout = document.querySelector('#workout');
const overview = document.querySelector('#overview');
const head = document.querySelector('#week-head');
const announcement = document.querySelector('#announcement');
const number = new Intl.NumberFormat('en', { maximumFractionDigits: 1 });
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const narrow = matchMedia('(max-width: 760px)');
const modalityLabels = { RUN: 'Run', STRENGTH: 'Strength', REST: 'Rest', MOBILITY: 'Mobility' };
const intensityLabels = { LOW: 'Low intensity', MODERATE: 'Moderate intensity', HIGH: 'High intensity' };
const verdicts = {
  durationExecution: ['Duration', { ON_TARGET: 'As planned', SHORTER: 'Shorter than planned', LONGER: 'Longer than planned', UNKNOWN: 'Not enough data' }],
  intensityExecution: ['Intensity', { ON_TARGET: 'As planned', TOO_HIGH: 'Higher than planned', TOO_LOW: 'Lower than planned', MIXED: 'Mixed', UNKNOWN: 'Not enough data' }],
  structureExecution: ['Structure', { AS_PLANNED: 'As planned', PARTIAL: 'Partly followed', OFF_PLAN: 'Different from plan', NOT_APPLICABLE: 'Not applicable', UNKNOWN: 'Not enough data' }],
};
const marks = {
  done: '<path d="m4 8 3 3 5-6"/>',
  manual: '<path d="m4 8 3 3 5-6"/>',
  recorded: '<path d="M2 9h3l2-5 2 8 2-4h3"/>',
  unconfirmed: '<path d="M6 6a2 2 0 0 1 4 0c0 1.5-2 2-2 3m0 2v.1"/>',
  rest: '<path d="M6 5v6m4-6v6"/>',
  upcoming: '<circle cx="8" cy="8" r="3"/>',
  missing: '<path d="M5 8h6"/>',
  key: '<path d="m8 2 6 6-6 6-6-6z"/>',
  arrow: '<path d="M3 8h10m-4-4 4 4-4 4"/>',
};

function icon(type) {
  return `<span class="mark ${type}" aria-hidden="true"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${marks[type]}</svg></span>`;
}

function state(session, index) {
  if (!session) return ['missing', 'No session available'];
  if (session.modality === 'REST') return ['rest', 'Rest'];
  if (session.completed === true) {
    return session.completionSource === 'MANUAL' ? ['manual', 'Marked complete'] : ['done', 'Completed'];
  }
  if (session.syncedActivity) return ['recorded', 'Activity recorded'];
  return index < today ? ['unconfirmed', 'Completion unconfirmed'] : ['upcoming', 'Planned'];
}

function evaluationFor(session) {
  return session?.completed === true && session.syncedActivity && session.modality === 'RUN' &&
    ['EASY', 'RECOVERY', 'LONG_RUN', 'TEMPO', 'VO2'].includes(session.type)
    ? session.executionEvaluation : undefined;
}

function renderHead() {
  const completed = week.filter(session => session?.modality !== 'REST' && session?.completed === true).length;
  const outstanding = week.filter((session, index) => index >= today && session && session.modality !== 'REST' &&
    session.completed !== true && !session.syncedActivity).length;
  head.innerHTML = `<div><h1>${concepts[concept]}</h1><p class="range">Nov 30 – Dec 6</p></div>
    ${weekUnavailable ? '' : `<div class="week-count" aria-label="${completed} completed, ${outstanding} still scheduled including today">
      <span>${icon('done')}<strong>${completed}</strong> complete</span><span>${icon('upcoming')}<strong>${outstanding}</strong> still scheduled</span>
    </div>`}`;
}

function scheduleTab(session, index) {
  const [kind, label] = state(session, index);
  const activity = session?.syncedActivity;
  const key = session?.role === 'KEY';
  const evaluation = evaluationFor(session);
  const title = session?.title ?? 'No session available';
  const duration = session && session.modality !== 'REST' ? session.durationMinutes : null;
  const recordTime = activity ? number.format(activity.durationMinutes) : '';
  const description = [dayNames[index], dateNames[index], index === today ? 'Today' : '', title,
    label, key ? 'Key session' : '', duration !== null ? `${duration} minutes planned` : '',
    activity ? `${recordTime} minutes recorded` : '', evaluation?.status === 'EVALUATED' ? `Execution score ${evaluation.score} out of 100` : ''].filter(Boolean).join(', ');
  return `<button type="button" class="day day-${kind}" id="day-${index}" data-index="${index}" data-today="${index === today}"
    role="tab" aria-controls="workout" aria-label="${description}" aria-selected="${selected === index}" tabindex="${selected === index ? 0 : -1}">
      ${concept === 'measures' ? `<span class="day-plot" aria-hidden="true">
        ${duration === null ? `<span class="zero">${icon(kind)}</span>` : `<span class="column planned" style="--size:${duration / 90 * 100}%"></span>`}
        ${activity ? `<span class="column actual" style="--size:${activity.durationMinutes / 90 * 100}%"></span>` : ''}
      </span>` : ''}
      <span class="day-date"><span>${shortNames[index]}</span><b>${index === 0 ? '30' : index}</b></span>
      <span class="day-name">${title}</span>
      <span class="day-meta">${icon(kind)}<span class="day-state">${label}</span>${activity && kind !== 'recorded' ? `<span class="has-recording">${icon('recorded')}<span class="sr-only">Recording</span></span>` : ''}</span>
      <span class="day-minutes">${duration === null ? '' : `${duration} min`}${evaluation?.status === 'EVALUATED' ? `<span class="day-score">${evaluation.score}/100</span>` : ''}</span>
      <span class="day-flags">${index === today ? '<span class="today-label">Today</span>' : ''}${key ? `<span class="key-label">${icon('key')}<span>Key</span></span>` : ''}</span>
    </button>`;
}

function renderOverview() {
  const tabs = week.map(scheduleTab);
  const statusKey = concept !== 'session' ? `<details class="status-key"><summary>Day symbols</summary>
    <ul>${[
      ['done', 'Completed'], ['manual', 'Marked complete'], ['recorded', 'Activity recorded'],
      ['unconfirmed', 'Completion unconfirmed'], ['rest', 'Rest'], ['upcoming', 'Planned'],
      ['missing', 'No session'], ['key', 'Key session'],
    ].map(([kind, label]) => `<li>${icon(kind)}${label}</li>`).join('')}</ul></details>` : '';
  const tabContent = concept === 'session'
    ? `<section class="week-part earlier" aria-label="Earlier this week"><h3>Earlier this week</h3>${tabs.slice(0, today).join('')}</section>
      <section class="week-part ahead" aria-label="Today and ahead"><h3>Today and ahead</h3>${tabs.slice(today).join('')}</section>`
    : tabs.join('');
  overview.innerHTML = `<header class="overview-head"><h2 id="schedule-title">${concept === 'measures' ? 'Daily minutes' : 'Week at a glance'}</h2>
    <div class="overview-tools">${concept === 'measures' ? '<div class="legend"><span><i class="planned"></i>Planned</span><span><i class="actual"></i>Recorded</span></div>' : ''}${statusKey}</div></header>
    <div class="week-tabs" role="tablist" aria-label="Training days" ${concept === 'briefing' && !narrow.matches ? 'aria-orientation="vertical"' : ''}>
      ${concept === 'measures' ? '<div class="plot-axis" aria-hidden="true"><span>90</span><span>60</span><span>30</span><span>0</span></div>' : ''}
      ${tabContent}
    </div>`;
}

function renderDuration(session) {
  if (!session || session.modality === 'REST') {
    return `<div class="measure-empty">${icon(session ? 'rest' : 'missing')}<p>${session ? 'No training scheduled' : 'No duration available'}</p></div>`;
  }
  const planned = session.durationMinutes;
  const activity = session.syncedActivity;
  const ticks = [0, 30, 60, 90];
  const bar = (label, minutes, style) => `<div class="duration-row"><dt>${label}</dt><dd>
    <span class="track" aria-hidden="true"><i class="${style}" style="--size:${minutes / 90 * 100}%"></i></span>
    <strong>${number.format(minutes)} <small>min</small></strong></dd></div>`;
  return `<div class="measure-content"><dl class="duration" aria-label="Session duration">
      ${bar('Planned', planned, 'planned')}${activity ? bar('Recorded', activity.durationMinutes, 'actual') : ''}
    </dl><div class="measure-axis" aria-hidden="true">${ticks.map((tick, index) => `<span>${tick}${index === 3 ? ' min' : ''}</span>`).join('')}</div>
    ${activity ? `<p class="distance"><strong>${number.format(activity.distanceKm)} km</strong> recorded on ${activity.provider === 'STRAVA' ? 'Strava' : 'Intervals.icu'}</p>` : ''}</div>`;
}

function renderGuide(session, index) {
  if (!session) return '<div class="plan-copy"><h3>Training plan</h3><p>This day has no workout details.</p></div>';
  const parts = session.instructions?.split('\n').map(line => `<p>${line}</p>`).join('');
  const focus = session.strengthFocus?.map(item => `<li>${item}</li>`).join('');
  const guide = parts || (focus && `<ul>${focus}</ul>`) || (session.notes && `<p>${session.notes}</p>`) || '<p>Workout instructions unavailable.</p>';
  const note = parts || focus ? session.notes : null;
  const originalPlan = `<div class="plan-copy">${guide}</div>`;
  const rest = session.modality === 'REST';
  const evaluation = evaluationFor(session);
  const context = evaluation?.status === 'EVALUATED' && evaluation.intensityExecution === 'TOO_HIGH'
    ? `<p class="coach-cue">For the next easy run, keep the effort conversational.</p>`
    : session.placementReason ? `<p>${session.placementReason}</p>` : '';
  return `<div class="plan-guide">
    ${session.syncedActivity ? `<details><summary>Original plan</summary>${originalPlan}</details>` : `<h3>${rest ? 'Recovery' : 'The plan'}</h3>${originalPlan}`}
    </div><aside class="coach-note"><h3>${index === today ? 'Coach’s focus' : 'Coach’s note'}</h3>${context}${note ? `<p>${note}</p>` : ''}</aside>`;
}

function renderFeedback(session) {
  if (!session?.syncedActivity) return '';
  const evaluation = evaluationFor(session);
  if (evaluation?.status === 'EVALUATED') {
    return `<section class="feedback" aria-label="Compared with plan"><div class="feedback-score"><h3>Compared with plan</h3>
       <p><strong>${evaluation.score}</strong><span> / 100</span></p><span class="descriptor">Execution score</span></div>
       <dl>${Object.entries(verdicts).map(([field, [label, labels]]) => `<div data-verdict="${evaluation[field]}"><dt>${label}</dt><dd>${labels[evaluation[field]]}</dd></div>`).join('')}</dl></section>`;
  }
  const note = evaluation?.status === 'INSUFFICIENT_EVIDENCE' ? 'Not enough activity data to evaluate this workout.' :
    session.completed === true ? 'No execution evaluation available.' : 'Activity recorded. Completion remains unconfirmed.';
  return `<section class="feedback feedback-empty"><h3>Compared with plan</h3><p>${note}</p></section>`;
}

function nextAction(session) {
  const nextIndex = week.findIndex((entry, index) => index > today && entry && entry.modality !== 'REST' && entry.completed !== true && !entry.syncedActivity);
  const next = week[nextIndex];
  let button = '';
  if (selected !== today) button = '<button type="button" data-select="today" class="primary">Return to today</button>';
  else if (session && typeof session.completed === 'boolean' && session.modality !== 'REST') {
    button = `<button type="button" data-complete class="primary">${icon(session.completed ? 'manual' : 'done')}${session.completed ? 'Undo completion' : 'Mark as complete'}</button>`;
  }
  const alternative = selected === today ? '' : session && typeof session.completed === 'boolean' && session.modality !== 'REST'
    ? `<button type="button" data-complete class="secondary">${session.completed ? 'Undo completion' : 'Mark as complete'}</button>` : '';
  return `<footer class="workout-actions"><div class="completion-actions">${button}${alternative}</div>
    ${next ? `<button type="button" class="next" data-select="${nextIndex}"><span>Next after today · ${shortNames[nextIndex]}</span><strong>${next.title}</strong>${icon('arrow')}</button>` : ''}</footer>`;
}

function renderWorkout(animate = false) {
  const session = week[selected];
  const [kind, label] = state(session, selected);
  const title = session?.title || 'No session available';
  const meta = session && session.modality !== 'REST' ? [modalityLabels[session.modality], intensityLabels[session.intensityCategory]].filter(Boolean).join(' · ') : '';
  workout.setAttribute('aria-labelledby', `day-${selected}`);
  workout.innerHTML = `<div class="workout-interior${animate ? ' is-changing' : ''}">
    <header class="workout-head">
      <div class="workout-identity">
        <div class="workout-topline"><time datetime="${dates[selected]}">${dayNames[selected]}, ${dateNames[selected]}</time>${selected === today ? '<span class="today-label">Today</span>' : ''}</div>
        <h2 tabindex="-1">${title}</h2>
        <div class="workout-status">${icon(kind)}<strong>${label}</strong>${meta ? `<span>${meta}</span>` : ''}${session?.role === 'KEY' ? `<span class="key-label">${icon('key')}<span>Key session</span></span>` : ''}</div>
      </div>
      ${renderDuration(session)}
    </header>
    <div class="workout-body">${renderFeedback(session)}<div class="guidance">${renderGuide(session, selected)}</div>${nextAction(session)}</div>
  </div>`;
}

function select(index, source) {
  if (index === selected) return;
  selected = index;
  overview.querySelectorAll('[role="tab"]').forEach((tab, tabIndex) => {
    tab.setAttribute('aria-selected', String(tabIndex === index));
    tab.tabIndex = tabIndex === index ? 0 : -1;
  });
  renderWorkout(true);
  updateConceptLinks();
  const tab = document.querySelector(`#day-${index}`);
  if (source === 'keyboard') tab.focus({ preventScroll: true });
  else if (source === 'action' || concept === 'session' || narrow.matches) focusWorkout();
}

function focusWorkout() {
  workout.querySelector('h2').focus({ preventScroll: true });
  workout.scrollIntoView({ behavior: motion.matches ? 'instant' : 'smooth', block: 'start' });
}

function toggleCompletion() {
  const session = week[selected];
  if (!session || typeof session.completed !== 'boolean') return;
  session.completed = !session.completed;
  session.completionSource = session.completed ? 'MANUAL' : undefined;
  announcement.textContent = session.completed ? `${session.title} marked complete.` : `Completion undone for ${session.title}.`;
  renderHead();
  refreshTabs();
  renderWorkout();
  workout.querySelector('[data-complete]').focus({ preventScroll: true });
}

function refreshTabs() {
  overview.querySelectorAll('[data-index]').forEach((tab, index) => {
    const updated = document.createElement('template');
    updated.innerHTML = scheduleTab(week[index], index);
    tab.replaceWith(updated.content);
  });
}

function updateConceptLinks() {
  document.querySelectorAll('[data-concept]').forEach(link => {
    const name = link.dataset.concept;
    const query = new URLSearchParams({ concept: name });
    if (scenario !== 'default') query.set('scenario', scenario);
    if (selected !== today) query.set('day', days[selected]);
    link.href = `?${query}`;
    if (name === concept) link.setAttribute('aria-current', 'page');
  });
}

function links() {
  updateConceptLinks();
  document.querySelector('#scenarios').innerHTML = Object.entries(scenarioLabels).map(([name, label]) => {
    const query = new URLSearchParams({ concept, scenario: name });
    if (name === 'recorded' || name === 'insufficient') query.set('day', 'MON');
    if (name === 'missing') query.set('day', 'SAT');
    return `<a href="?${query}"${name === scenario ? ' aria-current="page"' : ''}>${label}</a>`;
  }).join('');
}

function renderUnavailable() {
  overview.hidden = true;
  workout.removeAttribute('role');
  workout.innerHTML = `<div class="availability"><h2>${scenario === 'empty' ? 'No plan available' : 'Couldn’t load the week'}</h2>
    <p>${scenario === 'empty' ? 'There’s no training plan for this week.' : 'Try again to reopen this week’s plan.'}</p>
    <a class="primary" href="?concept=${concept}">${scenario === 'empty' ? 'Open sample week' : 'Try again'}</a></div>`;
  document.querySelector('#workspace').classList.add('single');
}

document.body.dataset.concept = concept;
if (concept === 'session') workout.after(overview);
links();
renderHead();
if (weekUnavailable) renderUnavailable();
else {
  renderOverview();
  renderWorkout();
  narrow.addEventListener('change', () => {
    const tablist = overview.querySelector('[role="tablist"]');
    if (concept === 'briefing' && !narrow.matches) tablist.setAttribute('aria-orientation', 'vertical');
    else tablist.removeAttribute('aria-orientation');
  });
  overview.addEventListener('click', event => {
    const tab = event.target.closest('[data-index]');
    if (tab) select(Number(tab.dataset.index), event.detail === 0 ? 'keyboard' : 'pointer');
  });
  overview.addEventListener('keydown', event => {
    if (!event.target.matches('[role="tab"]')) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      focusWorkout();
      return;
    }
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step && !['Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const last = days.length - 1;
    const index = event.key === 'Home' ? 0 : event.key === 'End' ? last : (selected + step + days.length) % days.length;
    select(index, 'keyboard');
  });
  workout.addEventListener('click', event => {
    const control = event.target.closest('button');
    if (!control) return;
    if (control.hasAttribute('data-complete')) toggleCompletion();
    else if (control.dataset.select) select(control.dataset.select === 'today' ? today : Number(control.dataset.select), 'action');
  });
}
