// Dashboard page: everything comes from GET /api/dashboard/stats.
(function () {
  'use strict';
  const TF = window.TF;
  const esc = TF.escapeHtml;
  const $ = (id) => document.getElementById(id);

  function greeting(name) {
    const hour = new Date().getHours();
    const part = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
    return `${part}, ${name.split(' ')[0]}`;
  }

  function renderSkeleton() {
    $('stats').innerHTML = Array.from({ length: 4 }, () => `
      <div class="card stat-card"><div class="skeleton" style="height:14px;width:50%"></div>
      <div class="skeleton" style="height:30px;width:35%"></div><div class="skeleton" style="height:12px;width:70%"></div></div>`).join('');
    ['completion', 'priority', 'week', 'recent', 'upcoming'].forEach((id) => {
      $(id).innerHTML = '<div class="skeleton" style="height:120px"></div>';
    });
  }

  function statCard({ label, value, foot, icon, tone, href }) {
    return `
      <a class="card stat-card" href="${href}">
        <div class="stat-top"><span class="stat-label">${label}</span><span class="stat-icon tone-${tone}">${TF.icon(icon, 19)}</span></div>
        <div class="stat-value">${value}</div>
        <div class="stat-foot">${foot}</div>
      </a>`;
  }

  function renderStats(s) {
    $('stats').innerHTML = [
      statCard({ label: 'Total tasks', value: s.total, foot: `${s.due_this_week} due in the next 7 days`, icon: 'layers', tone: 'primary', href: '/tasks' }),
      statCard({ label: 'Completed', value: s.completed, foot: `${s.completion_rate}% completion rate`, icon: 'checkCircle', tone: 'success', href: '/tasks?status=Completed' }),
      statCard({ label: 'Pending', value: s.pending + s.in_progress, foot: `${s.in_progress} in progress · ${s.pending} not started`, icon: 'clock', tone: 'warning', href: '/board' }),
      statCard({ label: 'Overdue', value: s.overdue, foot: s.overdue ? 'Past their due date' : 'Nothing overdue 🎉', icon: 'alert', tone: 'danger', href: '/tasks?due=overdue' }),
    ].join('');
  }

  function renderCompletion(s) {
    $('completion').innerHTML = `
      <div class="ring-wrap">
        <div class="ring" role="img" aria-label="${s.completion_rate}% of tasks completed">
          <div class="ring-label"><b>${s.completion_rate}%</b><span>completed</span></div>
        </div>
        <div class="legend">
          <div><i style="background:var(--success)"></i>Completed<b>${s.completed}</b></div>
          <div><i style="background:var(--primary)"></i>In progress<b>${s.in_progress}</b></div>
          <div><i style="background:var(--border-strong)"></i>Pending<b>${s.pending}</b></div>
          <div><i style="background:var(--danger)"></i>Overdue<b>${s.overdue}</b></div>
        </div>
      </div>`;
    // set after insertion so the CSS transition animates
    requestAnimationFrame(() => $('completion').querySelector('.ring').style.setProperty('--pct', s.completion_rate));
  }

  function renderPriority(rows) {
    const colors = { High: 'var(--danger)', Medium: 'var(--warning)', Low: 'var(--info)' };
    $('priority').innerHTML = `<div class="hbars">${rows
      .map((r) => {
        const pct = r.total ? Math.round((r.completed / r.total) * 100) : 0;
        return `<div>
          <div class="hbar-top"><b>${r.priority}</b><span>${r.completed}/${r.total} done</span></div>
          <div class="hbar"><i style="width:0;background:${colors[r.priority]}" data-w="${pct}"></i></div>
        </div>`;
      })
      .join('')}</div>`;
    requestAnimationFrame(() => $('priority').querySelectorAll('[data-w]').forEach((bar) => { bar.style.width = `${bar.dataset.w}%`; }));
  }

  function renderWeek(days, today) {
    const max = Math.max(1, ...days.map((d) => d.completed));
    $('week').innerHTML = `<div class="vbars">${days
      .map((d) => {
        const label = TF.parseDate(d.date).toLocaleDateString(undefined, { weekday: 'short' });
        return `<div class="vbar ${d.date === today ? 'today' : ''}" title="${d.completed} completed on ${esc(TF.formatDate(d.date))}">
          <span class="n">${d.completed || ''}</span>
          <div class="col ${d.completed ? '' : 'zero'}" style="height:4px" data-h="${(d.completed / max) * 100}"></div>
          <span class="d">${d.date === today ? 'Today' : label}</span>
        </div>`;
      })
      .join('')}</div>`;
    requestAnimationFrame(() => $('week').querySelectorAll('[data-h]').forEach((col) => {
      col.style.height = `max(4px, calc(${col.dataset.h}% - 40px))`;
    }));
  }

  function emptyBlock(icon, text) {
    return `<div class="empty empty-sm"><div class="empty-icon">${TF.icon(icon, 24)}</div><p>${text}</p></div>`;
  }

  function renderRecent(tasks) {
    if (!tasks.length) {
      $('recent').innerHTML = emptyBlock('inbox', 'No tasks yet. Create one to get started.');
      return;
    }
    $('recent').innerHTML = `<ul class="mini-list">${tasks
      .map((t) => `<li><button class="mini-item" data-id="${t.id}" type="button">
          <span class="prio-dot ${t.priority.toLowerCase()}" title="${t.priority} priority"></span>
          <span class="t"><b>${esc(t.title)}</b><small>Updated ${esc(TF.timeAgo(t.updated_at))}</small></span>
          ${TF.statusBadge(t.status)}
        </button></li>`)
      .join('')}</ul>`;
  }

  function renderUpcoming(tasks) {
    if (!tasks.length) {
      $('upcoming').innerHTML = emptyBlock('calendar', 'No upcoming deadlines. Add due dates to your tasks to see them here.');
      return;
    }
    $('upcoming').innerHTML = `<ul class="mini-list">${tasks
      .map((t) => {
        const date = TF.parseDate(t.due_date);
        return `<li><button class="mini-item" data-id="${t.id}" type="button">
          <span class="date-chip ${t.is_overdue ? 'overdue' : ''}"><b>${date.getDate()}</b><span>${date.toLocaleDateString(undefined, { month: 'short' })}</span></span>
          <span class="t"><b>${esc(t.title)}</b>${TF.dueHtml(t)}</span>
          ${TF.priorityBadge(t.priority)}
        </button></li>`;
      })
      .join('')}</ul>`;
  }

  async function load() {
    try {
      const data = await api.get('/dashboard/stats');
      renderStats(data.summary);
      renderCompletion(data.summary);
      renderPriority(data.by_priority);
      renderWeek(data.completed_last_7_days, data.today);
      renderRecent(data.recent_tasks);
      renderUpcoming(data.upcoming_deadlines);
      TF.setOverdueBadge(data.summary.overdue);
      const s = data.summary;
      $('greeting-text').textContent = s.total
        ? `You have ${s.pending + s.in_progress} open task${s.pending + s.in_progress === 1 ? '' : 's'}${s.due_today ? `, ${s.due_today} due today` : ''}${s.overdue ? ` and ${s.overdue} overdue` : ''}.`
        : 'You have no tasks yet. Create your first one!';
    } catch (err) {
      $('stats').innerHTML = `<div class="alert alert-error" style="grid-column:1/-1">${esc(err.message)} <button class="btn btn-sm btn-secondary" id="retry">Retry</button></div>`;
      $('retry').addEventListener('click', load);
    }
  }

  // Clicking a task in a list opens it for editing
  async function openTask(id) {
    try {
      const { task } = await api.get(`/tasks/${id}`);
      if (await TF.openTaskModal(task)) load();
    } catch (err) {
      TF.toast(err.message, 'error');
    }
  }
  document.getElementById('content').addEventListener('click', (event) => {
    const item = event.target.closest('.mini-item');
    if (item) openTask(item.dataset.id);
  });

  document.getElementById('new-task-btn').addEventListener('click', async () => {
    if (await TF.openTaskModal()) load();
  });

  TF.ready.then((user) => {
    $('greeting-title').textContent = greeting(user.name);
    $('greeting-text').textContent = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
    renderSkeleton();
    load();
  });

})();
