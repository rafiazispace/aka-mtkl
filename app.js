(function () {
  'use strict';

  // Data asli dari data.js: total penduduk tiap kabupaten/kota
  const ALL = DATA_WILAYAH.map(([nama, negara, total], i) => ({ id: i + 1, region: `${nama}, ${negara}`, negara, population: total }));
  const MAX_PILIH = 8;
  let pool = ALL.filter((d) => d.negara === 'ID').sort((a, b) => b.population - a.population).slice(0, MAX_PILIH); // hanya kota yang dicentang
  const MAX_UJI = ALL.length; // seluruh dataset
  const BATCH_SIZES = [1, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 100000, MAX_UJI];
  const MIN_MEASURE_MS = 25;

  const state = {
    history: [],
    chart: null,
    isRunning: false,
    chartScale: 'linear',
    chartFilter: 'all',
    sim: {
      mode: 'iterative',
      baseData: [],
      steps: [],
      stepIndex: 0,
      timerId: null
    }
  };

  // Benchmark DOM Elements
  const form = document.getElementById('benchmark-form');
  const inputSizeEl = document.getElementById('input-size');
  const inputSizeSliderEl = document.getElementById('input-size-slider');
  const scenarioSelectEl = document.getElementById('scenario-select');
  const orderSelectEl = document.getElementById('order-select');
  const presetButtons = Array.from(document.querySelectorAll('.chip-btn'));
  const runBtn = document.getElementById('run-btn');
  const batchBtn = document.getElementById('batch-btn');
  const resetBtn = document.getElementById('reset-btn');
  const formErrorEl = document.getElementById('form-error');
  const statusBannerEl = document.getElementById('status-banner');

  const metricIterativeEl = document.getElementById('metric-iterative');
  const metricRecursiveEl = document.getElementById('metric-recursive');
  const metricWinnerEl = document.getElementById('metric-winner');
  const metricValidationEl = document.getElementById('metric-validation');
  const validationBadgeEl = document.getElementById('validation-badge');
  const samplePreviewEl = document.getElementById('sample-preview');

  const resultsTbodyEl = document.getElementById('results-tbody');
  const historyCountEl = document.getElementById('history-count');
  const exportCsvBtn = document.getElementById('export-csv-btn');
  const chartCanvas = document.getElementById('runtime-chart');
  const chartScenarioFilterEl = document.getElementById('chart-scenario-filter');
  const chartScaleBtn = document.getElementById('chart-scale-btn');

  // Simulation DOM Elements
  const simModeBtns = Array.from(document.querySelectorAll('[data-sim-mode]'));
  const simBarsEl = document.getElementById('sim-bars');
  const simPlayBtn = document.getElementById('sim-play-btn');
  const simStepBtn = document.getElementById('sim-step-btn');
  const simShuffleBtn = document.getElementById('sim-shuffle-btn');
  const simResetBtn = document.getElementById('sim-reset-btn');
  const simSpeedEl = document.getElementById('sim-speed');
  const simStepCounterEl = document.getElementById('sim-step-counter');
  const simNarrationEl = document.getElementById('sim-narration');

  /* ==========================================================================
     1. Core Merge Sort Algorithms & Dataset Generator
     ========================================================================== */

  function shuffle(list) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // Susunan yang memaksa perbandingan maksimum saat merge (kiri dan kanan bergantian)
  function worstArrangement(sorted) {
    if (sorted.length <= 1) return sorted;
    return worstArrangement(sorted.filter((_, i) => i % 2 === 0))
      .concat(worstArrangement(sorted.filter((_, i) => i % 2 === 1)));
  }

  // Data uji dari seluruh kota; di atas 514 data, nilai asli dipakai berulang
  // Fisher-Yates parsial: hanya mengacak n elemen yang dibutuhkan, O(n)
  const urutanAcak = Uint32Array.from(ALL, (_, i) => i);
  function ambilAcak(n) {
    return Array.from({ length: n }, (_, i) => {
      const j = i + Math.floor(Math.random() * (urutanAcak.length - i));
      const t = urutanAcak[i];
      urutanAcak[i] = urutanAcak[j];
      urutanAcak[j] = t;
      return ALL[urutanAcak[i]];
    });
  }

  function generatePopulationDataset(n, scenario, order) {
    const sample = ambilAcak(n);
    if (scenario === 'average') return sample;
    const dir = order === 'asc' ? 1 : -1;
    sample.sort((a, b) => dir * (a.population - b.population));
    return scenario === 'worst' ? worstArrangement(sample) : sample;
  }

  // Ulangi pengurutan sampai cukup lama agar terukur, lalu ambil rata-ratanya
  function measure(sortFn, base, order) {
    const result = sortFn(base.slice(), order); // pemanasan
    let runs = 0;
    const t0 = performance.now();
    let elapsed = 0;
    do {
      sortFn(base.slice(), order);
      runs++;
      elapsed = performance.now() - t0;
    } while (elapsed < MIN_MEASURE_MS || runs < 3); // minimal 3 kali untuk N besar
    return { result, time: elapsed / runs };
  }

  function shouldTakeLeft(leftItem, rightItem, order) {
    if (order === 'asc') {
      return leftItem.population <= rightItem.population;
    }
    return leftItem.population >= rightItem.population;
  }

  function merge(arr, aux, left, mid, right, order) {
    for (let k = left; k <= right; k++) {
      aux[k] = arr[k];
    }

    let i = left;
    let j = mid + 1;
    let k = left;

    while (i <= mid && j <= right) {
      if (shouldTakeLeft(aux[i], aux[j], order)) {
        arr[k] = aux[i];
        i++;
      } else {
        arr[k] = aux[j];
        j++;
      }
      k++;
    }

    while (i <= mid) {
      arr[k] = aux[i];
      i++;
      k++;
    }

    while (j <= right) {
      arr[k] = aux[j];
      j++;
      k++;
    }
  }

  function mergeSortIterative(arr, order) {
    const n = arr.length;
    if (n <= 1) return arr;

    const aux = new Array(n);
    let currSize = 1;

    while (currSize < n) {
      let leftStart = 0;

      while (leftStart < n - 1) {
        const mid = Math.min(leftStart + currSize - 1, n - 1);
        const rightEnd = Math.min(leftStart + 2 * currSize - 1, n - 1);

        if (mid < rightEnd) {
          merge(arr, aux, leftStart, mid, rightEnd, order);
        }

        leftStart += 2 * currSize;
      }

      currSize *= 2;
    }

    return arr;
  }

  function mergeSortRecursive(arr, order) {
    const n = arr.length;
    if (n <= 1) return arr;

    const aux = new Array(n);

    function sortRange(left, right) {
      if (left >= right) return;
      const mid = left + Math.floor((right - left) / 2);
      sortRange(left, mid);
      sortRange(mid + 1, right);
      merge(arr, aux, left, mid, right, order);
    }

    sortRange(0, n - 1);
    return arr;
  }

  function isSortedCorrectly(arr, order) {
    for (let i = 1; i < arr.length; i++) {
      if (order === 'asc' && arr[i - 1].population > arr[i].population) {
        return false;
      }
      if (order === 'desc' && arr[i - 1].population < arr[i].population) {
        return false;
      }
    }
    return true;
  }

  function areOutputsIdentical(arrA, arrB) {
    if (arrA.length !== arrB.length) return false;
    for (let i = 0; i < arrA.length; i++) {
      if (arrA[i].id !== arrB[i].id || arrA[i].population !== arrB[i].population) {
        return false;
      }
    }
    return true;
  }

  /* ==========================================================================
     2. Interactive Step-by-Step Merge Sort Simulator (8 Sample Regions)
     ========================================================================== */

  function createSimSample() {
    return shuffle(pool).slice(0, 8).map((d) => ({ label: d.region, value: d.population }));
  }

  function cloneSimItems(items) {
    return items.map((item) => ({ label: item.label, value: item.value }));
  }

  function buildIterativeSteps(initial) {
    const arr = cloneSimItems(initial);
    const n = arr.length;
    const steps = [
      {
        items: cloneSimItems(arr),
        leftRange: null,
        rightRange: null,
        mergedRange: null,
        text: `Kondisi awal: ${n} sub-array berukuran 1 siap digabungkan secara berpasangan (Bottom-Up).`
      }
    ];

    let currSize = 1;
    while (currSize < n) {
      let leftStart = 0;
      while (leftStart < n - 1) {
        const mid = Math.min(leftStart + currSize - 1, n - 1);
        const rightEnd = Math.min(leftStart + 2 * currSize - 1, n - 1);

        if (mid < rightEnd) {
          steps.push({
            items: cloneSimItems(arr),
            leftRange: [leftStart, mid],
            rightRange: [mid + 1, rightEnd],
            mergedRange: null,
            text: `Iteratif (ukuran = ${currSize}): membandingkan sub-array [${leftStart}..${mid}] dan [${mid + 1}..${rightEnd}].`
          });

          const leftPart = arr.slice(leftStart, mid + 1);
          const rightPart = arr.slice(mid + 1, rightEnd + 1);
          let i = 0;
          let j = 0;
          let k = leftStart;
          while (i < leftPart.length && j < rightPart.length) {
            if (leftPart[i].value <= rightPart[j].value) {
              arr[k++] = leftPart[i++];
            } else {
              arr[k++] = rightPart[j++];
            }
          }
          while (i < leftPart.length) arr[k++] = leftPart[i++];
          while (j < rightPart.length) arr[k++] = rightPart[j++];

          steps.push({
            items: cloneSimItems(arr),
            leftRange: null,
            rightRange: null,
            mergedRange: [leftStart, rightEnd],
            text: `Hasil penggabungan terurut pada rentang [${leftStart}..${rightEnd}].`
          });
        }

        leftStart += 2 * currSize;
      }
      currSize *= 2;
    }

    steps.push({
      items: cloneSimItems(arr),
      leftRange: null,
      rightRange: null,
      mergedRange: [0, n - 1],
      text: `Selesai: Seluruh ${n} kota telah terurut sempurna dengan pendekatan Iteratif Bottom-Up.`
    });

    return steps;
  }

  function buildRecursiveSteps(initial) {
    const arr = cloneSimItems(initial);
    const n = arr.length;
    const steps = [
      {
        items: cloneSimItems(arr),
        leftRange: null,
        rightRange: null,
        mergedRange: null,
        text: 'Kondisi awal: Array akan dipecah secara rekursif menjadi dua bagian (Top-Down).'
      }
    ];

    function sortTrace(left, right) {
      if (left >= right) return;
      const mid = left + Math.floor((right - left) / 2);

      steps.push({
        items: cloneSimItems(arr),
        leftRange: [left, mid],
        rightRange: [mid + 1, right],
        mergedRange: null,
        text: `Rekursif: memecah rentang [${left}..${right}] menjadi [${left}..${mid}] dan [${mid + 1}..${right}].`
      });

      sortTrace(left, mid);
      sortTrace(mid + 1, right);

      steps.push({
        items: cloneSimItems(arr),
        leftRange: [left, mid],
        rightRange: [mid + 1, right],
        mergedRange: null,
        text: `Menggabungkan hasil rekursi [${left}..${mid}] dan [${mid + 1}..${right}].`
      });

      const leftPart = arr.slice(left, mid + 1);
      const rightPart = arr.slice(mid + 1, right + 1);
      let i = 0;
      let j = 0;
      let k = left;
      while (i < leftPart.length && j < rightPart.length) {
        if (leftPart[i].value <= rightPart[j].value) {
          arr[k++] = leftPart[i++];
        } else {
          arr[k++] = rightPart[j++];
        }
      }
      while (i < leftPart.length) arr[k++] = leftPart[i++];
      while (j < rightPart.length) arr[k++] = rightPart[j++];

      steps.push({
        items: cloneSimItems(arr),
        leftRange: null,
        rightRange: null,
        mergedRange: [left, right],
        text: `Sub-array [${left}..${right}] selesai digabung dan terurut.`
      });
    }

    sortTrace(0, n - 1);

    steps.push({
      items: cloneSimItems(arr),
      leftRange: null,
      rightRange: null,
      mergedRange: [0, n - 1],
      text: `Selesai: Seluruh ${n} kota telah terurut sempurna dengan pendekatan Rekursif Top-Down.`
    });

    return steps;
  }

  function inRange(idx, range) {
    return range !== null && idx >= range[0] && idx <= range[1];
  }

  function renderSimulationStep() {
    const step = state.sim.steps[state.sim.stepIndex];
    if (!step) return;

    simBarsEl.textContent = '';
    const maxVal = Math.max(...step.items.map((item) => item.value));

    step.items.forEach((item, idx) => {
      const col = document.createElement('div');
      col.className = 'sim-bar-col';

      if (inRange(idx, step.leftRange)) {
        col.classList.add('is-left');
      } else if (inRange(idx, step.rightRange)) {
        col.classList.add('is-right');
      } else if (inRange(idx, step.mergedRange)) {
        col.classList.add('is-merged');
      }

      const valLabel = document.createElement('span');
      valLabel.className = 'sim-bar-value';
      valLabel.textContent = item.value >= 1e6
        ? `${(item.value / 1e6).toFixed(2).replace('.', ',')} jt`
        : `${Math.round(item.value / 1000)} rb`;

      const barFill = document.createElement('div');
      barFill.className = 'sim-bar-fill';
      const heightPct = Math.max(16, Math.round((item.value / maxVal) * 100));
      barFill.style.height = `${heightPct}%`;

      const nameLabel = document.createElement('span');
      nameLabel.className = 'sim-bar-label';
      nameLabel.textContent = item.label;

      col.appendChild(valLabel);
      col.appendChild(barFill);
      col.appendChild(nameLabel);
      simBarsEl.appendChild(col);
    });

    const totalSteps = Math.max(0, state.sim.steps.length - 1);
    simStepCounterEl.textContent = `Langkah ${state.sim.stepIndex} / ${totalSteps}`;
    simNarrationEl.textContent = step.text;

    const atEnd = state.sim.stepIndex >= totalSteps;
    simStepBtn.disabled = atEnd;
  }

  function stopSimPlayback() {
    if (state.sim.timerId !== null) {
      clearInterval(state.sim.timerId);
      state.sim.timerId = null;
    }
    simPlayBtn.textContent = 'Putar Otomatis';
  }

  function rebuildSimSteps(keepIndexZero = true) {
    stopSimPlayback();
    state.sim.steps = state.sim.mode === 'iterative'
      ? buildIterativeSteps(state.sim.baseData)
      : buildRecursiveSteps(state.sim.baseData);

    if (keepIndexZero) {
      state.sim.stepIndex = 0;
    }
    renderSimulationStep();
  }

  function toggleSimPlayback() {
    if (state.sim.timerId !== null) {
      stopSimPlayback();
      return;
    }

    if (state.sim.stepIndex >= state.sim.steps.length - 1) {
      state.sim.stepIndex = 0;
      renderSimulationStep();
    }

    simPlayBtn.textContent = 'Jeda';
    const delay = Number(simSpeedEl.value) || 550;

    state.sim.timerId = setInterval(() => {
      if (state.sim.stepIndex < state.sim.steps.length - 1) {
        state.sim.stepIndex++;
        renderSimulationStep();
      } else {
        stopSimPlayback();
      }
    }, delay);
  }

  /* ==========================================================================
     3. Formatting & Empirical Benchmark
     ========================================================================== */

  function formatMs(ms) {
    if (ms === null || ms === undefined) return '—';
    return `${ms.toFixed(4)} ms`;
  }

  function formatNumber(num) {
    return new Intl.NumberFormat('id-ID').format(num);
  }

  function getScenarioLabel(scenario) {
    switch (scenario) {
      case 'best':
        return 'Best Case';
      case 'worst':
        return 'Worst Case';
      default:
        return 'Average Case';
    }
  }

  function getMethodLabel(method) {
    switch (method) {
      case 'iterative':
        return 'Iteratif';
      case 'recursive':
        return 'Rekursif';
      default:
        return 'Keduanya';
    }
  }

  function executeBenchmark(n, scenario, order, method) {
    const baseDataset = generatePopulationDataset(n, scenario, order);
    let iterativeTime = null;
    let recursiveTime = null;
    let iterativeResult = null;
    let recursiveResult = null;

    if (method === 'iterative' || method === 'both') {
      ({ result: iterativeResult, time: iterativeTime } = measure(mergeSortIterative, baseDataset, order));
    }

    if (method === 'recursive' || method === 'both') {
      ({ result: recursiveResult, time: recursiveTime } = measure(mergeSortRecursive, baseDataset, order));
    }

    let isValid = true;
    let validationText = 'Terurut Benar';

    if (method === 'both') {
      const iterOk = isSortedCorrectly(iterativeResult, order);
      const recOk = isSortedCorrectly(recursiveResult, order);
      const identical = areOutputsIdentical(iterativeResult, recursiveResult);
      isValid = iterOk && recOk && identical;
      validationText = isValid ? 'Valid & Identik' : 'Tidak Konsisten';
    } else if (method === 'iterative') {
      isValid = isSortedCorrectly(iterativeResult, order);
      validationText = isValid ? 'Valid (Terurut)' : 'Gagal Urut';
    } else {
      isValid = isSortedCorrectly(recursiveResult, order);
      validationText = isValid ? 'Valid (Terurut)' : 'Gagal Urut';
    }

    const sortedPreview = iterativeResult || recursiveResult;

    const record = {
      index: state.history.length + 1,
      n,
      scenario,
      order,
      method,
      iterativeTime,
      recursiveTime,
      isValid,
      validationText,
      beforeSample: baseDataset.slice(0, 20),
      afterSample: sortedPreview.slice(0, 20)
    };

    state.history.push(record);
    renderLatestSummary(record);
    renderTable();
    renderChart();

    return record;
  }

  function renderLatestSummary(record) {
    metricIterativeEl.textContent = formatMs(record.iterativeTime);
    metricRecursiveEl.textContent = formatMs(record.recursiveTime);

    if (record.iterativeTime !== null && record.recursiveTime !== null) {
      if (Math.abs(record.iterativeTime - record.recursiveTime) < 0.0001) {
        metricWinnerEl.textContent = 'Seimbang';
      } else if (record.iterativeTime < record.recursiveTime) {
        const diff = record.recursiveTime - record.iterativeTime;
        metricWinnerEl.textContent = `Iteratif (-${diff.toFixed(4)} ms)`;
      } else {
        const diff = record.iterativeTime - record.recursiveTime;
        metricWinnerEl.textContent = `Rekursif (-${diff.toFixed(4)} ms)`;
      }
    } else if (record.iterativeTime !== null) {
      metricWinnerEl.textContent = 'Iteratif (Tunggal)';
    } else {
      metricWinnerEl.textContent = 'Rekursif (Tunggal)';
    }

    metricValidationEl.textContent = record.validationText;
    validationBadgeEl.textContent = record.validationText;
    validationBadgeEl.className = `badge ${record.isValid ? 'badge-valid' : 'badge-invalid'}`;

    renderSamplePreview(record);
    if (!state.isRunning) animateResult(record);
  }

  // Animasi hanya dijalankan setelah pengukuran selesai, agar tidak memengaruhi waktu
  function animateResult(record) {
    document.getElementById('race')?.remove();
    const race = document.createElement('div');
    race.id = 'race';
    const times = [['Iteratif', record.iterativeTime], ['Rekursif', record.recursiveTime]]
      .filter(([, t]) => t !== null);
    const max = Math.max(...times.map(([, t]) => t)) || 1;
    times.forEach(([name, t]) => {
      const row = document.createElement('div');
      row.className = 'race-row';
      const label = document.createElement('span');
      label.textContent = name;
      const track = document.createElement('div');
      const bar = document.createElement('i');
      bar.style.width = `${(t / max) * 100}%`;
      bar.style.animationDuration = `${0.4 + (t / max) * 0.8}s`;
      track.appendChild(bar);
      const value = document.createElement('span');
      value.textContent = formatMs(t);
      row.append(label, track, value);
      race.appendChild(row);
    });
    document.getElementById('summary-metrics').after(race);
    samplePreviewEl.querySelectorAll('.preview-item').forEach((li, i) => {
      li.classList.add('pop-in');
      li.style.animationDelay = `${(i % 20) * 40}ms`;
    });
  }

  function createPreviewList(title, items) {
    const col = document.createElement('div');
    col.className = 'preview-col';

    const heading = document.createElement('h3');
    heading.textContent = title;
    col.appendChild(heading);

    const list = document.createElement('ul');
    list.className = 'preview-list';

    items.forEach((item) => {
      const li = document.createElement('li');
      li.className = 'preview-item';

      const nameSpan = document.createElement('span');
      nameSpan.textContent = item.region;

      const popSpan = document.createElement('span');
      popSpan.className = 'pop-count';
      popSpan.textContent = `${formatNumber(item.population)} jiwa`;

      li.appendChild(nameSpan);
      li.appendChild(popSpan);
      list.appendChild(li);
    });

    col.appendChild(list);
    return col;
  }

  function renderSamplePreview(record) {
    samplePreviewEl.textContent = '';

    const columns = document.createElement('div');
    columns.className = 'preview-columns';

    const limitNote = record.n > 20 ? ` (20 dari ${formatNumber(record.n)} kota)` : '';
    columns.appendChild(createPreviewList(`Sebelum Diurutkan${limitNote}`, record.beforeSample));
    columns.appendChild(createPreviewList(`Sesudah Diurutkan${limitNote}`, record.afterSample));

    samplePreviewEl.appendChild(columns);
  }

  function renderTable() {
    resultsTbodyEl.textContent = '';
    historyCountEl.textContent = `${state.history.length} Pengujian`;
    exportCsvBtn.disabled = state.history.length === 0;

    if (state.history.length === 0) {
      const emptyRow = document.createElement('tr');
      emptyRow.className = 'empty-row';
      const td = document.createElement('td');
      td.colSpan = 8;
      td.textContent = 'Belum ada riwayat pengujian. Silakan jalankan pengujian terlebih dahulu.';
      emptyRow.appendChild(td);
      resultsTbodyEl.appendChild(emptyRow);
      return;
    }

    const rows = state.history.slice().reverse();
    rows.forEach((rec) => {
      const tr = document.createElement('tr');

      const cells = [
        { text: String(rec.index), cls: 'num-cell' },
        { text: formatNumber(rec.n), cls: 'num-cell' },
        { text: getScenarioLabel(rec.scenario) },
        { text: rec.order === 'asc' ? 'Ascending' : 'Descending' },
        { text: getMethodLabel(rec.method) },
        { text: formatMs(rec.iterativeTime), cls: 'num-cell' },
        { text: formatMs(rec.recursiveTime), cls: 'num-cell' }
      ];

      cells.forEach((cell) => {
        const td = document.createElement('td');
        if (cell.cls) td.className = cell.cls;
        td.textContent = cell.text;
        tr.appendChild(td);
      });

      const validTd = document.createElement('td');
      const badge = document.createElement('span');
      badge.className = `badge ${rec.isValid ? 'badge-valid' : 'badge-invalid'}`;
      badge.textContent = rec.validationText;
      validTd.appendChild(badge);
      tr.appendChild(validTd);

      resultsTbodyEl.appendChild(tr);
    });
  }

  function renderChart() {
    if (typeof Chart === 'undefined') return;

    const filtered = state.chartFilter === 'all'
      ? state.history
      : state.history.filter((r) => r.scenario === state.chartFilter);

    const iterPoints = filtered
      .filter((r) => r.iterativeTime !== null)
      .map((r) => ({ x: r.n, y: Number(r.iterativeTime.toFixed(4)) }))
      .sort((a, b) => a.x - b.x);

    const recPoints = filtered
      .filter((r) => r.recursiveTime !== null)
      .map((r) => ({ x: r.n, y: Number(r.recursiveTime.toFixed(4)) }))
      .sort((a, b) => a.x - b.x);

    if (!state.chart) {
      const ctx = chartCanvas.getContext('2d');
      state.chart = new Chart(ctx, {
        type: 'line',
        data: {
          datasets: [
            {
              label: 'Iteratif (Bottom-Up)',
              data: iterPoints,
              borderColor: '#3E8E7E',
              backgroundColor: 'rgba(62, 142, 126, 0.16)',
              borderWidth: 2.5,
              pointRadius: 4,
              pointHoverRadius: 6,
              pointBackgroundColor: '#3E8E7E',
              tension: 0.2,
              fill: false
            },
            {
              label: 'Rekursif (Top-Down)',
              data: recPoints,
              borderColor: '#123B36',
              backgroundColor: 'rgba(18, 59, 54, 0.12)',
              borderWidth: 2.5,
              borderDash: [6, 4],
              pointRadius: 4,
              pointHoverRadius: 6,
              pointBackgroundColor: '#123B36',
              tension: 0.2,
              fill: false
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: {
            mode: 'nearest',
            intersect: false
          },
          plugins: {
            legend: {
              display: true,
              position: 'top',
              labels: {
                color: '#123B36',
                font: {
                  family: 'Plus Jakarta Sans, sans-serif',
                  weight: '600'
                }
              }
            },
            tooltip: {
              backgroundColor: '#123B36',
              titleColor: '#E4EEEA',
              bodyColor: '#FFFFFF',
              callbacks: {
                title(items) {
                  if (!items.length) return '';
                  return `Ukuran Input N = ${formatNumber(items[0].parsed.x)}`;
                },
                label(ctx) {
                  return `${ctx.dataset.label}: ${ctx.parsed.y.toFixed(4)} ms`;
                }
              }
            }
          },
          scales: {
            x: {
              type: state.chartScale,
              title: {
                display: true,
                text: 'Ukuran Input (N)',
                color: '#123B36',
                font: { weight: '600' }
              },
              ticks: {
                color: '#123B36',
                callback(val) {
                  return formatNumber(val);
                }
              },
              grid: {
                color: 'rgba(169, 205, 184, 0.35)'
              }
            },
            y: {
              beginAtZero: true,
              title: {
                display: true,
                text: 'Waktu Eksekusi (ms)',
                color: '#123B36',
                font: { weight: '600' }
              },
              ticks: {
                color: '#123B36'
              },
              grid: {
                color: 'rgba(169, 205, 184, 0.35)'
              }
            }
          }
        }
      });
    } else {
      state.chart.options.scales.x.type = state.chartScale;
      state.chart.data.datasets[0].data = iterPoints;
      state.chart.data.datasets[1].data = recPoints;
      state.chart.update();
    }
  }

  function exportHistoryCsv() {
    if (state.history.length === 0) return;
    const headers = [
      'No',
      'Ukuran_N',
      'Skenario',
      'Arah',
      'Metode',
      'Iteratif_ms',
      'Rekursif_ms',
      'Validasi'
    ];
    const lines = [headers.join(',')];

    state.history.forEach((rec) => {
      const row = [
        rec.index,
        rec.n,
        getScenarioLabel(rec.scenario),
        rec.order === 'asc' ? 'Ascending' : 'Descending',
        getMethodLabel(rec.method),
        rec.iterativeTime !== null ? rec.iterativeTime.toFixed(4) : '',
        rec.recursiveTime !== null ? rec.recursiveTime.toFixed(4) : '',
        `"${rec.validationText}"`
      ];
      lines.push(row.join(','));
    });

    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'hasil-benchmark-merge-sort.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  function showError(message) {
    formErrorEl.textContent = message;
    formErrorEl.hidden = false;
  }

  function clearError() {
    formErrorEl.textContent = '';
    formErrorEl.hidden = true;
  }

  function getSelectedMethod() {
    const checked = form.querySelector('input[name="method"]:checked');
    return checked ? checked.value : 'both';
  }

  function setControlsDisabled(disabled) {
    state.isRunning = disabled;
    pickerEl.disabled = disabled;
    runBtn.disabled = disabled;
    batchBtn.disabled = disabled;
    resetBtn.disabled = disabled;
  }

  function syncPresetChips(currentN) {
    presetButtons.forEach((btn) => {
      const btnN = Number(btn.dataset.n);
      btn.classList.toggle('is-active', btnN === currentN);
    });
  }

  function syncInputSize(val) {
    inputSizeEl.value = String(val);
    if (val >= 1 && val <= MAX_UJI) {
      inputSizeSliderEl.value = String(val);
    }
    syncPresetChips(val);
    clearError();
  }

  /* ==========================================================================
     4. Event Listeners
     ========================================================================== */

  // Pemilihan kota: daftar hanya menampilkan yang dicentang + maksimal 100 hasil pencarian
  const pickerEl = document.getElementById('region-picker');
  const searchEl = document.getElementById('region-search');
  const provEl = document.getElementById('region-prov');
  const listEl = document.getElementById('region-list');
  const countEl = document.getElementById('region-count');
  const noticeEl = document.getElementById('region-notice');
  const selected = new Set(pool);

  const namaNegara = new Intl.DisplayNames(['id'], { type: 'region' });
  [...new Set(ALL.map((d) => d.negara))]
    .map((kode) => [/^[A-Z]{2}$/.test(kode) ? namaNegara.of(kode) : kode, kode])
    .sort((a, b) => a[0].localeCompare(b[0]))
    .forEach(([nama, kode]) => provEl.add(new Option(nama, kode)));
  provEl.value = 'ID';

  function renderList() {
    const q = searchEl.value.trim().toLowerCase();
    const hasil = [];
    for (const d of ALL) {
      if (hasil.length === 100) break;
      if (!selected.has(d) && (provEl.value === '' || d.negara === provEl.value)
        && d.region.toLowerCase().includes(q)) hasil.push(d);
    }
    listEl.textContent = '';
    [...selected, ...hasil].forEach((d) => {
      const label = document.createElement('label');
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.checked = selected.has(d);
      box.value = d.id;
      label.append(box, ` ${d.region} (${formatNumber(d.population)})`);
      listEl.appendChild(label);
    });
  }

  function applySelection() {
    pool = [...selected];
    countEl.textContent = `${pool.length} dari maksimal ${MAX_PILIH} kota dipilih${pool.length < 2 ? ' (pilih minimal 2)' : ''}`;
    renderList();
    state.sim.baseData = createSimSample();
    if (pool.length >= 2) rebuildSimSteps(true);
  }

  let jedaCari;
  searchEl.addEventListener('input', () => {
    clearTimeout(jedaCari);
    jedaCari = setTimeout(renderList, 200); // tunggu selesai mengetik
  });
  searchEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') e.preventDefault(); });
  provEl.addEventListener('change', renderList);
  listEl.addEventListener('change', (e) => {
    const d = ALL[Number(e.target.value) - 1];
    const penuh = e.target.checked && selected.size >= MAX_PILIH;
    noticeEl.hidden = !penuh;
    if (penuh) {
      e.target.checked = false;
      noticeEl.textContent = `Batas maksimum ${MAX_PILIH} kota sudah tercapai. Kurangi dulu centang yang ada sebelum memilih kota lain.`;
      return;
    }
    if (e.target.checked) selected.add(d); else selected.delete(d);
    applySelection();
  });
  document.getElementById('region-none').addEventListener('click', () => {
    selected.clear();
    noticeEl.hidden = true;
    applySelection();
  });

  // Simulation events
  simModeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.simMode;
      if (mode === state.sim.mode) return;
      state.sim.mode = mode;

      simModeBtns.forEach((b) => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-selected', String(active));
      });

      rebuildSimSteps(true);
    });
  });

  simPlayBtn.addEventListener('click', toggleSimPlayback);

  simStepBtn.addEventListener('click', () => {
    stopSimPlayback();
    if (state.sim.stepIndex < state.sim.steps.length - 1) {
      state.sim.stepIndex++;
      renderSimulationStep();
    }
  });

  simShuffleBtn.addEventListener('click', () => {
    state.sim.baseData = createSimSample();
    rebuildSimSteps(true);
  });

  simResetBtn.addEventListener('click', () => {
    stopSimPlayback();
    state.sim.stepIndex = 0;
    renderSimulationStep();
  });

  simSpeedEl.addEventListener('input', () => {
    if (state.sim.timerId !== null) {
      stopSimPlayback();
      toggleSimPlayback();
    }
  });

  // Benchmark control events
  presetButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      syncInputSize(Number(btn.dataset.n));
    });
  });

  inputSizeSliderEl.addEventListener('input', () => {
    syncInputSize(Number(inputSizeSliderEl.value));
  });

  inputSizeEl.addEventListener('input', () => {
    const val = Number(inputSizeEl.value);
    if (val >= 1 && val <= MAX_UJI) {
      inputSizeSliderEl.value = String(val);
    }
    syncPresetChips(val);
    clearError();
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (state.isRunning) return;

    const n = Number(inputSizeEl.value);
    if (!Number.isInteger(n) || n < 1 || n > MAX_UJI) {
      showError(`Ukuran input (N) harus berupa bilangan bulat antara 1 hingga ${formatNumber(MAX_UJI)}.`);
      inputSizeEl.focus();
      return;
    }

    clearError();
    const scenario = scenarioSelectEl.value;
    const order = orderSelectEl.value;
    const method = getSelectedMethod();

    const record = executeBenchmark(n, scenario, order, method);
    document.getElementById('summary-metrics').scrollIntoView({
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      block: 'center'
    });
    statusBannerEl.textContent = `Pengujian #${record.index} selesai: N = ${formatNumber(n)} (${getScenarioLabel(scenario)}, ${getMethodLabel(method)}) — ${record.validationText}.`;
  });

  batchBtn.addEventListener('click', async () => {
    if (state.isRunning) return;
    clearError();
    setControlsDisabled(true);

    const scenario = scenarioSelectEl.value;
    const order = orderSelectEl.value;
    const method = getSelectedMethod();

    statusBannerEl.textContent = `Menjalankan uji otomatis (${BATCH_SIZES.map(formatNumber).join(', ')})...`;

    for (const n of BATCH_SIZES) {
      syncInputSize(n);
      executeBenchmark(n, scenario, order, method);
      await new Promise((resolve) => setTimeout(resolve, 60));
    }

    statusBannerEl.textContent = `Uji otomatis selesai untuk ${BATCH_SIZES.length} ukuran input (${getScenarioLabel(scenario)}).`;
    setControlsDisabled(false);
    animateResult(state.history[state.history.length - 1]);
  });

  resetBtn.addEventListener('click', () => {
    if (state.isRunning) return;
    clearError();
    state.history = [];
    document.getElementById('race')?.remove();

    metricIterativeEl.textContent = '—';
    metricRecursiveEl.textContent = '—';
    metricWinnerEl.textContent = '—';
    metricValidationEl.textContent = '—';
    validationBadgeEl.textContent = 'Belum ada data';
    validationBadgeEl.className = 'badge badge-neutral';

    samplePreviewEl.textContent = '';
    const emptyP = document.createElement('p');
    emptyP.className = 'empty-state';
    emptyP.textContent = 'Jalankan pengujian untuk melihat cuplikan data kota sebelum dan sesudah pengurutan.';
    samplePreviewEl.appendChild(emptyP);

    renderTable();
    renderChart();

    statusBannerEl.textContent = 'Riwayat pengujian telah dibersihkan. Siap untuk skenario baru.';
  });

  chartScenarioFilterEl.addEventListener('change', () => {
    state.chartFilter = chartScenarioFilterEl.value;
    renderChart();
  });

  chartScaleBtn.addEventListener('click', () => {
    const isLog = state.chartScale === 'logarithmic';
    state.chartScale = isLog ? 'linear' : 'logarithmic';
    chartScaleBtn.textContent = isLog ? 'Sumbu X: Linear' : 'Sumbu X: Logaritmik';
    chartScaleBtn.setAttribute('aria-pressed', String(!isLog));
    renderChart();
  });

  exportCsvBtn.addEventListener('click', exportHistoryCsv);

  // Initialize simulator, scroll effects, and empty chart on DOM ready
  function initScrollInteractions() {
    const revealEls = Array.from(document.querySelectorAll('.reveal-section'));
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced || !('IntersectionObserver' in window)) {
      revealEls.forEach((el) => el.classList.add('is-visible'));
    } else {
      const observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            entry.target.classList.toggle('is-visible', entry.isIntersecting);
          });
        },
        { threshold: 0.12, rootMargin: '-48px 0px -48px 0px' }
      );

      revealEls.forEach((el) => observer.observe(el));
    }

    let ticking = false;
    function updateScrollProgress() {
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      const pct = docHeight > 0 ? Math.min(1, Math.max(0, window.scrollY / docHeight)) : 0;
      const bar = document.querySelector('.scroll-progress');
      if (bar) bar.style.setProperty('--scroll-pct', pct.toFixed(4));
      ticking = false;
    }

    window.addEventListener(
      'scroll',
      () => {
        if (!ticking) {
          window.requestAnimationFrame(updateScrollProgress);
          ticking = true;
        }
      },
      { passive: true }
    );

    updateScrollProgress();
  }

  window.addEventListener('DOMContentLoaded', () => {
    applySelection();
    renderChart();
    initScrollInteractions();
  });
})();