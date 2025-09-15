/* main.js – dynamic chart generator using data from Google Sheet */

const ENDPOINT_URL =
  'https://script.google.com/macros/s/AKfycbwjiCw7hXZtPBGRkjFhDfEGGLCkvfTaU3c8mVDonaFmrkcdbWP7FGaAXKv8bcfG8_yB/exec';

let projects = [];
let updates = [];
let selectedProject = null;
let totalRange = [0, 0];
let filteredRange = [0, 0];
let showCompletedProjects = false;

// Helpers
const MONTH_FORMAT = { year: 'numeric', month: 'short' };
const FULL_FORMAT = { year: 'numeric', month: 'long', day: 'numeric' };

function formatMonth(date) { return date.toLocaleDateString('en-US', MONTH_FORMAT); }
function formatFull(date) { return date.toLocaleDateString('en-US', FULL_FORMAT); }

function monthsBetween(a, b) {
  return (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth()) + 1;
}

function syncTimelineWidths() {
  const header = document.getElementById('timelineHeader');
  if (!header) return;
  const totalWidth = header.scrollWidth || header.getBoundingClientRect().width;
  const timelines = document.querySelectorAll('.task-timeline');
  timelines.forEach((el) => {
    el.style.width = `${totalWidth}px`;
  });
}

function getTextAndUrl(value) {
  if (value && typeof value === 'object' && 'text' in value) {
    return { text: String(value.text || ''), url: value.url || null };
  }
  return { text: String(value ?? ''), url: null };
}

function appendLinkedText(parent, text) {
  const urlRegex = /(https?:\/\/[^\s)\]]+)/g;
  let lastIndex = 0;
  let match;
  while ((match = urlRegex.exec(text)) !== null) {
    const before = text.slice(lastIndex, match.index);
    if (before) parent.appendChild(document.createTextNode(before));
    const a = document.createElement('a');
    a.href = match[0];
    a.textContent = match[0];
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    parent.appendChild(a);
    lastIndex = match.index + match[0].length;
  }
  const rest = text.slice(lastIndex);
  if (rest) parent.appendChild(document.createTextNode(rest));
}

function renderRichText(parent, value) {
  // Supports:
  // - { runs: [{ text, url? }, ...] }
  // - { text, url? }
  // - plain string (auto-link urls)
  if (value && typeof value === 'object' && Array.isArray(value.runs)) {
    value.runs.forEach((run) => {
      const text = String(run.text || '');
      const url = run.url || null;
      if (url) {
        const a = document.createElement('a');
        a.href = url;
        a.textContent = text || url;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        parent.appendChild(a);
      } else if (text) {
        parent.appendChild(document.createTextNode(text));
      }
    });
    return;
  }
  const tu = getTextAndUrl(value);
  if (tu.url) {
    const a = document.createElement('a');
    a.href = tu.url;
    a.textContent = tu.text || tu.url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    parent.appendChild(a);
  } else {
    appendLinkedText(parent, tu.text);
  }
}

function getPlainText(value) {
  if (value && typeof value === 'object') {
    if (Array.isArray(value.runs)) {
      return value.runs.map(run => String(run.text || '')).join('');
    }
    if ('text' in value) {
      return String(value.text || '');
    }
  }
  return String(value ?? '');
}

// Fetch data then build chart
async function loadData() {
  try {
    const res = await fetch(ENDPOINT_URL);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    projects = data.projects || [];
    updates = data.updates || [];
    
    // Hide loading indicator and show content
    document.getElementById('loadingIndicator').classList.add('hidden');
    document.getElementById('ganttSection').classList.remove('hidden');
    
    buildDashboard();
  } catch (err) {
    console.error(err);
    document.getElementById('loadingIndicator').innerHTML = '<p style="color: #ef4444;">Failed to load project data. Please try again.</p>';
  }
}

document.addEventListener('DOMContentLoaded', loadData);

function buildDashboard() {
  if (!projects.length) return;

  // Calculate overall date range for timeline
  const startDates = projects.map(p => new Date(p.projectStart));
  const endDates = projects.map(p => new Date(p.expectedCompletion));
  const minStart = new Date(Math.min(...startDates));
  const maxEnd = new Date(Math.max(...endDates));

  // Initialize ranges
  totalRange = [minStart.getTime(), maxEnd.getTime()];
  // Initial filtered window: last month through 4 months ahead (6 months total)
  const today = new Date();
  const initialStart = new Date(today.getFullYear(), today.getMonth() - 1, 1).getTime();
  // Last day of the month 4 months from current month
  const initialEnd = new Date(today.getFullYear(), today.getMonth() + 5, 0).getTime();
  let initStartClamped = Math.max(totalRange[0], initialStart);
  let initEndClamped = Math.min(totalRange[1], initialEnd);
  // Ensure at least 1 day span; fallback to total range if invalid
  if (initEndClamped - initStartClamped < 24 * 3600 * 1000) {
    initStartClamped = totalRange[0];
    initEndClamped = totalRange[1];
  }
  filteredRange = [initStartClamped, initEndClamped];

  // Build timeline header using filtered range
  buildTimelineHeader(new Date(filteredRange[0]), new Date(filteredRange[1]));

  // Build rows
  buildGanttRows(new Date(filteredRange[0]), new Date(filteredRange[1]));

  // Ensure timelines match header width
  syncTimelineWidths();

  // Build initial updates (unfiltered)
  buildUpdates();

  // Setup range controls
  setupRangeControls();
  
  // Setup completed projects toggle
  setupCompletedToggle();
}

function buildTimelineHeader(start, end) {
  const header = document.getElementById('timelineHeader');
  header.innerHTML = '';

  const startMonth = new Date(start.getFullYear(), start.getMonth(), 1);
  const endMonth = new Date(end.getFullYear(), end.getMonth(), 1);

  const cursor = new Date(startMonth);
  while (cursor <= endMonth) {
    const cell = document.createElement('div');
    cell.className = 'timeline-date';
    cell.textContent = formatMonth(cursor);
    header.appendChild(cell);
    cursor.setMonth(cursor.getMonth() + 1);
  }
  // After building header, sync widths so body timeline matches header overflow
  syncTimelineWidths();
}

function getStatus(phase, pct) {
  if (Number(pct) >= 1) return 'completed';
  const ph = (phase || '').toLowerCase();
  if (ph.includes('progress')) return 'in-progress';
  return 'planned';
}

function isProjectCompleted(project) {
  return project.phase === 'Complete' || Number(project['%Complete']) >= 1;
}

function calcClippedPosition(taskStart, taskEnd, overallStart, overallEnd) {
  // Clip task to the visible window first
  const visibleStart = Math.max(taskStart, overallStart);
  const visibleEnd = Math.min(taskEnd, overallEnd);
  if (visibleEnd <= visibleStart) {
    return null; // not visible in current range
  }
  const total = overallEnd - overallStart;
  const offset = visibleStart - overallStart;
  const duration = visibleEnd - visibleStart;
  const left = (offset / total) * 100;
  const width = (duration / total) * 100;
  return { left: Math.max(0, left), width: Math.max(0, Math.min(100 - left, width)) };
}

function buildGanttRows(overallStart, overallEnd) {
  const body = document.getElementById('ganttBody');
  body.innerHTML = '';

  // Filter projects based on completed toggle
  const filteredProjects = showCompletedProjects 
    ? projects 
    : projects.filter(p => !isProjectCompleted(p));

  filteredProjects.forEach(p => {
    const row = document.createElement('div');
    row.className = 'gantt-row';

    const nameCell = document.createElement('div');
    nameCell.className = 'task-name';
    renderRichText(nameCell, p.projectName);

    const timeCell = document.createElement('div');
    timeCell.className = 'task-timeline';

    const bar = document.createElement('div');
    const status = getStatus(p.phase, p['%Complete']);
    bar.className = `task-bar ${status}`;
    bar.textContent = `${Math.round(Number(p['%Complete'])*100)}%`;

    const pos = calcClippedPosition(
      new Date(p.projectStart).getTime(),
      new Date(p.expectedCompletion).getTime(),
      overallStart.getTime(),
      overallEnd.getTime()
    );
    if (pos) {
      bar.style.left = `${pos.left}%`;
      bar.style.width = `${pos.width}%`;
    } else {
      bar.style.display = 'none';
    }

    // Add click handler to the entire row
    row.addEventListener('click', () => toggleProjectSelection(p, row));

    timeCell.appendChild(bar);
    row.appendChild(nameCell);
    row.appendChild(timeCell);
    body.appendChild(row);
  });
}

function toggleProjectSelection(project, rowElement) {
  // If clicking the same project, deselect it
  if (selectedProject === project) {
    selectedProject = null;
    rowElement.classList.remove('selected');
    document.getElementById('projectTitle').classList.add('hidden');
    document.getElementById('projectDetails').classList.add('hidden');
    buildUpdates(); // Show unfiltered updates
    return;
  }
  
  // Remove selection from previous row
  const allRows = document.querySelectorAll('.gantt-row');
  allRows.forEach(row => row.classList.remove('selected'));
  
  // Select new project
  selectedProject = project;
  rowElement.classList.add('selected');
  
  // Update project details
  document.getElementById('startDate').textContent = formatFull(new Date(project.projectStart));
  document.getElementById('endDate').textContent = formatFull(new Date(project.expectedCompletion));
  
  // Update owners
  const ownersContainer = document.getElementById('projectOwners');
  ownersContainer.innerHTML = '';
  const owners = (project['projectOwner(S)'] || '').split(',').map(o => o.trim()).filter(o => o);
  owners.forEach(owner => {
    const span = document.createElement('span');
    span.className = 'owner-tag';
    span.textContent = owner;
    ownersContainer.appendChild(span);
  });
  
  // Update progress
  const progress = Math.round(Number(project['%Complete'] || 0) * 100);
  document.getElementById('overallProgress').textContent = `${progress}% Complete`;
  
  // Show the project title and details section
  const projectTitleElement = document.getElementById('projectTitle');
  projectTitleElement.textContent = getPlainText(project.projectName);
  projectTitleElement.classList.remove('hidden');
  document.getElementById('projectDetails').classList.remove('hidden');
  
  // Update updates for this project
  buildUpdates(getPlainText(project.projectName));
  
  // Scroll to details
  document.getElementById('projectDetails').scrollIntoView({ behavior: 'smooth' });
}

function buildUpdates(projectName = null) {
  const container = document.getElementById('projectUpdates');
  const titleElement = document.getElementById('updatesTitle');
  container.innerHTML = '';
  
  let filteredUpdates = [...updates];
  
  if (projectName) {
    // Filter updates for specific project
    filteredUpdates = updates.filter(u => u.projectName === projectName);
    titleElement.textContent = `Recent Updates - ${projectName}`;
  } else {
    // Show most recent 5 updates, unfiltered
    // Sort by date first (most recent first), then take first 5
    filteredUpdates = updates.sort((a,b)=> new Date(b.date)-new Date(a.date)).slice(0, 5);
    titleElement.textContent = 'Recent Updates';
  }
  
  const sorted = filteredUpdates;
  sorted.forEach(u => {
    const div = document.createElement('div');
    div.className = 'update-item';
    const dateDiv = document.createElement('div');
    dateDiv.className = 'update-date';
    dateDiv.textContent = formatFull(new Date(u.date));
    const textDiv = document.createElement('div');
    textDiv.className = 'update-text';
    renderRichText(textDiv, u.update);
    div.appendChild(dateDiv);
    div.appendChild(textDiv);
    container.appendChild(div);
  });
}

// Timeline range controls (dual-handle slider)
function setupRangeControls() {
  const slider = document.getElementById('rangeSlider');
  const handleStart = document.getElementById('handleStart');
  const handleEnd = document.getElementById('handleEnd');
  const fill = document.getElementById('rangeFill');
  const label = document.getElementById('rangeLabel');

  if (!slider || !handleStart || !handleEnd || !fill || !label) return;

  const oneDayMs = 24 * 3600 * 1000;

  const timeToPercent = (time) => {
    const span = totalRange[1] - totalRange[0];
    if (span <= 0) return 0;
    return ((time - totalRange[0]) / span) * 100;
  };

  const percentToTime = (pct) => {
    const span = totalRange[1] - totalRange[0];
    return totalRange[0] + (span * pct) / 100;
  };

  const updateUI = () => {
    const startPct = Math.max(0, Math.min(100, timeToPercent(filteredRange[0])));
    const endPct = Math.max(0, Math.min(100, timeToPercent(filteredRange[1])));

    handleStart.style.left = `${startPct}%`;
    handleEnd.style.left = `${endPct}%`;
    fill.style.left = `${startPct}%`;
    fill.style.width = `${Math.max(0, endPct - startPct)}%`;
    label.textContent = `${formatFull(new Date(filteredRange[0]))} → ${formatFull(new Date(filteredRange[1]))}`;

    // ARIA updates
    [handleStart, handleEnd].forEach((h, i) => {
      const v = i === 0 ? filteredRange[0] : filteredRange[1];
      h.setAttribute('aria-valuemin', String(totalRange[0]));
      h.setAttribute('aria-valuemax', String(totalRange[1]));
      h.setAttribute('aria-valuenow', String(v));
    });
  };

  const updateChart = () => {
    const [s, e] = filteredRange;
    buildTimelineHeader(new Date(s), new Date(e));
    buildGanttRows(new Date(s), new Date(e));
    syncTimelineWidths();
  };

  const onDrag = (handle, clientX) => {
    const rect = slider.getBoundingClientRect();
    let pct = ((clientX - rect.left) / rect.width) * 100;
    pct = Math.max(0, Math.min(100, pct));

    let time = percentToTime(pct);
    // snap to day
    time = Math.round(time / oneDayMs) * oneDayMs;

    if (handle === handleStart) {
      time = Math.max(totalRange[0], Math.min(time, filteredRange[1] - oneDayMs));
      filteredRange[0] = time;
    } else {
      time = Math.min(totalRange[1], Math.max(time, filteredRange[0] + oneDayMs));
      filteredRange[1] = time;
    }

    updateUI();
    updateChart();
  };

  const attachDrag = (handle) => {
    const onPointerMove = (e) => {
      onDrag(handle, e.clientX);
    };
    const onPointerUp = () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
    handle.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      handle.setPointerCapture && handle.setPointerCapture(e.pointerId);
      onPointerMove(e);
      window.addEventListener('pointermove', onPointerMove, { passive: true });
      window.addEventListener('pointerup', onPointerUp, { passive: true });
    });
  };

  attachDrag(handleStart);
  attachDrag(handleEnd);

  // Keyboard support
  const handleKeyAdjust = (handle, deltaDays) => {
    let t = handle === handleStart ? filteredRange[0] : filteredRange[1];
    t += deltaDays * oneDayMs;
    if (handle === handleStart) {
      t = Math.max(totalRange[0], Math.min(t, filteredRange[1] - oneDayMs));
      filteredRange[0] = t;
    } else {
      t = Math.min(totalRange[1], Math.max(t, filteredRange[0] + oneDayMs));
      filteredRange[1] = t;
    }
    updateUI();
    updateChart();
  };

  const addKeyHandlers = (handle) => {
    handle.tabIndex = 0;
    handle.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') { e.preventDefault(); handleKeyAdjust(handle, -1); }
      if (e.key === 'ArrowRight') { e.preventDefault(); handleKeyAdjust(handle, 1); }
      if (e.key === 'PageDown') { e.preventDefault(); handleKeyAdjust(handle, -7); }
      if (e.key === 'PageUp') { e.preventDefault(); handleKeyAdjust(handle, 7); }
      if (e.key === 'Home') { e.preventDefault(); handleKeyAdjust(handle, handle === handleStart ? -36500 : 0); }
      if (e.key === 'End') { e.preventDefault(); handleKeyAdjust(handle, handle === handleEnd ? 36500 : 0); }
    });
  };

  addKeyHandlers(handleStart);
  addKeyHandlers(handleEnd);

  const onResize = () => {
    updateUI();
    const [s, e] = filteredRange;
    buildTimelineHeader(new Date(s), new Date(e));
    syncTimelineWidths();
  };
  window.addEventListener('resize', onResize);

  // Initial UI
  updateUI();
  // Ensure header density correct on first layout
  const [s0, e0] = filteredRange;
  buildTimelineHeader(new Date(s0), new Date(e0));
}

function setupCompletedToggle() {
  const toggle = document.getElementById('showCompletedToggle');
  if (!toggle) return;
  
  toggle.addEventListener('change', (event) => {
    showCompletedProjects = event.target.checked;
    
    // Rebuild the Gantt chart with new filter
    const [s, e] = filteredRange;
    buildGanttRows(new Date(s), new Date(e));
    syncTimelineWidths();
  });
}
