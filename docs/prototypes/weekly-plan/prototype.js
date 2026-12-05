/* global sessions */
const params = new URLSearchParams(location.search);
const scenarioLabels = {
  default: 'Training week',
  recorded: 'Recording without completion',
  insufficient: 'Insufficient evidence',
  missing: 'Missing session',
  empty: 'Empty week',
  unavailable: 'Unavailable week',
};
const scenario = Object.hasOwn(scenarioLabels, params.get('scenario')) ? params.get('scenario') : 'default';
const weekUnavailable = ['empty', 'unavailable'].includes(scenario);
const shortNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const dayNames = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const dateNames = ['Nov 30', 'Dec 1', 'Dec 2', 'Dec 3', 'Dec 4', 'Dec 5', 'Dec 6'];
const dates = ['2026-11-30', ...Array.from({ length: 6 }, (_, index) => `2026-12-0${index + 1}`)];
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
const requestedDay = sessions.findIndex(session => session.day === params.get('day'));
let selected = requestedDay >= 0 ? requestedDay : today;
const workout = document.querySelector('#workout');
const overview = document.querySelector('#overview');
const tabs = overview.querySelector('.week-tabs');
const scheduleToggle = overview.querySelector('.schedule-toggle');
const progress = document.querySelector('#week-progress');
const announcement = document.querySelector('#announcement');
const number = new Intl.NumberFormat('en', { maximumFractionDigits: 1 });
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const compact = matchMedia('(max-width: 860px)');
const modalityLabels = { RUN: 'Run', STRENGTH: 'Strength', REST: 'Rest', MOBILITY: 'Mobility' };
const intensityLabels = { LOW: 'Low intensity', MODERATE: 'Moderate intensity', HIGH: 'High intensity' };
const verdicts = {
  durationExecution: ['Duration', { ON_TARGET: 'On target', SHORTER: 'Shorter than planned', LONGER: 'Longer than planned', UNKNOWN: 'Not enough data' }],
  intensityExecution: ['Intensity', { ON_TARGET: 'On target', TOO_HIGH: 'Higher than planned', TOO_LOW: 'Lower than planned', MIXED: 'Mixed', UNKNOWN: 'Not enough data' }],
  structureExecution: ['Structure', { AS_PLANNED: 'As planned', PARTIAL: 'Partly followed', OFF_PLAN: 'Different from plan', NOT_APPLICABLE: 'Not applicable', UNKNOWN: 'Not enough data' }],
};
const marks = {
  done: '<path d="m3.5 8 3 3 6-6"/>',
  manual: '<path d="m3.5 8 3 3 6-6"/>',
  recorded: '<path d="M2 9h3l2-5 2 8 2-4h3"/>',
  unconfirmed: '<path d="M6 6a2 2 0 0 1 4 0c0 1.5-2 2-2 3m0 2v.1"/>',
  rest: '<path d="M6 5v6m4-6v6"/>',
  upcoming: '<circle cx="8" cy="8" r="3"/>',
  missing: '<path d="M5 8h6"/>',
  key: '<path d="m8 2 6 6-6 6-6-6z"/>',
  arrow: '<path d="M3 8h10m-4-4 4 4-4 4"/>',
  back: '<path d="M13 8H3m4-4L3 8l4 4"/>',
  down: '<path d="M8 3v10m-4-4 4 4 4-4"/>',
};
const escapeText = text => String(text).replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character]);

function icon(type) {
  return `<span class="mark ${type}" aria-hidden="true"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${marks[type]}</svg></span>`;
}

function state(session, index) {
  if (!session) return ['missing', 'No session available'];
  if (session.modality === 'REST') return ['rest', 'Scheduled rest'];
  if (session.completed === true) {
    return session.completionSource === 'MANUAL' ? ['manual', 'Marked complete'] : ['done', 'Completed'];
  }
  if (session.syncedActivity) return ['recorded', 'Recorded · completion unconfirmed'];
  if (index < today) return ['unconfirmed', 'Completion unconfirmed'];
  return ['upcoming', index === today ? 'Planned' : 'Upcoming'];
}

function evaluationFor(session) {
  return session?.completed === true && session.syncedActivity && session.modality === 'RUN' &&
    ['EASY', 'RECOVERY', 'LONG_RUN', 'TEMPO', 'VO2'].includes(session.type)
    ? session.executionEvaluation : undefined;
}

function plannedMinutes(session) {
  return session?.modality !== 'REST' && Number.isFinite(session?.durationMinutes) && session.durationMinutes > 0
    ? session.durationMinutes : undefined;
}

function recordedMinutes(session) {
  const minutes = session?.syncedActivity?.durationMinutes;
  return Number.isFinite(minutes) && minutes >= 0 ? minutes : undefined;
}

const scale = Math.max(30, Math.ceil(Math.max(...week.flatMap(session => [
  plannedMinutes(session) ?? 0, recordedMinutes(session) ?? 0,
])) / 30) * 30);

function renderProgress() {
  const states = week.map((session, index) => state(session, index)[0]);
  const count = kind => states.filter(value => value === kind).length;
  const total = states.length - count('rest') - count('missing');
  const completed = count('done') + count('manual');
  const recorded = count('recorded');
  const unconfirmed = count('unconfirmed');
  const scheduled = count('upcoming');
  const remaining = [
    unconfirmed ? `${unconfirmed} unconfirmed` : '',
    recorded ? `${recorded} recorded, awaiting confirmation` : '',
    `${scheduled} still scheduled`,
  ].filter(Boolean);
  progress.innerHTML = `<div><p><strong>${completed} of ${total}</strong> workouts complete</p>
    <p class="progress-detail">${remaining.join(' · ')}</p></div>`;
}

function durationLine(label, minutes, style) {
  if (minutes === undefined) return '';
  return `<span class="duration-line">
    <span class="duration-label">${label}</span>
    <span class="duration-track" aria-hidden="true"><i class="${style}" style="--size:${minutes / scale * 100}%"></i></span>
    <span class="duration-value">${number.format(minutes)} min</span>
  </span>`;
}

function overviewFeedback(session) {
  const evaluation = evaluationFor(session);
  if (evaluation?.status === 'INSUFFICIENT_EVIDENCE') return '<span class="day-feedback">Not enough data to evaluate</span>';
  if (evaluation?.status !== 'EVALUATED') return '';
  const offTarget = Object.entries(verdicts).map(([field, [label, labels]]) => {
    const verdict = evaluation[field];
    return ['SHORTER', 'LONGER', 'TOO_HIGH', 'TOO_LOW', 'MIXED', 'PARTIAL', 'OFF_PLAN'].includes(verdict)
      ? `${label} ${labels[verdict].toLowerCase()}` : '';
  }).filter(Boolean);
  return `<span class="day-feedback"><strong>Execution ${evaluation.score}/100</strong>${offTarget.length ? `<span>${offTarget.join(' · ')}</span>` : ''}</span>`;
}

function scheduleTab(session, index) {
  const [kind, label] = state(session, index);
  const title = session?.title ?? 'No session available';
  const position = index === today ? 'current' : index < today ? 'elapsed' : 'ahead';
  const minutes = plannedMinutes(session);
  const recorded = recordedMinutes(session);
  const feedback = overviewFeedback(session);
  const compactStatus = {
    done: 'Complete', manual: 'Complete', recorded: 'Recorded', unconfirmed: 'Unconfirmed',
    rest: 'Rest', upcoming: 'Upcoming', missing: 'No session',
  }[kind];
  const accessibleName = [
    dayNames[index], dateNames[index], index === today ? 'Today' : '',
    title, session ? label : '', session?.role === 'KEY' ? 'Key session' : '',
    minutes === undefined ? '' : `${number.format(minutes)} minutes planned`,
    recorded === undefined ? '' : `${number.format(recorded)} minutes recorded`,
  ].filter(Boolean).join(', ');
  return `<button type="button" class="day day-${kind}" id="day-${index}" data-index="${index}" data-position="${position}"
    role="tab" aria-label="${escapeText(accessibleName)}" aria-controls="workout" aria-selected="${selected === index}" tabindex="${selected === index ? 0 : -1}"
    ${index === today ? 'aria-current="date"' : ''} ${feedback ? `aria-describedby="day-feedback-${index}"` : ''}>
    <span class="day-guide" aria-hidden="true"></span><span class="day-node" aria-hidden="true">${icon(kind)}</span>
    <span class="day-date" aria-hidden="true"><span>${shortNames[index]}</span><b>${index === 0 ? 30 : index}</b></span>
    <span class="compact-day" aria-hidden="true">
      ${index === today ? '<strong>Today</strong>' : ''}
      ${index !== today || kind !== 'upcoming' ? `<span>${compactStatus}</span>` : ''}
      ${index >= today && minutes !== undefined ? `<b>${number.format(minutes)} min</b>` : ''}
    </span>
    <span class="day-info">
      ${index === today ? '<span class="day-today">Today</span>' : ''}
      <span class="day-title">${escapeText(title)}${session?.role === 'KEY' ? `<span class="day-key">${icon('key')}Key</span>` : ''}</span>
      ${session ? `<span class="day-state">${label}</span>` : ''}
      ${feedback ? `<span id="day-feedback-${index}">${feedback}</span>` : ''}
    </span>
    <span class="day-duration">
      ${durationLine('Planned', minutes, 'planned')}
      ${durationLine('Recorded', recorded, 'actual')}
    </span>
  </button>`;
}

function renderOverview() {
  document.querySelector('#duration-scale').innerHTML = `<span>Shared scale · </span>0–${scale} min`;
  tabs.innerHTML = week.map(scheduleTab).join('');
}

function renderResults(session) {
  const activity = session.syncedActivity;
  if (!activity) return '';
  const planned = plannedMinutes(session);
  const recorded = recordedMinutes(session);
  const delta = planned === undefined || recorded === undefined ? undefined : Math.round((recorded - planned) * 10) / 10;
  const evaluation = evaluationFor(session);
  const provider = activity.provider === 'STRAVA' ? 'Strava' : 'Intervals.icu';
  const distance = Number.isFinite(activity.distanceKm) && activity.distanceKm > 0
    ? `<span class="result-distance"><strong>${number.format(activity.distanceKm)} <small>km</small></strong></span>` : '';
  return `<section class="results" aria-labelledby="results-title">
    <header><h3 id="results-title">Recorded result</h3><p class="result-source">${distance}<span>${provider}</span></p></header>
    <div class="result-grid">
      <div class="result-time">
        <h4>Duration</h4>
        ${planned === undefined ? '<p>Planned duration unavailable</p>' : durationLine('Planned', planned, 'planned')}
        ${recorded === undefined ? '<p>Recorded duration unavailable</p>' : durationLine('Recorded', recorded, 'actual')}
        ${delta === undefined ? '' : `<p class="difference">${delta === 0 ? 'Same duration' : `${number.format(Math.abs(delta))} min ${delta > 0 ? 'over' : 'under'} plan`}</p>`}
      </div>
      <div class="result-execution"><h4>Execution feedback</h4>
        ${evaluation?.status === 'EVALUATED'
          ? `<p class="score"><strong>${evaluation.score}<small>/100</small></strong> <span>Execution score</span></p>
            <dl>${Object.entries(verdicts).map(([field, [label, labels]]) => `<div data-verdict="${evaluation[field]}"><dt>${label}</dt><dd>${labels[evaluation[field]]}</dd></div>`).join('')}</dl>`
          : `<p>${evaluation?.status === 'INSUFFICIENT_EVIDENCE' ? 'Not enough activity data to evaluate this workout.' :
            session.completed === true ? 'No execution evaluation available.' : 'Completion is still unconfirmed.'}</p>`}
      </div>
    </div>
  </section>`;
}

function renderGuide(session) {
  if (!session) return '<div class="guidance"><p>This day has no workout details.</p></div>';
  const { instructions, strengthFocus, notes, placementReason, modality } = session;
  const hasFocus = Boolean(strengthFocus?.length);
  const useNotesAsPlan = !instructions && !hasFocus && modality !== 'RUN' && Boolean(notes);
  const prescription = instructions ? `<p class="canonical">${escapeText(instructions)}</p>` :
    hasFocus ? `<ul>${strengthFocus.map(item => `<li>${escapeText(item)}</li>`).join('')}</ul>` :
    useNotesAsPlan ? `<p>${escapeText(notes)}</p>` : '<p>Workout instructions unavailable.</p>';
  const note = useNotesAsPlan || (modality === 'RUN' && !instructions) ? '' : notes;
  const planTitle = session.syncedActivity ? 'Original prescription' : modality === 'REST' ? 'Recovery' : 'Prescription';
  return `<div class="guidance">
    <section class="prescription"><h3>${planTitle}</h3>${prescription}</section>
    ${placementReason || note ? `<aside class="coach-note"><h3>Coaching context</h3>
      ${placementReason ? `<p>${escapeText(placementReason)}</p>` : ''}
      ${note ? `<p>${escapeText(note)}</p>` : ''}
    </aside>` : ''}
  </div>`;
}

function nextAction(session) {
  const nextIndex = week.findIndex((entry, index) => index > Math.max(today, selected) && state(entry, index)[0] === 'upcoming');
  const next = week[nextIndex];
  const canComplete = session?.modality !== 'REST' && typeof session?.completed === 'boolean';
  if (!canComplete && !next) return '';
  return `<footer class="workout-actions">
    ${canComplete ? `<button type="button" data-complete class="${session.completed ? 'secondary' : 'primary'}">
      ${session.completed ? 'Undo completion' : `${icon('done')}Mark as complete`}</button>` : ''}
    ${next ? `<button type="button" class="next" data-select="${nextIndex}">
      <span><span class="next-date">${selected > today ? 'Following session' : 'Up next'} · ${dayNames[nextIndex]}</span>
      <strong>${escapeText(next.title)}</strong></span>${icon('arrow')}
    </button>` : ''}
  </footer>`;
}

function renderWorkout(animate = false) {
  const session = week[selected];
  const [kind, label] = state(session, selected);
  const title = session?.title ?? 'No session available';
  const minutes = plannedMinutes(session);
  const meta = [
    session && session.modality !== 'REST' ? modalityLabels[session.modality] : '',
    intensityLabels[session?.intensityCategory],
  ].filter(Boolean).join(' · ');
  workout.setAttribute('aria-labelledby', `day-${selected}`);
  workout.innerHTML = `<div class="workout-interior${animate ? ' is-changing' : ''}">
    <header class="workout-head">
      <div class="workout-topline">
        <div class="workout-date">${selected === today ? '<span class="today-label">Today</span>' : ''}
          <time datetime="${dates[selected]}">${dayNames[selected]}, ${dateNames[selected]}</time>
        </div>
        ${selected === today ? '' : `<button type="button" class="return-today" data-select="${today}">${icon('back')}Today</button>`}
      </div>
      <div class="workout-heading">
        <div>
          <h2 tabindex="-1">${escapeText(title)}</h2>
          <div class="workout-status">
            ${session ? `<strong class="status-${kind}">${icon(kind)}${label}</strong>` : ''}
            ${session?.role === 'KEY' ? `<strong class="key-label">${icon('key')}Key session</strong>` : ''}
          </div>
          ${meta ? `<p class="workout-meta">${meta}</p>` : ''}
        </div>
        ${minutes !== undefined && !session.syncedActivity
          ? `<p class="workout-measure"><strong>${number.format(minutes)} <small>min</small></strong><span>Planned</span></p>` : ''}
      </div>
    </header>
    <div class="workout-body">
      ${session?.syncedActivity ? renderResults(session) : ''}
      ${renderGuide(session)}
      ${nextAction(session)}
    </div>
  </div>`;
}

function focusWorkout() {
  const heading = workout.querySelector('h2');
  heading.focus({ preventScroll: true });
  heading.scrollIntoView({ behavior: motion.matches ? 'instant' : 'smooth', block: 'nearest' });
}

function setScheduleExpanded(expanded) {
  overview.classList.toggle('is-expanded', expanded);
  scheduleToggle.setAttribute('aria-expanded', String(expanded));
  scheduleToggle.innerHTML = `${expanded ? 'Compact week' : 'Full schedule'} ${icon('down')}`;
  tabs.setAttribute('aria-orientation', compact.matches && !expanded ? 'horizontal' : 'vertical');
}

function select(index, source) {
  if (index !== selected) {
    const previous = tabs.querySelector('[aria-selected="true"]');
    const current = tabs.querySelector(`#day-${index}`);
    const offset = previous.getBoundingClientRect().top - current.getBoundingClientRect().top;
    previous.setAttribute('aria-selected', 'false');
    previous.tabIndex = -1;
    selected = index;
    current.setAttribute('aria-selected', 'true');
    current.tabIndex = 0;
    if (!motion.matches && (!compact.matches || overview.classList.contains('is-expanded'))) {
      current.querySelector('.day-guide').animate(
        [{ transform: `translateY(${offset}px)`, opacity: 0.35 }, { transform: 'none', opacity: 1 }],
        { duration: 200, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
      );
    }
    renderWorkout(true);
    if (source === 'keyboard') current.focus();
  }
  if (source === 'action') focusWorkout();
}

function toggleCompletion() {
  const session = week[selected];
  if (!session || typeof session.completed !== 'boolean') return;
  session.completed = !session.completed;
  session.completionSource = session.completed ? 'MANUAL' : undefined;
  announcement.textContent = session.completed ? `${session.title} marked complete.` : `Completion undone for ${session.title}.`;
  renderProgress();
  renderOverview();
  renderWorkout();
  workout.querySelector('[data-complete]').focus({ preventScroll: true });
}

function renderScenarioLinks() {
  document.querySelector('#scenarios').innerHTML = Object.entries(scenarioLabels).map(([name, label]) => {
    const query = new URLSearchParams({ scenario: name });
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
    <a class="primary" href="?scenario=default">${scenario === 'empty' ? 'Open sample week' : 'Try again'}</a></div>`;
  document.querySelector('#workspace').classList.add('single');
}

renderScenarioLinks();
if (weekUnavailable) {
  renderUnavailable();
} else {
  renderProgress();
  renderOverview();
  renderWorkout();
  setScheduleExpanded(false);
  compact.addEventListener('change', () => setScheduleExpanded(false));
  scheduleToggle.addEventListener('click', () => {
    setScheduleExpanded(scheduleToggle.getAttribute('aria-expanded') === 'false');
  });
  tabs.addEventListener('click', event => {
    const tab = event.target.closest('[data-index]');
    if (!tab) return;
    select(Number(tab.dataset.index), 'pointer');
    if (compact.matches && overview.classList.contains('is-expanded')) {
      setScheduleExpanded(false);
      tab.focus({ preventScroll: true });
      overview.scrollIntoView({ behavior: motion.matches ? 'instant' : 'smooth', block: 'nearest' });
    }
  });
  tabs.addEventListener('keydown', event => {
    if (!event.target.matches('[role="tab"]')) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (compact.matches) setScheduleExpanded(false);
      focusWorkout();
      return;
    }
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step && !['Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const last = week.length - 1;
    const index = event.key === 'Home' ? 0 : event.key === 'End' ? last : (selected + step + week.length) % week.length;
    select(index, 'keyboard');
  });
  workout.addEventListener('click', event => {
    const control = event.target.closest('button');
    if (!control) return;
    if (control.hasAttribute('data-complete')) toggleCompletion();
    else if (control.dataset.select) select(Number(control.dataset.select), 'action');
  });
}
