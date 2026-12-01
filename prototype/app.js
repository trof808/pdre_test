(() => {
  const model = window.pdreModel;
  const view = window.pdreViews;
  const screen = document.querySelector('#screen');
  const roleField = document.querySelector('#role');
  const storageKey = 'pdre-prototype-v1';

  function readState() {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey));
      return saved?.parks?.length && Array.isArray(saved.calculations) ? saved : null;
    } catch {
      return null;
    }
  }

  let state = readState() || model.initialState();
  let role = roleField.value;
  let activePath = '';
  let selectedParkId = state.parks.at(-1).id;
  let parkBuffer = { ...state.parks.at(-1) };
  let filterStatus = '';
  let filterPeriod = '';
  let notice = '';
  let errors = {};
  let partial = null;
  let remark = '';
  let reason = '';
  let shownRevision;

  function save() {
    try { localStorage.setItem(storageKey, JSON.stringify(state)); } catch {}
  }

  const path = () => location.hash.slice(1) || 'calculations';

  function context() {
    const [page, id, number] = path().split('/');
    const item = state.calculations.find(calculation => calculation.id === Number(id));
    const record = item?.submissions.find(submission => submission.number === Number(number));
    const park = state.parks.find(version => version.id === Number(item?.draft.parkId));
    return { page, item, record, park };
  }

  function visible(item) {
    const status = model.status(item);
    if (role === 'author') return true;
    if (role === 'reviewer') return item.submissions.length > 0;
    return role === 'reader' && status === 'fixed';
  }

  function clearFeedback() {
    errors = {};
    notice = '';
    partial = null;
    remark = '';
    reason = '';
  }

  function go(destination, feedback = {}) {
    clearFeedback();
    errors = feedback.errors || {};
    notice = feedback.notice || '';
    if (path() !== destination) location.hash = destination;
    render();
  }

  function showErrors(fields, message = '') {
    errors = fields;
    notice = message;
    render();
    document.getElementById('field-' + Object.keys(fields)[0])?.focus();
  }

  function pageContent({ page, item, record, park }) {
    if (page === 'calculations') {
      return view.calculations(state.calculations.filter(visible), role, filterStatus, filterPeriod);
    }
    if (page === 'park') return view.park(state.parks, selectedParkId, parkBuffer, role === 'data', errors);

    const unreadable = !item || !visible(item);
    if (unreadable) return view.heading('Расчёт недоступен') +
      view.notice('Проверьте выбранную роль и доступность отправки.', 'warn');
    const canEdit = role === 'author' && model.status(item) === 'draft';

    switch (page) {
      case 'calculation': return view.calculation(item, role);
      case 'route': if (canEdit) return view.route(item, errors); break;
      case 'inputs': if (canEdit) return view.inputs(item, state.parks, errors, partial); break;
      case 'preview':
        if (canEdit && item.preview?.revision === item.revision) {
          shownRevision = item.revision;
          return view.preview(item, park);
        }
        if (canEdit) return view.heading('Требуется пересчёт') +
          view.notice('Входные данные изменились. Запустите расчёт ещё раз.', 'warn') +
          '<div class="spaced"><a class="action primary" href="#inputs/' + item.id + '">К исходным данным</a></div>';
        break;
      case 'submission': if (record) return view.submission(item, record, role, remark, errors.remark); break;
      case 'recalc': if (record?.state === 'fixed' && role === 'author') return view.recalc(item, record, reason, errors.reason); break;
      case 'print': if (record?.state === 'fixed' && role === 'reader') return view.print(item, record); break;
    }
    return view.heading('Действие недоступно') + view.notice('Проверьте статус отправки и выбранную роль.', 'warn') +
      '<div class="spaced"><a class="action" href="#calculation/' + item.id + '">К истории расчёта</a></div>';
  }

  function render() {
    activePath = path();
    const current = context();
    const { page, item } = current;
    shownRevision = undefined;
    const labels = {
      park: 'Данные парка', route: 'Маршрут и период', inputs: 'Исходные данные',
      preview: 'Результат', calculation: 'История отправок', submission: 'Отправка',
      recalc: 'Пересчёт', print: 'Печатная версия',
    };
    document.querySelector('#nav-calculations').classList.toggle('active', page !== 'park');
    document.querySelector('#nav-park').classList.toggle('active', page === 'park');
    const crumbs = page === 'park' ? ['Парк «Пример»', labels.park] :
      ['Расчёты', ...(item ? ['Лесная тропа', labels[page]] : [])];
    document.querySelector('#breadcrumbs').innerHTML = crumbs.map(view.esc)
      .join('<span class="crumb-divider" aria-hidden="true">›</span>');
    screen.innerHTML = (notice ? '<div class="feedback">' + view.notice(notice) + '</div>' : '') + pageContent(current);
  }

  function savePark() {
    const fields = model.validatePark(parkBuffer);
    if (Object.keys(fields).length) return showErrors(fields);
    const versions = state.parks.filter(item => item.year === parkBuffer.year);
    const selected = { ...parkBuffer, id: state.parks.at(-1).id + 1, version: (versions.at(-1)?.version || 0) + 1 };
    state.parks.push(selected);
    selectedParkId = selected.id;
    parkBuffer = { ...selected };
    notice = 'Версия ' + selected.version + ' за ' + selected.year + ' год сохранена.';
    errors = {};
    save();
    render();
  }

  function calculate({ item, park }) {
    const outcome = model.calculate(item.draft, park);
    if (outcome.routeErrors) return go('route/' + item.id, { errors: outcome.routeErrors });
    if (outcome.errors) {
      partial = outcome.bcc;
      return showErrors(outcome.errors);
    }
    item.preview = { revision: item.revision, result: outcome.result };
    save();
    go('preview/' + item.id);
  }

  function send() {
    const revision = shownRevision;
    state = readState() || state;
    const { item, park } = context();
    if (!item || model.status(item) !== 'draft' || !item.preview ||
        item.revision !== revision || item.preview.revision !== item.revision || !park) {
      return render();
    }
    const fields = model.validateSources(item.draft);
    if (Object.keys(fields).length) {
      return go((fields.passport ? 'route/' : 'inputs/') + item.id, {
        errors: fields, notice: 'Укажите реквизиты источников, чтобы отправить расчёт.',
      });
    }
    const record = {
      number: item.submissions.length + 1, state: 'pending', remark: '', decided: '',
      snapshot: { draft: { ...item.draft }, park: { ...park }, result: { ...item.preview.result } },
    };
    item.submissions.push(record);
    save();
    go('submission/' + item.id + '/' + record.number);
  }

  function decide(item, record, returnToAuthor) {
    if (returnToAuthor && !remark.trim()) return showErrors({ remark: 'Укажите замечание для автора.' });
    record.state = returnToAuthor ? 'returned' : 'fixed';
    record.remark = returnToAuthor ? remark.trim() : '';
    record.decided = record.snapshot.draft.date;
    if (returnToAuthor) item.preview = null;
    save();
    if (returnToAuthor) return go('calculation/' + item.id);
    go('submission/' + item.id + '/' + record.number);
  }

  function action(name) {
    const { page, item, record } = context();
    const canEdit = role === 'author' && item && model.status(item) === 'draft';
    switch (name) {
      case 'new':
        if (role !== 'author') return;
        const draft = model.newCalculation(state);
        save();
        return go('route/' + draft.id);
      case 'save-park': if (role === 'data' && page === 'park') return savePark(); break;
      case 'save-draft':
        if (!canEdit) return;
        save();
        notice = 'Черновик сохранён.';
        return render();
      case 'next':
        if (!canEdit) return;
        const fields = model.validateRoute(item.draft);
        if (Object.keys(fields).length) return showErrors(fields);
        return go('inputs/' + item.id);
      case 'calculate': if (canEdit) return calculate(context()); break;
      case 'send': if (canEdit && page === 'preview') return send(); break;
      case 'return':
      case 'accept':
        if (role === 'reviewer' && record?.state === 'pending') return decide(item, record, name === 'return');
        break;
      case 'recalculate':
        if (role !== 'author' || record?.state !== 'fixed') return;
        if (!reason.trim()) return showErrors({ reason: 'Укажите причину пересчёта.' });
        const recalc = model.newCalculation(state, { ...record, calculationId: item.id }, reason.trim());
        save();
        return go('route/' + recalc.id);
      case 'print': if (role === 'reader' && record?.state === 'fixed') window.print(); break;
    }
  }

  screen.addEventListener('click', event => {
    const button = event.target.closest('button[data-action]');
    if (button) action(button.dataset.action);
  });

  screen.addEventListener('submit', event => {
    event.preventDefault();
    const { page } = context();
    const primary = { route: 'next', inputs: 'calculate', park: 'save-park', recalc: 'recalculate' };
    action(primary[page]);
  });

  screen.addEventListener('input', ({ target }) => {
    const name = target.name;
    const value = target.value;
    const form = target.closest('form')?.dataset.form;
    if (form === 'review') remark = value;
    if (form === 'recalc') reason = value;
    if (form === 'park' && role === 'data' && name in parkBuffer) parkBuffer[name] = value;
    const { item } = context();
    if (form !== 'draft' || role !== 'author' || !item || !(name in item.draft) || item.draft[name] === value) return;
    item.draft[name] = value;
    item.revision++;
    item.preview = null;
    partial = null;
    if (name === 'date') document.querySelector('#field-yearOfDate').value = model.yearOf(value);
    save();
  });

  screen.addEventListener('change', ({ target }) => {
    switch (target.name) {
      case 'filterStatus': filterStatus = target.value; break;
      case 'filterPeriod': filterPeriod = target.value; break;
      case 'activePark':
        selectedParkId = Number(target.value);
        parkBuffer = { ...state.parks.find(item => item.id === selectedParkId) };
        clearFeedback();
        break;
      case 'parkId': break;
      default: return;
    }
    render();
  });

  roleField.addEventListener('change', () => {
    role = roleField.value;
    clearFeedback();
    render();
  });

  window.addEventListener('hashchange', () => {
    if (activePath !== path()) {
      clearFeedback();
      render();
    }
    window.scrollTo(0, 0);
  });

  window.addEventListener('storage', event => {
    if (event.key !== storageKey) return;
    state = readState() || model.initialState();
    if (!state.parks.some(item => item.id === selectedParkId)) {
      selectedParkId = state.parks.at(-1).id;
      parkBuffer = { ...state.parks.at(-1) };
    }
    render();
  });

  render();
})();
