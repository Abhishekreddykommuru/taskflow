// Task board (Kanban): three columns, one per status.
// Drag & drop uses the native HTML5 Drag and Drop API; the "Move to" select on
// each card does the same thing for keyboard and touch users.
(function () {
  'use strict';
  const TF = window.TF;
  const esc = TF.escapeHtml;
  const board = document.getElementById('board');

  const COLUMNS = [
    { status: 'Pending', color: 'var(--muted)', empty: 'No pending tasks' },
    { status: 'In Progress', color: 'var(--primary)', empty: 'Drag a task here when you start working on it' },
    { status: 'Completed', color: 'var(--success)', empty: 'Finished tasks land here' },
  ];

  let tasks = [];

  function card(task) {
    const done = task.status === 'Completed';
    return `<article class="board-card ${done ? 'is-done' : ''}" draggable="true" data-id="${task.id}" tabindex="0" aria-label="${esc(task.title)}">
      <div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start">
        <h4>${esc(task.title)}</h4>${TF.priorityBadge(task.priority)}
      </div>
      ${task.description ? `<p>${esc(task.description)}</p>` : ''}
      <div class="foot">
        ${TF.dueHtml(task)}
        <label><span class="sr-only">Move to</span>
          <select class="select move" data-move>${TF.STATUSES.map((s) => `<option ${s === task.status ? 'selected' : ''}>${s}</option>`).join('')}</select>
        </label>
      </div>
    </article>`;
  }

  function render() {
    board.innerHTML = COLUMNS.map((col) => {
      const items = tasks.filter((t) => t.status === col.status);
      return `<section class="column" data-status="${col.status}" aria-label="${col.status}">
        <header class="column-head">
          <span class="column-dot" style="background:${col.color}"></span>
          <h3>${col.status}</h3><span class="n">${items.length}</span>
          <button class="icon-btn" type="button" data-add="${col.status}" title="Add a task to ${col.status}" aria-label="Add task to ${col.status}">${TF.icon('plus', 17)}</button>
        </header>
        <div class="cards">${items.length ? items.map(card).join('') : `<div class="column-empty">${col.empty}</div>`}</div>
      </section>`;
    }).join('');
  }

  function renderSkeleton() {
    board.innerHTML = COLUMNS.map(() => `<section class="column">
      <div class="skeleton" style="height:18px;width:40%;margin:6px 6px 16px"></div>
      ${'<div class="skeleton" style="height:92px;margin-bottom:10px;border-radius:12px"></div>'.repeat(3)}</section>`).join('');
  }

  async function load() {
    try {
      // the board shows everything, sorted so the most urgent cards are on top
      const data = await api.get('/tasks', { query: { sort: 'due_date', order: 'asc', limit: 200 } });
      tasks = data.tasks;
      render();
      TF.setOverdueBadge(tasks.filter((t) => t.is_overdue).length);
    } catch (err) {
      board.innerHTML = `<div class="alert alert-error" style="grid-column:1/-1">${esc(err.message)}</div>`;
    }
  }

  // Optimistic update: move the card immediately, then tell the server.
  // If the request fails, put it back and show an error.
  async function moveTask(id, status) {
    const task = tasks.find((t) => String(t.id) === String(id));
    if (!task || task.status === status) return;
    const previous = { ...task };
    task.status = status;
    render();
    try {
      const updated = await TF.changeStatus(task, status);
      Object.assign(task, updated);
      render();
      TF.toast(`Moved to ${status}`);
    } catch (err) {
      Object.assign(task, previous);
      render();
      TF.toast(err.message, 'error');
    }
  }

  // ---------- drag & drop ----------
  board.addEventListener('dragstart', (event) => {
    const el = event.target.closest('.board-card');
    if (!el) return;
    event.dataTransfer.setData('text/plain', el.dataset.id);
    event.dataTransfer.effectAllowed = 'move';
    requestAnimationFrame(() => el.classList.add('dragging'));
  });
  board.addEventListener('dragend', (event) => {
    const el = event.target.closest('.board-card');
    if (el) el.classList.remove('dragging');
    board.querySelectorAll('.drag-over').forEach((c) => c.classList.remove('drag-over'));
  });
  board.addEventListener('dragover', (event) => {
    const column = event.target.closest('.column');
    if (!column) return;
    event.preventDefault(); // allows dropping
    event.dataTransfer.dropEffect = 'move';
    board.querySelectorAll('.drag-over').forEach((c) => c !== column && c.classList.remove('drag-over'));
    column.classList.add('drag-over');
  });
  board.addEventListener('dragleave', (event) => {
    const column = event.target.closest('.column');
    if (column && !column.contains(event.relatedTarget)) column.classList.remove('drag-over');
  });
  board.addEventListener('drop', (event) => {
    const column = event.target.closest('.column');
    if (!column) return;
    event.preventDefault();
    column.classList.remove('drag-over');
    moveTask(event.dataTransfer.getData('text/plain'), column.dataset.status);
  });

  // ---------- clicks & keyboard ----------
  board.addEventListener('change', (event) => {
    if (!event.target.matches('[data-move]')) return;
    moveTask(event.target.closest('.board-card').dataset.id, event.target.value);
  });

  async function edit(id) {
    const task = tasks.find((t) => String(t.id) === String(id));
    if (task && (await TF.openTaskModal(task))) load();
  }

  board.addEventListener('click', async (event) => {
    const add = event.target.closest('[data-add]');
    if (add) {
      if (await TF.openTaskModal(null, { status: add.dataset.add })) load();
      return;
    }
    if (event.target.closest('select, label')) return;
    const el = event.target.closest('.board-card');
    if (el) edit(el.dataset.id);
  });
  board.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && event.target.matches('.board-card')) edit(event.target.dataset.id);
  });

  document.getElementById('new-task-btn').addEventListener('click', async () => {
    if (await TF.openTaskModal()) load();
  });

  TF.ready.then(() => {
    renderSkeleton();
    load();
  });
})();
