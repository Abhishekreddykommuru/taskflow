// Create / edit task dialog, shared by the dashboard, task list and board.
// TF.openTaskModal(task?, defaults?) → Promise<savedTask | null>
(function () {
  'use strict';
  const TF = window.TF;
  const esc = TF.escapeHtml;

  TF.openTaskModal = function openTaskModal(task = null, defaults = {}) {
    const editing = Boolean(task);
    const values = {
      title: '',
      description: '',
      priority: 'Medium',
      status: 'Pending',
      due_date: '',
      ...defaults,
      ...(task || {}),
    };

    const priorityOptions = ['Low', 'Medium', 'High']
      .map(
        (p) => `<input type="radio" name="priority" id="prio-${p}" value="${p}" ${values.priority === p ? 'checked' : ''}>
                <label for="prio-${p}"><span class="prio-dot ${p.toLowerCase()}"></span>${p}</label>`,
      )
      .join('');
    const statusOptions = TF.STATUSES.map((s) => `<option ${values.status === s ? 'selected' : ''}>${s}</option>`).join('');

    return new Promise((resolve) => {
      let saved = null;
      const { dialog, close } = TF.openModal({
        onClose: () => resolve(saved),
        html: `
        <form novalidate>
          <div class="modal-header">
            <h2>${editing ? 'Edit task' : 'New task'}</h2>
            <button type="button" class="icon-btn" data-close aria-label="Close">${TF.icon('x', 18)}</button>
          </div>
          <div class="modal-body">
            <div class="alert alert-error" data-form-error hidden></div>
            <div class="field">
              <label for="task-title">Title</label>
              <input class="input" id="task-title" name="title" maxlength="200" placeholder="e.g. Prepare interview notes" value="${esc(values.title)}" autofocus>
              <div class="field-error" data-error-for="title"></div>
            </div>
            <div class="field">
              <div class="label-row"><label for="task-desc">Description</label><span class="field-hint">Optional</span></div>
              <textarea class="textarea" id="task-desc" name="description" maxlength="5000" placeholder="Add details, links or notes…">${esc(values.description || '')}</textarea>
              <div class="field-error" data-error-for="description"></div>
            </div>
            <div class="field">
              <span class="label">Priority</span>
              <div class="segmented" role="radiogroup" aria-label="Priority">${priorityOptions}</div>
              <div class="field-error" data-error-for="priority"></div>
            </div>
            <div class="row-2">
              <div class="field">
                <label for="task-status">Status</label>
                <select class="select" id="task-status" name="status">${statusOptions}</select>
                <div class="field-error" data-error-for="status"></div>
              </div>
              <div class="field">
                <label for="task-due">Due date</label>
                <input class="input" type="date" id="task-due" name="due_date" value="${esc(values.due_date || '')}">
                <div class="field-error" data-error-for="due_date"></div>
              </div>
            </div>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-secondary" data-close>Cancel</button>
            <button type="submit" class="btn btn-primary">${editing ? 'Save changes' : 'Create task'}</button>
          </div>
        </form>`,
      });

      const form = dialog.querySelector('form');
      const formError = form.querySelector('[data-form-error]');
      const submitBtn = form.querySelector('[type="submit"]');

      // Client-side validation = instant feedback. The server validates again.
      function validate(data) {
        const errors = {};
        if (!data.title) errors.title = 'Title is required';
        else if (data.title.length > 200) errors.title = 'Title must be at most 200 characters';
        if (data.due_date && !/^\d{4}-\d{2}-\d{2}$/.test(data.due_date)) errors.due_date = 'Pick a valid date';
        return errors;
      }

      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        TF.clearErrors(form);
        formError.hidden = true;

        const data = {
          title: form.elements.title.value.trim(),
          description: form.elements.description.value.trim(),
          priority: form.elements.priority.value,
          status: form.elements.status.value,
          due_date: form.elements.due_date.value || null,
        };
        if (TF.showErrors(form, validate(data))) return;

        TF.setLoading(submitBtn, true, editing ? 'Saving…' : 'Creating…');
        try {
          const response = editing ? await api.put(`/tasks/${task.id}`, data) : await api.post('/tasks', data);
          saved = response.task;
          TF.toast(editing ? 'Task updated' : 'Task created');
          close(saved);
        } catch (err) {
          TF.setLoading(submitBtn, false);
          if (!TF.showErrors(form, err.details)) {
            formError.textContent = err.message;
            formError.hidden = false;
          }
        }
      });
    });
  };

  // Shared delete flow with confirmation
  TF.deleteTask = async function deleteTask(task) {
    const ok = await TF.confirm({
      title: 'Delete this task?',
      message: `"${task.title}" will be permanently deleted. This can't be undone.`,
      confirmText: 'Delete task',
    });
    if (!ok) return false;
    try {
      await api.delete(`/tasks/${task.id}`);
      TF.toast('Task deleted');
      return true;
    } catch (err) {
      TF.toast(err.message, 'error');
      return false;
    }
  };

  // Shared status change
  TF.changeStatus = async function changeStatus(task, status) {
    const { task: updated } = await api.patch(`/tasks/${task.id}/status`, { status });
    return updated;
  };
})();
