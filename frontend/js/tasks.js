// "My Tasks" page: list + search + filters + sort + pagination.
// Filter state is mirrored in the URL (?status=Pending&page=2) so links from
// the dashboard work and refresh/back keep the same view.
(function () {
  'use strict';
  const TF = window.TF;
  const esc = TF.escapeHtml;
  const $ = (id) => document.getElementById(id);
  const PAGE_SIZE = 10;

  const state = { search: '', status: '', priority: '', due: '', sort: 'created_at', order: 'desc', page: 1 };
  let tasksById = new Map();
  let requestId = 0; // ignore out-of-order responses when typing fast

  const DUE_LABELS = { overdue: 'Overdue', today: 'Due today', week: 'Next 7 days', none: 'No due date' };

  function readUrl() {
    const params = new URLSearchParams(location.search);
    Object.keys(state).forEach((key) => {
      if (params.has(key)) state[key] = key === 'page' ? Number(params.get(key)) || 1 : params.get(key);
    });
  }

  function writeUrl() {
    const params = new URLSearchParams();
    if (state.search) params.set('search', state.search);
    if (state.status) params.set('status', state.status);
    if (state.priority) params.set('priority', state.priority);
    if (state.due) params.set('due', state.due);
    if (state.sort !== 'created_at' || state.order !== 'desc') {
      params.set('sort', state.sort);
      params.set('order', state.order);
    }
    if (state.page > 1) params.set('page', state.page);
    const qs = params.toString();
    history.replaceState(null, '', qs ? `?${qs}` : location.pathname);
  }

  function syncControls() {
    $('f-search').value = state.search;
    $('f-status').value = state.status;
    $('f-priority').value = state.priority;
    $('f-due').value = state.due;
    const sortValue = `${state.sort}:${state.order}`;
    $('f-sort').value = [...$('f-sort').options].some((o) => o.value === sortValue) ? sortValue : 'created_at:desc';
  }

  const hasFilters = () => Boolean(state.search || state.status || state.priority || state.due);

  function renderChips() {
    const chips = [];
    if (state.search) chips.push(['search', `“${state.search}”`]);
    if (state.status) chips.push(['status', state.status]);
    if (state.priority) chips.push(['priority', `${state.priority} priority`]);
    if (state.due) chips.push(['due', DUE_LABELS[state.due]]);
    $('chips').hidden = !chips.length;
    $('chips').innerHTML =
      chips.map(([key, label]) => `<span class="chip">${esc(label)}<button type="button" data-clear="${key}" aria-label="Remove filter">${TF.icon('x', 12)}</button></span>`).join('') +
      (chips.length > 1 ? '<button class="btn btn-ghost btn-sm" type="button" data-clear="all">Clear all</button>' : '');
  }

  function renderSkeleton() {
    $('list-card').innerHTML = Array.from({ length: 5 }, () => `
      <div class="skeleton-row"><div class="skeleton" style="width:22px;height:22px;border-radius:50%"></div>
      <div style="flex:1"><div class="skeleton" style="height:14px;width:45%"></div><div class="skeleton" style="height:11px;width:70%;margin-top:8px"></div></div>
      <div class="skeleton" style="width:70px;height:22px;border-radius:99px"></div></div>`).join('');
  }

  function statusSelect(task) {
    return `<select class="status-select ${TF.statusClass(task.status)}" data-action="status" aria-label="Status">
      ${TF.STATUSES.map((s) => `<option ${s === task.status ? 'selected' : ''}>${s}</option>`).join('')}</select>`;
  }

  function taskRow(task) {
    const done = task.status === 'Completed';
    return `<li class="task-row ${done ? 'is-done' : ''}" data-id="${task.id}">
      <input type="checkbox" class="check" data-action="toggle" ${done ? 'checked' : ''} aria-label="Mark “${esc(task.title)}” as ${done ? 'not completed' : 'completed'}">
      <div class="task-main">
        <div class="task-title">${esc(task.title)}</div>
        ${task.description ? `<div class="task-desc">${esc(task.description)}</div>` : ''}
      </div>
      <div class="prio-cell">${TF.priorityBadge(task.priority)}</div>
      <div class="status-cell">${statusSelect(task)}</div>
      <div class="due-cell">${TF.dueHtml(task)}</div>
      <div class="meta-cell">${TF.priorityBadge(task.priority)}${statusSelect(task)}${TF.dueHtml(task)}</div>
      <div class="task-actions">
        <button class="icon-btn" data-action="edit" type="button" title="Edit" aria-label="Edit task">${TF.icon('edit', 17)}</button>
        <button class="icon-btn danger" data-action="delete" type="button" title="Delete" aria-label="Delete task">${TF.icon('trash', 17)}</button>
      </div>
    </li>`;
  }

  function renderEmpty() {
    $('list-card').innerHTML = hasFilters()
      ? `<div class="empty"><div class="empty-icon">${TF.icon('filter', 26)}</div><h3>No tasks match your filters</h3>
         <p>Try a different search term or remove some filters.</p>
         <button class="btn btn-secondary" type="button" data-clear="all">Clear filters</button></div>`
      : `<div class="empty"><div class="empty-icon">${TF.icon('inbox', 26)}</div><h3>No tasks yet</h3>
         <p>Tasks you create will show up here. Start by adding your first one.</p>
         <button class="btn btn-primary" type="button" data-action="new">${TF.icon('plus', 16)}New task</button></div>`;
  }

  function renderList(tasks, pagination) {
    tasksById = new Map(tasks.map((t) => [String(t.id), t]));
    const { page, totalPages, total, limit } = pagination;
    const from = total ? (page - 1) * limit + 1 : 0;
    const to = Math.min(page * limit, total);
    $('result-count').textContent = total ? `Showing ${from}–${to} of ${total} task${total === 1 ? '' : 's'}` : '';

    if (!tasks.length) return renderEmpty();

    $('list-card').innerHTML = `
      <div class="task-row task-head" aria-hidden="true"><span style="width:22px"></span><span>Task</span><span class="prio-cell">Priority</span><span class="status-cell">Status</span><span class="due-cell">Due</span><span></span></div>
      <ul class="task-list">${tasks.map(taskRow).join('')}</ul>
      ${totalPages > 1 ? `<nav class="pagination" aria-label="Pagination">
        <span>Page ${page} of ${totalPages}</span>
        <span class="pages">
          <button class="btn btn-secondary btn-sm" data-goto-page="${page - 1}" ${page <= 1 ? 'disabled' : ''}>${TF.icon('chevronLeft', 16)}Previous</button>
          <button class="btn btn-secondary btn-sm" data-goto-page="${page + 1}" ${page >= totalPages ? 'disabled' : ''}>Next${TF.icon('chevronRight', 16)}</button>
        </span></nav>` : ''}`;
  }

  async function load({ skeleton = false } = {}) {
    writeUrl();
    renderChips();
    if (skeleton) renderSkeleton();
    const id = ++requestId;
    try {
      const data = await api.get('/tasks', { query: { ...state, limit: PAGE_SIZE } });
      if (id !== requestId) return; // a newer request has started
      // deleting the last task on the last page → step back a page
      if (!data.tasks.length && state.page > 1 && data.pagination.total > 0) {
        state.page = data.pagination.totalPages;
        return load();
      }
      renderList(data.tasks, data.pagination);
    } catch (err) {
      if (id !== requestId) return;
      $('list-card').innerHTML = `<div class="empty"><div class="empty-icon">${TF.icon('alert', 26)}</div><h3>Couldn't load tasks</h3><p>${esc(err.message)}</p><button class="btn btn-secondary" type="button" data-action="retry">Try again</button></div>`;
    }
  }

  async function refreshOverdueBadge() {
    try {
      const { tasks, pagination } = await api.get('/tasks', { query: { due: 'overdue', limit: 1 } });
      TF.setOverdueBadge(tasks.length ? pagination.total : 0);
    } catch {
      /* badge is cosmetic */
    }
  }

  // ---------- events ----------
  const onSearch = TF.debounce(() => {
    state.search = $('f-search').value.trim();
    state.page = 1;
    load();
  }, 300);
  $('f-search').addEventListener('input', onSearch);

  ['status', 'priority', 'due'].forEach((key) => {
    $(`f-${key}`).addEventListener('change', (event) => {
      state[key] = event.target.value;
      state.page = 1;
      load({ skeleton: true });
    });
  });
  $('f-sort').addEventListener('change', (event) => {
    [state.sort, state.order] = event.target.value.split(':');
    state.page = 1;
    load({ skeleton: true });
  });

  async function newTask() {
    if (await TF.openTaskModal()) {
      load();
      refreshOverdueBadge();
    }
  }
  $('new-task-btn').addEventListener('click', newTask);

  // One listener for the whole content area (event delegation) instead of
  // one listener per row – rows are re-rendered all the time.
  document.getElementById('content').addEventListener('click', async (event) => {
    const clear = event.target.closest('[data-clear]');
    if (clear) {
      const key = clear.dataset.clear;
      if (key === 'all') Object.assign(state, { search: '', status: '', priority: '', due: '' });
      else state[key] = '';
      state.page = 1;
      syncControls();
      return load({ skeleton: true });
    }
    const pageBtn = event.target.closest("[data-goto-page]");
    if (pageBtn) {
      state.page = Number(pageBtn.dataset.gotoPage);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return load({ skeleton: true });
    }
    const actionEl = event.target.closest('[data-action]');
    if (!actionEl) return;
    const action = actionEl.dataset.action;
    if (action === 'new') return newTask();
    if (action === 'retry') return load({ skeleton: true });

    const row = actionEl.closest('.task-row');
    const task = row && tasksById.get(row.dataset.id);
    if (!task) return;

    if (action === 'edit') {
      if (await TF.openTaskModal(task)) {
        load();
        refreshOverdueBadge();
      }
    } else if (action === 'delete') {
      if (await TF.deleteTask(task)) {
        load();
        refreshOverdueBadge();
      }
    } else if (action === 'toggle') {
      const status = actionEl.checked ? 'Completed' : 'Pending';
      try {
        await TF.changeStatus(task, status);
        TF.toast(status === 'Completed' ? 'Nice! Task completed' : 'Task reopened');
        load();
        refreshOverdueBadge();
      } catch (err) {
        actionEl.checked = !actionEl.checked;
        TF.toast(err.message, 'error');
      }
    }
  });

  document.getElementById('content').addEventListener('change', async (event) => {
    const select = event.target.closest('[data-action="status"]');
    if (!select) return;
    const task = tasksById.get(select.closest('.task-row').dataset.id);
    try {
      await TF.changeStatus(task, select.value);
      TF.toast(`Moved to ${select.value}`);
      load();
      refreshOverdueBadge();
    } catch (err) {
      select.value = task.status;
      TF.toast(err.message, 'error');
    }
  });

  // "/" focuses the search box
  document.addEventListener('keydown', (event) => {
    if (event.key === '/' && !event.target.closest('input, textarea, select')) {
      event.preventDefault();
      $('f-search').focus();
    }
  });

  TF.ready.then(() => {
    readUrl();
    syncControls();
    load({ skeleton: true });
    refreshOverdueBadge();
  });
})();
