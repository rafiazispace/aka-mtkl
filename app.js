(function () {
  'use strict';

  const REGION_PREFIXES = [
    'Kab. Sukamaju',
    'Kota Harapan',
    'Kab. Lembah Hijau',
    'Kota Pesisir',
    'Kab. Bukit Asri',
    'Kota Nusantara',
    'Kab. Tanjung Baru',
    'Kota Sentosa',
    'Kab. Karang Indah',
    'Kota Mandiri'
  ];

  const MAX_N = 200000;
  const BATCH_SIZES = [10, 100, 500, 1000, 5000, 10000];

  const state = {
    history: [],
    chart: null,
    isRunning: false
  };

  // DOM Elements
  const form = document.getElementById('benchmark-form');
  const inputSizeEl = document.getElementById('input-size');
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
  const chartCanvas = document.getElementById('runtime-chart');

  /**
   * Generates a dataset of regional population records.
   * @param {number} n
   * @param {'best'|'average'|'worst'} scenario
   * @param {'asc'|'desc'} order
   * @returns {Array<{id: number, region: string, population: number}>}
   */
  function generatePopulationDataset(n, scenario, order) {
    const dataset = new Array(n);
    const minPop = 12500;
    const step = Math.max(1, Math.floor(4500000 / Math.max(n, 1)));

    for (let i = 0; i < n; i++) {
      const prefix = REGION_PREFIXES[i % REGION_PREFIXES.length];
      const regionName = `${prefix} ${String(i + 1).padStart(2, '0')}`;
      let population;

      if (scenario === 'best') {
        population = order === 'asc'
          ? minPop + i * step
          : minPop + (n - 1 - i) * step;
      } else if (scenario === 'worst') {
        population = order === 'asc'
          ? minPop + (n - 1 - i) * step
          : minPop + i * step;
      } else {
        // Average case: pseudo-random population between 12,500 and 5,000,000
        population = minPop + Math.floor(Math.random() * 4987500);
      }

      dataset[i] = {
        id: i + 1,
        region: regionName,
        population
      };
    }

    return dataset;
  }

  /**
   * Compares two population values based on sort direction.
   * Preserves stability (<= 0 keeps left element first).
   */
  function shouldTakeLeft(leftItem, rightItem, order) {
    if (order === 'asc') {
      return leftItem.population <= rightItem.population;
    }
    return leftItem.population >= rightItem.population;
  }

  /**
   * Merges two sorted subarrays arr[left..mid] and arr[mid+1..right] using aux buffer.
   */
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

  /**
   * Iterative Bottom-Up Merge Sort using while loops.
   * @param {Array} arr
   * @param {'asc'|'desc'} order
   * @returns {Array}
   */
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

  /**
   * Recursive Top-Down Merge Sort.
   * @param {Array} arr
   * @param {'asc'|'desc'} order
   * @returns {Array}
   */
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

  /**
   * Verifies that array is sorted in the requested direction.
   */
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

  /**
   * Verifies that two sorted arrays have identical elements in identical order.
   */
  function areOutputsIdentical(arrA, arrB) {
    if (arrA.length !== arrB.length) return false;
    for (let i = 0; i < arrA.length; i++) {
      if (arrA[i].id !== arrB[i].id || arrA[i].population !== arrB[i].population) {
        return false;
      }
    }
    return true;
  }

  function formatMs(ms) {
    if (ms === null || ms === undefined) return '—';
    return `${ms.toFixed(3)} ms`;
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

  /**
   * Runs a single benchmark for given parameters and updates UI.
   */
  function executeBenchmark(n, scenario, order, method) {
    const baseDataset = generatePopulationDataset(n, scenario, order);
    let iterativeTime = null;
    let recursiveTime = null;
    let iterativeResult = null;
    let recursiveResult = null;

    if (method === 'iterative' || method === 'both') {
      const iterInput = baseDataset.slice();
      const t0 = performance.now();
      iterativeResult = mergeSortIterative(iterInput, order);
      const t1 = performance.now();
      iterativeTime = t1 - t0;
    }

    if (method === 'recursive' || method === 'both') {
      const recInput = baseDataset.slice();
      const t0 = performance.now();
      recursiveResult = mergeSortRecursive(recInput, order);
      const t1 = performance.now();
      recursiveTime = t1 - t0;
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
      beforeSample: baseDataset.slice(0, 5),
      afterSample: sortedPreview.slice(0, 5)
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
      if (Math.abs(record.iterativeTime - record.recursiveTime) < 0.001) {
        metricWinnerEl.textContent = 'Seimbang';
      } else if (record.iterativeTime < record.recursiveTime) {
        const diff = record.recursiveTime - record.iterativeTime;
        metricWinnerEl.textContent = `Iteratif (-${diff.toFixed(3)} ms)`;
      } else {
        const diff = record.iterativeTime - record.recursiveTime;
        metricWinnerEl.textContent = `Rekursif (-${diff.toFixed(3)} ms)`;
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

    const limitNote = record.n > 5 ? ` (5 dari ${formatNumber(record.n)} wilayah)` : '';
    columns.appendChild(createPreviewList(`Sebelum Diurutkan${limitNote}`, record.beforeSample));
    columns.appendChild(createPreviewList(`Sesudah Diurutkan${limitNote}`, record.afterSample));

    samplePreviewEl.appendChild(columns);
  }

  function renderTable() {
    resultsTbodyEl.textContent = '';
    historyCountEl.textContent = `${state.history.length} Pengujian`;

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

    // Show newest test at the top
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

    const iterPoints = state.history
      .filter((r) => r.iterativeTime !== null)
      .map((r) => ({ x: r.n, y: Number(r.iterativeTime.toFixed(4)) }))
      .sort((a, b) => a.x - b.x);

    const recPoints = state.history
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
                  family: 'Inter, sans-serif',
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
                  return `${ctx.dataset.label}: ${ctx.parsed.y.toFixed(3)} ms`;
                }
              }
            }
          },
          scales: {
            x: {
              type: 'linear',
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
      state.chart.data.datasets[0].data = iterPoints;
      state.chart.data.datasets[1].data = recPoints;
      state.chart.update();
    }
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

  // Event Listeners
  presetButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const val = Number(btn.dataset.n);
      inputSizeEl.value = String(val);
      syncPresetChips(val);
      clearError();
    });
  });

  inputSizeEl.addEventListener('input', () => {
    syncPresetChips(Number(inputSizeEl.value));
    clearError();
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (state.isRunning) return;

    const n = Number(inputSizeEl.value);
    if (!Number.isInteger(n) || n < 1 || n > MAX_N) {
      showError(`Ukuran input (N) harus berupa bilangan bulat antara 1 hingga ${formatNumber(MAX_N)}.`);
      inputSizeEl.focus();
      return;
    }

    clearError();
    const scenario = scenarioSelectEl.value;
    const order = orderSelectEl.value;
    const method = getSelectedMethod();

    const record = executeBenchmark(n, scenario, order, method);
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
      inputSizeEl.value = String(n);
      syncPresetChips(n);
      executeBenchmark(n, scenario, order, method);
      // Yield to browser so chart & table paint progressively
      await new Promise((resolve) => setTimeout(resolve, 60));
    }

    statusBannerEl.textContent = `Uji otomatis selesai untuk ${BATCH_SIZES.length} ukuran input (${getScenarioLabel(scenario)}).`;
    setControlsDisabled(false);
  });

  resetBtn.addEventListener('click', () => {
    if (state.isRunning) return;
    clearError();
    state.history = [];

    metricIterativeEl.textContent = '—';
    metricRecursiveEl.textContent = '—';
    metricWinnerEl.textContent = '—';
    metricValidationEl.textContent = '—';
    validationBadgeEl.textContent = 'Belum ada data';
    validationBadgeEl.className = 'badge badge-neutral';

    samplePreviewEl.textContent = '';
    const emptyP = document.createElement('p');
    emptyP.className = 'empty-state';
    emptyP.textContent = 'Jalankan pengujian untuk melihat cuplikan data wilayah sebelum dan sesudah pengurutan.';
    samplePreviewEl.appendChild(emptyP);

    renderTable();
    if (state.chart) {
      state.chart.data.datasets[0].data = [];
      state.chart.data.datasets[1].data = [];
      state.chart.update();
    }

    statusBannerEl.textContent = 'Riwayat pengujian telah dibersihkan. Siap untuk skenario baru.';
  });

  // Initialize empty chart on DOM ready
  window.addEventListener('DOMContentLoaded', () => {
    renderChart();
  });
})();
