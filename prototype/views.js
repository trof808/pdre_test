window.pdreViews = (() => {
  const { yearOf, status } = window.pdreModel;
  const numberFormat = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 4 });
  const statuses = {
    draft: ['Черновик', ''], pending: ['На проверке', 'blue'],
    returned: ['Возвращена', 'amber'], fixed: ['Зафиксирован', 'green'],
  };
  const nf = value => numberFormat.format(typeof value === 'string' && /^\d+$/.test(value) ? BigInt(value) : Number(value));
  const esc = value => String(value ?? '').replace(/[&<>"']/g,
    character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
  const date = value => value ? value.split('-').reverse().join('.') : '—';
  const period = value => Number(value) === 1 ? '1 сутки' : nf(value) + ' сут.';
  const edition = (name, version) => (name || 'Реквизиты не заполнены') + (version ? ', ред. ' + version : '');
  const resultValue = result => nf(result.rcc) + ' ' + result.unit;

  function button(label, action, style = '') {
    return `<button type="button" class="action ${style}" data-action="${esc(action)}">${esc(label)}</button>`;
  }

  function link(label, route, style = '') {
    return `<a class="action ${style}" href="#${route}">${esc(label)}</a>`;
  }

  function badge(state) {
    const [label, tone] = statuses[state];
    return `<span class="chip status ${tone}">${label}</span>`;
  }

  function heading(title, description = '', state = '', action = '') {
    return `<div class="page-title"><div><div class="title-stack"><h1>${esc(title)}</h1>${state ? badge(state) : ''}</div>
      ${description ? `<p>${esc(description)}</p>` : ''}</div>${action ? `<div class="page-action">${action}</div>` : ''}</div>`;
  }

  function card(title, body, className = '') {
    const header = title ? `<div class="section-head"><h2>${esc(title)}</h2></div>` : '';
    return `<section class="card ${className}">${header}${body}</section>`;
  }

  const grid = (type, ...items) => `<div class="grid ${type}">${items.join('')}</div>`;
  const stack = (...items) => `<div class="stack">${items.join('')}</div>`;
  const bar = (left, ...actions) => `<div class="actions">${left}<div class="right">${actions.join('')}</div></div>`;
  const form = (type, body) => `<form data-form="${type}" novalidate>${body}</form>`;

  function field(name, label, value, options = {}) {
    const { error = '', type = 'text', readOnly = false, unit = '', mode = '', placeholder = '' } = options;
    const id = 'field-' + name;
    return `<div class="field"><label class="field-label" for="${id}">${esc(label)}</label>
      <div class="field-control${unit ? ' has-unit' : ''}">
        <input id="${id}" name="${name}" type="${type}" class="input${error ? ' error' : ''}" maxlength="${mode ? 18 : 180}"
          value="${esc(value)}" placeholder="${esc(placeholder)}"${mode ? ` inputmode="${mode}"` : ''}${readOnly ? ' readonly' : ''}
          ${error ? `aria-invalid="true" aria-describedby="${id}-error"` : ''}>
        ${unit ? `<span class="unit">${esc(unit)}</span>` : ''}
      </div>${error ? `<small id="${id}-error" class="field-message">${esc(error)}</small>` : ''}</div>`;
  }

  function select(name, label, choices, value, error = '') {
    return `<div class="field"><label class="field-label" for="field-${name}">${label}</label>
      <select class="input${error ? ' error' : ''}" id="field-${name}" name="${name}"${error ? ' aria-invalid="true"' : ''}>
        ${choices.map(([id, title]) => `<option value="${esc(id)}"${String(value) === String(id) ? ' selected' : ''}>${esc(title)}</option>`).join('')}
      </select>${error ? `<small class="field-message">${esc(error)}</small>` : ''}</div>`;
  }

  function textarea(name, label, value, error = '') {
    return `<div class="field"><label class="field-label" for="field-${name}">${label}</label>
      <textarea class="input${error ? ' error' : ''}" id="field-${name}" name="${name}" maxlength="500" rows="3"
        ${error ? 'aria-invalid="true"' : ''}>${esc(value)}</textarea>
      ${error ? `<small class="field-message">${esc(error)}</small>` : ''}</div>`;
  }

  function descriptions(items) {
    return `<dl class="dl">${items.map(([label, value]) => `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>`;
  }

  function table(columns, rows, className = '') {
    const header = columns.map(label => `<th scope="col">${esc(label)}</th>`).join('');
    const cells = rows.map(row => `<tr>${row.map(value => `<td>${value}</td>`).join('')}</tr>`).join('');
    return `<div class="table-wrap"><table class="${className}"><thead><tr>${header}</tr></thead><tbody>${cells}</tbody></table></div>`;
  }

  function controls(values, errors, readOnly = false) {
    return (name, label, options = {}) => field(name, label, values[name],
      { ...options, error: errors[name], readOnly: readOnly || options.readOnly });
  }

  function notice(message, tone = '') {
    return `<div class="note ${tone}" role="${tone ? 'alert' : 'status'}">${esc(message)}</div>`;
  }

  function calculations(items, role, selectedStatus, selectedPeriod) {
    const actions = role === 'author' ? button('+ Новый расчёт', 'new', 'primary') : '';
    const matched = items.filter(item => (!selectedStatus || status(item) === selectedStatus) &&
      (!selectedPeriod || Number(item.draft.period) === Number(selectedPeriod)));
    const statusesForFilter = [
      ['', 'Все статусы'], ['draft', 'Черновик'], ['pending', 'На проверке'], ['fixed', 'Зафиксирован'],
    ];
    const filters = `<div class="filter">${grid('cols2',
      select('filterStatus', 'Статус', statusesForFilter, selectedStatus),
      field('filterPeriod', 'Период (сутки)', selectedPeriod, { mode: 'numeric', placeholder: 'Любой период' }))}</div>`;
    const content = matched.length ? table(['Расчёт', 'Период', 'Статус', 'ПДРЕ', ''],
      matched.map(item => {
        const current = item.submissions.at(-1);
        const result = status(item) === 'draft' ? item.preview?.result : current?.snapshot.result;
        const detail = item.from ? 'Пересчёт расчёта ' + item.from.id : 'Первичный';
        return [`<strong>Лесная тропа</strong><small class="under">Расчёт ${item.id} · ${detail}</small>`,
          esc(period(item.draft.period)), badge(status(item)), esc(result ? resultValue(result) : '—'),
          link('Открыть', 'calculation/' + item.id, 'small')];
      }), 'history-table') : `<div class="empty-state"><h2>${items.length ? 'Расчёты не найдены' : 'Расчётов пока нет'}</h2>
      ${role === 'author' && !items.length ? '<p>Создайте расчёт для Лесной тропы.</p>' : ''}</div>`;
    return heading('Расчёты ПДРЕ', 'Парк «Пример»', '', actions) + card('', filters + content);
  }

  function park(versions, activeId, values, editable, errors) {
    const input = controls(values, errors, !editable);
    const selected = versions.find(item => item.id === activeId);
    const versionLabel = editable ? 'Новая версия' : 'Версия ' + selected.version;
    return heading('Общие данные парка', 'Парк «Пример»') + form('park',
      grid('split',
        stack(
          card('Версия общих данных', grid('cols3',
            input('year', 'Год расчёта', { mode: 'numeric' }),
            field('versionLabel', 'Версия', versionLabel, { readOnly: true }),
            input('founded', 'Дата создания ООПТ', { type: 'date', readOnly: true })) +
            '<p class="documentation">Источник даты создания · Акт о создании ООПТ</p>'),
          card('Штат и инфраструктура', grid('cols2',
            input('occupied', 'Занятые штатные единицы', { unit: 'ставок', mode: 'numeric' }),
            input('positions', 'Предусмотренные штатные единицы', { unit: 'ставок', mode: 'numeric' }),
            input('existing', 'Фактически используемые объекты', { unit: 'объекта', mode: 'numeric' }),
            input('needed', 'Нужны по плану на три года', { unit: 'объекта', mode: 'numeric' }),
            input('staffSource', 'Источник данных о штате'),
            input('facilitySource', 'Источник данных об инфраструктуре')))),
        stack(
          card('Сохранённые версии', select('activePark', 'Версия', versions.map(item => [item.id,
            item.year + ', версия ' + item.version]), activeId)),
          card('Посещаемость и опросы', descriptions([
            ['Турпоток за предыдущий год', '800 туристов'], ['Разрешения за три года', '600 в год'],
          ])),
          card('Сведения о территории', descriptions([
            ['Населённые пункты в ООПТ и в пределах 3 км', 'Отсутствуют'], ['Источник', 'Схема границ'],
          ])))) +
      (editable ? bar('', button('Сохранить версию', 'save-park', 'primary')) : ''));
  }

  function route(calculation, errors) {
    const d = calculation.draft;
    const input = controls(d, errors);
    return heading('Маршрут и период', 'Лесная тропа · Расчёт ' + calculation.id, 'draft') + form('draft',
      grid('split',
        stack(
          card('Дата и режим посещения', grid('cols3', input('date', 'Дата расчёта', { type: 'date' }),
            field('yearOfDate', 'Год', yearOf(d.date), { readOnly: true }),
            input('period', 'Период', { unit: 'сутки', mode: 'numeric' }),
            field('kind', 'Тип маршрута', 'Однодневный', { readOnly: true }),
            field('access', 'Режим посещения', 'Без фиксированных часов', { readOnly: true }),
            field('entrances', 'Входы', '1', { readOnly: true }))),
          card('Параметры маршрута', grid('cols2',
            input('distance', 'Длина маршрута', { unit: 'км', mode: 'decimal' }),
            input('group', 'Средняя группа с сопровождающими', { unit: 'чел.', mode: 'decimal' }),
            input('spacing', 'Оптимальный интервал между группами', { unit: 'км', mode: 'decimal' }),
            input('walking', 'Время прохождения с остановками', { unit: 'ч', mode: 'decimal' }),
            input('hours', 'Световой день', { unit: 'ч', mode: 'decimal' })))),
        stack(card('Источник параметров', stack(input('passport', 'Название документа'),
          input('passportEdition', 'Редакция'), input('passportLink', 'Архивная ссылка (при наличии)', { type: 'url' }))),
        card('Формула базовой ёмкости', descriptions([['Основание', 'Правила № 1811, п. 14'], ['Дневные переходы', '1']])))) +
      bar(link('К расчётам', 'calculations', 'quiet'), button('Сохранить черновик', 'save-draft'),
        button('К исходным данным →', 'next', 'primary')));
  }

  function inputs(calculation, versions, errors, partial) {
    const d = calculation.draft;
    const input = controls(d, errors);
    const year = Number(yearOf(d.date));
    const rows = [year - 3, year - 2, year - 1].map((item, i) => [
      `<b>${item}</b>`, input('closed' + i, 'Суток ограничений за ' + item, { mode: 'numeric' }),
      input('season' + i, 'Суток сезона за ' + item, { mode: 'numeric' }),
    ]);
    const parkVersion = versions.find(item => String(item.id) === d.parkId);
    const options = [['', 'Выберите версию'], ...versions.filter(item => Number(item.year) === year).map(item =>
      [item.id, item.year + ', версия ' + item.version])];
    const summary = parkVersion ? descriptions([
      ['Занятый штат', parkVersion.occupied + ' из ' + parkVersion.positions + ' ставок'],
      ['Инфраструктура', parkVersion.existing + ' фактически, ' + parkVersion.needed + ' в плане'],
      ['Турпоток за предыдущий год', '800 туристов'], ['Разрешения', '600 в год'],
    ]) : '';
    return heading('Исходные данные и коэффициенты', 'Лесная тропа · Расчёт ' + calculation.id, 'draft') +
      form('draft', grid('split',
        stack(
          card('Пожароопасность', grid('cols2', field('fireApplies', 'Применимость', 'Применяется', { readOnly: true }),
            input('applicability', 'Основание')) +
            `<div class="spaced">${table(['Год', 'Суток ограничений', 'Суток сезона'], rows, 'entry')}</div>`),
          card('Источники наблюдений', grid('cols2',
            input('journal', 'Журнал закрытий'), input('journalEdition', 'Редакция журнала'),
            input('calendar', 'Календарь сезона'), input('journalLink', 'Ссылка на журнал (при наличии)', { type: 'url' })))),
        stack(
          card('Версия данных парка', select('parkId', 'Парк «Пример»', options, d.parkId, errors.parkId) + summary),
          card('Другие группы поправок', descriptions([['Социальные', 'По сведениям о турпотоке'],
            ['Социально-экономические', 'По реестру разрешений'], ['Социокультурные', 'По границам ООПТ']])))) +
        (partial !== null ? `<div class="spaced">${notice('Базовая ёмкость: ' + nf(partial) + ' чел. за выбранный период.')}</div>` : '') +
        bar(link('← К маршруту и периоду', 'route/' + calculation.id, 'quiet'),
          button('Сохранить черновик', 'save-draft'), button('Рассчитать', 'calculate', 'primary')));
  }

  function metric(result, compact = false) {
    return card('', `<p class="metric-name">Предельно допустимая рекреационная ёмкость</p>
      <p class="metric-number"><b>${nf(result.rcc)}</b><span>${esc(result.unit)}</span></p>` +
      (compact ? '' : grid('cols3',
        `<div class="key"><b>${nf(result.bcc)}</b>Базовая ёмкость</div>`,
        `<div class="key"><b>${nf(result.pcc)}</b>Потенциальная ёмкость</div>`,
        `<div class="key"><b>${nf(result.management)}</b>Управленческий коэффициент</div>`)), 'metric');
  }

  function formulas(d, p, r) {
    const [distance, spacing, hours, walking, group, days] = [d.distance, d.spacing, d.hours, d.walking, d.group, d.period]
      .map(value => nf(value.replace(',', '.')));
    const capacity = value => nf(value) + ' ' + r.unit;
    const rows = [
      ['Базовая ёмкость', `${distance} / ${spacing} × ${hours} / ${walking} × ${group} × ${days}`, capacity(r.bcc)],
      ['Поправка за пожароопасность', '1 − ' + nf(r.closedMean) + ' / ' + nf(r.seasonMean), nf(r.fire)],
      ['Потенциальная ёмкость', nf(r.bcc) + ' × ' + nf(r.fire) + ' × 1 × 1 × 1', capacity(r.pcc)],
      ['Управленческий коэффициент', p.occupied + ' / ' + p.positions + ' × ' + p.existing + ' / (' + p.existing + ' + ' + p.needed + ')', nf(r.management)],
      ['ПДРЕ', nf(r.pcc) + ' × ' + nf(r.management), capacity(r.rcc)],
    ];
    return table(['Шаг', 'Подстановка', 'Результат'], rows.map(([label, operation, value]) =>
      [esc(label), `<span class="formula">${esc(operation)}</span>`, `<b>${esc(value)}</b>`]));
  }

  function archive(url) {
    const value = url.trim();
    return /^https?:\/\//i.test(value) ? ` <a class="text-link" href="${esc(value)}" target="_blank" rel="noopener noreferrer">Открыть в архиве парка</a>` : '';
  }

  function sourceList(d, p, r, all = false) {
    const year = Number(yearOf(d.date));
    const rows = [
      [edition(d.passport, d.passportEdition), nf(d.distance.replace(',', '.')) + ' км · Интервал ' +
        d.spacing + ' км · ' + d.group + ' чел. · ' + d.hours + ' ч / ' + d.walking + ' ч', archive(d.passportLink)],
      [edition(d.journal, d.journalEdition), nf(r.closedMean) + ' суток ограничений в среднем за ' +
        (year - 3) + '–' + (year - 1), archive(d.journalLink)],
      [d.calendar, nf(r.seasonMean) + ' суток сезона в среднем за ' + (year - 3) + '–' + (year - 1), ''],
    ];
    if (all) rows.push([d.applicability, 'Применима поправка за пожароопасность', ''],
      [p.staffSource, p.occupied + ' из ' + p.positions + ' ставок на 31.12.' + (year - 1), ''],
      [p.facilitySource, p.existing + ' объектов на 31.12.' + (year - 1) + ', ' + p.needed + ' по плану', ''],
      ['Сводка турпотока', '800 туристов за ' + (year - 1) + ' год', ''],
      ['Реестр разрешений', '600 разрешений в год за ' + (year - 3) + '–' + (year - 1), ''],
      ['Схема границ', 'Населённых пунктов в ООПТ и в пределах 3 км нет', ''],
      ['Акт о создании ООПТ', date(p.founded), '']);
    return table(['Источник', 'Использованные данные'], rows.map(([name, value, url]) => [esc(name), esc(value) + url]));
  }

  function preview(calculation, park) {
    const { draft, preview: { result } } = calculation;
    return heading('Предварительный результат', 'Лесная тропа · ' + date(draft.date) + ' · ' + period(draft.period), 'draft') +
      grid('split', stack(metric(result), card('Формулы и коэффициенты', formulas(draft, park, result))),
        stack(card('Версии данных и методики', descriptions([
          ['Данные парка', park.year + ', версия ' + park.version], ['Методика', 'Версия 1'],
          ['Формула базовой ёмкости', 'Правила № 1811, п. 14'],
        ])), card('Исходные документы', sourceList(draft, park, result)))) +
      bar(link('← К исходным данным', 'inputs/' + calculation.id, 'quiet'), button('Отправить на проверку', 'send', 'primary'));
  }

  function calculation(item, role) {
    const currentStatus = status(item);
    const last = item.submissions.at(-1);
    const buttons = [];
    if (role === 'author' && currentStatus === 'draft') {
      buttons.push(link(last?.state === 'returned' ? 'Исправить исходные данные' : 'Продолжить черновик',
        (last?.state === 'returned' ? 'inputs/' : 'route/') + item.id, 'primary'));
    }
    if (currentStatus !== 'draft') buttons.push(link('Открыть отправку № ' + last.number,
      'submission/' + item.id + '/' + last.number, 'primary'));
    const rows = item.submissions.map(value => [
      '№ ' + value.number, badge(value.state), esc(resultValue(value.snapshot.result)),
      esc(value.remark || '—'), link('Открыть', 'submission/' + item.id + '/' + value.number, 'small'),
    ]);
    const returned = currentStatus === 'draft' && last?.state === 'returned' ?
      notice('Отправка № ' + last.number + ' возвращена. Замечание: «' + last.remark + '».', 'warn') : '';
    return heading('Лесная тропа', 'Расчёт ' + item.id + ' · ' + date(item.draft.date) + ' · ' + period(item.draft.period),
      currentStatus, buttons.join('')) +
      stack(returned, item.from ? card('Основание пересчёта',
        descriptions([['Исходный расчёт', '№ ' + item.from.id], ['Причина', item.reason]])) : '',
      card('История отправок', rows.length ? table(['Отправка', 'Статус', 'Результат', 'Замечание', ''], rows) :
        '<p class="muted">Отправок пока нет.</p>'));
  }

  function submission(item, record, role, remark, error) {
    const { draft, park, result } = record.snapshot;
    const suffix = item.id + '/' + record.number;
    let actions = '';
    if (record.state === 'pending' && role === 'reviewer') {
      actions = card('Решение проверяющего', form('review', textarea('remark', 'Замечание при возврате', remark, error) +
        `<div class="action-group spaced">${button('Вернуть с замечанием', 'return', 'warning')}${button('Зафиксировать', 'accept', 'primary')}</div>`));
    } else if (record.state === 'pending' && role === 'author') {
      actions = notice('Расчёт отправлен. Для проверки выберите роль «Проверяющий».');
    } else if (record.state === 'fixed' && role === 'reader') {
      actions = link('Печатная версия', 'print/' + suffix, 'primary block');
    } else if (record.state === 'fixed' && role === 'author') {
      actions = link('Создать пересчёт', 'recalc/' + suffix, 'primary block');
    } else if (record.state === 'fixed' && role === 'reviewer') {
      actions = notice('Печатная версия доступна в роли «Просмотр и выгрузка».');
    } else if (record.state === 'returned') {
      actions = notice('Замечание: «' + record.remark + '».', 'warn');
    }
    const details = [['Данные парка', park.year + ', версия ' + park.version], ['Методика', 'Версия 1']];
    if (record.decided) details.push(['Проверяющий', 'Проверяющий парка'], ['Дата решения', date(record.decided)]);
    return heading('Отправка № ' + record.number, 'Лесная тропа · Расчёт ' + item.id + ' · ' + date(draft.date), record.state) +
      grid('review-grid',
        stack(metric(result, true), card('Формулы и коэффициенты', formulas(draft, park, result)),
          card('Документы в отправке', sourceList(draft, park, result, true))),
        stack(card('Сведения об отправке', descriptions(details)), actions,
          link('← К истории расчёта', 'calculation/' + item.id, 'quiet')));
  }

  function recalc(item, record, reason, error) {
    const r = record.snapshot.result;
    return heading('Создать пересчёт', 'Лесная тропа · Исходный расчёт ' + item.id) +
      grid('split', card('Причина пересчёта', form('recalc', textarea('reason', 'Укажите, какие данные изменились', reason, error) +
        bar(link('Отмена', 'submission/' + item.id + '/' + record.number, 'quiet'), button('Создать черновик', 'recalculate', 'primary')))),
      card('Исходная отправка', descriptions([['Номер отправки', '№ ' + record.number], ['ПДРЕ', resultValue(r)],
        ['Журнал закрытий', edition(record.snapshot.draft.journal, record.snapshot.draft.journalEdition)]])));
  }

  function print(item, record) {
    const { draft, park, result } = record.snapshot;
    const year = yearOf(draft.date);
    return `<div class="print-toolbar">${link('← К отправке № ' + record.number, 'submission/' + item.id + '/' + record.number, 'quiet')}
      ${button('Печать', 'print', 'primary')}</div>
      <article class="paper">
        <div class="paper-status">${badge('fixed')}</div>
        <div class="paper-header"><p>Парк «Пример»</p><h1>Расчёт ПДРЕ</h1><h2>Лесная тропа</h2></div>
        <div class="paper-meta grid cols3"><div><span class="muted">Дата и год расчёта</span><b>${date(draft.date)} / ${year}</b></div>
          <div><span class="muted">Период</span><b>${period(draft.period)}</b></div>
          <div><span class="muted">Расчёт и отправка</span><b>Расчёт ${item.id} · Отправка № ${record.number}</b></div></div>
        <p class="documentation">Методика, версия 1 · Правила № 1811, п. 14 · Приказ № 688, прил. 1–2</p>
        <div class="result-line"><b>Предельно допустимая рекреационная ёмкость</b><strong>${resultValue(result)}</strong></div>
        <h2 class="section-title">Расчёт</h2>${formulas(draft, park, result)}
        <h2 class="section-title">Исходные данные и источники</h2>${sourceList(draft, park, result, true)}
      </article>`;
  }

  return { calculations, park, route, inputs, preview, calculation, submission, recalc, print, heading, notice, esc };
})();
