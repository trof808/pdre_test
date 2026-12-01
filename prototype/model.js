// The prototype exercises the documented “Лесная тропа” control scenario.
window.pdreModel = (() => {
  const date = '2026-12-01';
  const yearOf = value => String(value || '').slice(0, 4);
  const initialPark = {
    id: 1, version: 1, year: '2026', founded: '2015-01-01',
    occupied: '8', positions: '10', existing: '3', needed: '1',
    staffSource: 'Сводка и штатное расписание',
    facilitySource: 'Реестр и план инфраструктуры',
  };

  function newDraft(parkId = 1) {
    return {
      date, period: '1', distance: '5', spacing: '1', hours: '8', walking: '2', group: '10',
      passport: 'Паспорт маршрута', passportEdition: '1', passportLink: '',
      journal: 'Журнал закрытий', journalEdition: '1', journalLink: '',
      calendar: 'Календарь сезона', applicability: 'Заключение эколога',
      closed0: '30', closed1: '30', closed2: '30',
      season0: '150', season1: '150', season2: '150',
      parkId: String(parkId),
    };
  }

  function initialState() {
    return { parks: [{ ...initialPark }], calculations: [], nextId: 1 };
  }

  function newCalculation(state, source, reason) {
    const park = state.parks.findLast(version => version.year === yearOf(date));
    const calculation = {
      id: state.nextId++, draft: source ? { ...source.snapshot.draft } : newDraft(park?.id),
      revision: 0, preview: null, submissions: [], reason: reason || '',
      from: source ? { id: source.calculationId, number: source.number } : null,
    };
    state.calculations.push(calculation);
    return calculation;
  }

  function status(calculation) {
    return calculation.submissions.findLast(item => item.state === 'pending' || item.state === 'fixed')?.state || 'draft';
  }

  function integer(value) {
    const string = String(value).trim();
    return /^\d+$/.test(string) ? BigInt(string) : null;
  }

  function decimal(value) {
    const string = String(value).trim();
    if (!/^\d+(?:[.,]\d+)?$/.test(string)) return null;
    const [whole, fraction = ''] = string.split(/[.,]/);
    return [BigInt(whole + fraction), 10n ** BigInt(fraction.length)];
  }

  function validateRoute(draft) {
    const errors = {};
    if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.date)) errors.date = 'Укажите дату расчёта.';
    const days = integer(draft.period);
    if (days === null || days <= 0n) errors.period = 'Укажите целое число суток больше 0.';
    for (const field of ['distance', 'spacing', 'hours', 'walking', 'group']) {
      const ratio = decimal(draft[field]);
      if (!ratio || ratio[0] <= 0n) errors[field] = 'Укажите значение больше 0.';
    }
    return errors;
  }

  function validatePark(park) {
    const errors = {};
    if (!/^\d{4}$/.test(park.year)) errors.year = 'Укажите год из четырёх цифр.';
    if (!park.founded) errors.founded = 'Укажите дату создания ООПТ.';
    const positions = integer(park.positions);
    const occupied = integer(park.occupied);
    const existing = integer(park.existing);
    const needed = integer(park.needed);
    if (positions === null || positions <= 0n) errors.positions = 'Укажите целое число ставок больше 0.';
    if (occupied === null || (positions !== null && occupied > positions)) {
      errors.occupied = 'Укажите целое число занятых ставок в пределах штатной численности.';
    }
    if (existing === null) errors.existing = 'Укажите целое число объектов от 0.';
    if (needed === null) errors.needed = 'Укажите целое число объектов от 0.';
    if (existing === 0n && needed === 0n) errors.existing = 'Для расчёта требуется положительное общее число объектов.';
    if (!park.staffSource.trim()) errors.staffSource = 'Укажите источник данных о штате.';
    if (!park.facilitySource.trim()) errors.facilitySource = 'Укажите источник данных об инфраструктуре.';
    return errors;
  }

  function calculate(draft, park) {
    const routeErrors = validateRoute(draft);
    if (Object.keys(routeErrors).length) return { routeErrors };

    const [distance, spacing, hours, walking, group] = ['distance', 'spacing', 'hours', 'walking', 'group']
      .map(field => decimal(draft[field]));
    const days = integer(draft.period);
    const bcc = distance[0] * spacing[1] * hours[0] * walking[1] * group[0] * days /
      (distance[1] * spacing[0] * hours[1] * walking[0] * group[1]);
    const errors = {};
    if (!park || park.year !== yearOf(draft.date)) {
      errors.parkId = 'Выберите версию данных парка за год расчёта.';
    }
    const seasons = [0, 1, 2].map(i => integer(draft['season' + i]));
    const closures = [0, 1, 2].map(i => integer(draft['closed' + i]));
    seasons.forEach((season, i) => {
      if (season === null || season <= 0n) errors['season' + i] = 'Укажите продолжительность сезона больше 0 дней.';
      if (closures[i] === null || (season > 0n && closures[i] > season)) {
        errors['closed' + i] = 'Укажите число суток от 0 до продолжительности сезона.';
      }
    });
    if (Object.keys(errors).length) return { errors, bcc: String(bcc) };

    const season = seasons.reduce((sum, value) => sum + value, 0n);
    const closed = closures.reduce((sum, value) => sum + value, 0n);
    const occupied = integer(park.occupied);
    const positions = integer(park.positions);
    const existing = integer(park.existing);
    const total = existing + integer(park.needed);
    const pcc = bcc * (season - closed) / season;
    const rcc = pcc * occupied * existing / (positions * total);
    return {
      result: {
        bcc: String(bcc), pcc: String(pcc), rcc: String(rcc),
        closedMean: Number(closed) / 3, seasonMean: Number(season) / 3,
        fire: Number(season - closed) / Number(season),
        management: Number(occupied * existing) / Number(positions * total),
        unit: days === 1n ? 'чел./сутки' : 'чел. за период',
      },
    };
  }

  function validateSources(draft) {
    const errors = {};
    for (const [field, label] of [['passport', 'паспорт маршрута'], ['journal', 'журнал закрытий'],
      ['calendar', 'календарь сезона'], ['applicability', 'основание применимости']]) {
      if (!draft[field].trim()) errors[field] = 'Укажите ' + label + '.';
    }
    return errors;
  }

  return { date, yearOf, initialState, newCalculation, status, validateRoute, validatePark, calculate, validateSources };
})();
