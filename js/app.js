/* ============================================================
   app.js — UI state & wiring for the Data Pipelining Model
   Analysis dashboard.
   ============================================================ */

const state = {
  activeModelId: 'stream',
  compareIds: new Set(['batch', 'stream', 'microbatch']),
  dataset: SAMPLE_DATASETS[0],
  hybrid: null,          // built hybrid model object (or null)
  includeHybrid: false
};

const $ = sel => document.querySelector(sel);
const $$ = sel => Array.from(document.querySelectorAll(sel));

function getModel(id) {
  if (state.hybrid && state.hybrid.id === id) return state.hybrid;
  return MODELS[id];
}

function comparedModels() {
  const list = [...state.compareIds].map(id => MODELS[id]);
  if (state.includeHybrid && state.hybrid) list.push(state.hybrid);
  return list;
}

/* ---------------- Model cards ---------------- */

function renderModelCards() {
  const wrap = $('#modelCards');
  const all = [...MODEL_IDS.map(id => MODELS[id])];
  if (state.hybrid) all.push(state.hybrid);

  wrap.innerHTML = all.map(m => `
    <div class="model-card ${state.activeModelId === m.id ? 'active' : ''}" data-id="${m.id}" style="--mc:${m.color}">
      <div class="model-card-head">
        <span class="model-chip" style="background:${m.color}1a;color:${m.color}">${m.short}</span>
        <label class="compare-toggle" title="Include in comparison">
          <input type="checkbox" data-compare="${m.id}"
            ${m.isHybrid ? (state.includeHybrid ? 'checked' : '') : (state.compareIds.has(m.id) ? 'checked' : '')}>
          <span>Compare</span>
        </label>
      </div>
      <h3>${m.name}</h3>
      <p class="model-tagline">${m.tagline}</p>
      <p class="model-tech">${m.tech}</p>
    </div>`).join('');

  $$('#modelCards .model-card').forEach(card => {
    card.addEventListener('click', e => {
      if (e.target.closest('.compare-toggle')) return;
      setActiveModel(card.dataset.id);
    });
  });
  $$('#modelCards [data-compare]').forEach(cb => {
    cb.addEventListener('change', () => {
      const id = cb.dataset.compare;
      if (state.hybrid && id === state.hybrid.id) {
        state.includeHybrid = cb.checked;
      } else if (cb.checked) {
        state.compareIds.add(id);
      } else if (state.compareIds.size > 1 || state.includeHybrid) {
        state.compareIds.delete(id);
      } else {
        cb.checked = true; // keep at least one model in the comparison
        return;
      }
      runAnalysis();
    });
  });
}

function setActiveModel(id) {
  state.activeModelId = id;
  const m = getModel(id);
  renderModelCards();
  Visualizer.setModel(m);
  renderModelDetail(m);
  renderStageLegend(m);
  updateKpis();
}

function renderModelDetail(m) {
  $('#modelDetail').innerHTML = `
    <div class="detail-title" style="color:${m.color}">${m.name}</div>
    <p>${m.description}</p>
    <div class="detail-cols">
      <div><h4>Strengths</h4><ul>${m.strengths.map(s => `<li>${s}</li>`).join('')}</ul></div>
      <div><h4>Weaknesses</h4><ul>${m.weaknesses.map(s => `<li>${s}</li>`).join('')}</ul></div>
    </div>`;
}

function renderStageLegend(m) {
  $('#stageLegend').innerHTML =
    `<div class="legend-item"><span class="legend-node site-node">Sites A–C</span><span>Where raw data is produced (branches, sensors, apps).</span></div>` +
    m.stages.map(s =>
      `<div class="legend-item"><span class="legend-node" style="color:${m.color};border-color:${m.color}55">${s.label}</span><span>${s.role}</span></div>`
    ).join('') +
    `<div class="legend-item"><span class="legend-node hub-node">Main Hub</span><span>Central server/warehouse where processed data is stored & served.</span></div>`;
}

/* ---------------- Datasets ---------------- */

function renderDatasetCards() {
  const wrap = $('#datasetCards');
  wrap.innerHTML = SAMPLE_DATASETS.map(d => `
    <div class="ds-card ${state.dataset.id === d.id ? 'active' : ''}" data-id="${d.id}">
      <span class="ds-icon">${d.icon}</span>
      <div>
        <div class="ds-name">${d.name}</div>
        <div class="ds-meta">${d.categoryLabel} · ${(d.records / 1000).toFixed(0)}k records · ${d.sizeMB} MB</div>
      </div>
    </div>`).join('');
  $$('#datasetCards .ds-card').forEach(c =>
    c.addEventListener('click', () => setDataset(SAMPLE_DATASETS.find(d => d.id === c.dataset.id))));
}

function setDataset(d) {
  state.dataset = d;
  $('#velocitySlider').value = Math.min(5000, d.velocity);
  renderDatasetCards();
  renderDatasetInfo();
  runAnalysis();
}

function renderDatasetInfo() {
  const d = state.dataset;
  $('#datasetInfo').innerHTML = `
    <div class="ds-info-head">
      <span class="ds-icon">${d.icon}</span>
      <div>
        <div class="ds-name">${d.name}</div>
        <div class="ds-meta">${d.description}</div>
      </div>
    </div>
    <div class="ds-stats">
      <div><span>${d.records.toLocaleString()}</span><label>Records</label></div>
      <div><span>${d.sizeMB} MB</span><label>Size</label></div>
      <div><span>${d.fields}</span><label>Fields</label></div>
      <div><span>${d.categoryLabel}</span><label>Category</label></div>
    </div>
    <pre class="ds-preview">${d.preview.map(l => l.replace(/</g, '&lt;')).join('\n')}</pre>`;
  $('#velocityValue').textContent = d.velocity.toLocaleString() + ' rec/s';
}

function setupUpload() {
  const drop = $('#dropzone');
  const input = $('#fileInput');
  drop.addEventListener('click', () => input.click());
  drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('drag'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('drag'));
  drop.addEventListener('drop', e => {
    e.preventDefault();
    drop.classList.remove('drag');
    if (e.dataTransfer.files.length) handleFile(e.dataTransfer.files[0]);
  });
  input.addEventListener('change', () => { if (input.files.length) handleFile(input.files[0]); });

  function handleFile(file) {
    if (file.size > 50 * 1024 * 1024) {
      alert('Please keep uploads under 50 MB — the profiler runs fully in your browser.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const ds = profileUploadedFile(file, String(reader.result).slice(0, 5 * 1024 * 1024));
      // real size, but records profiled from (possibly truncated) text
      setDataset(ds);
      switchTab('upload-done');
    };
    reader.readAsText(file.slice(0, 5 * 1024 * 1024));
    // keep true size for simulation
    Object.defineProperty(file, '_true', { value: true });
  }
}

function switchTab(which) {
  const isSamples = which === 'samples';
  $('#tabSamples').classList.toggle('active', isSamples);
  $('#tabUpload').classList.toggle('active', !isSamples);
  $('#datasetCards').style.display = isSamples ? '' : 'none';
  $('#uploadPane').style.display = isSamples ? 'none' : '';
}

/* ---------------- Hybrid integration ---------------- */

function setupHybrid() {
  const selA = $('#hybridA'), selB = $('#hybridB');
  const opts = MODEL_IDS.map(id => `<option value="${id}">${MODELS[id].name}</option>`).join('');
  selA.innerHTML = opts;
  selB.innerHTML = opts;
  selA.value = 'batch';
  selB.value = 'stream';

  $('#btnIntegrate').addEventListener('click', () => {
    if (selA.value === selB.value) {
      $('#hybridMsg').textContent = 'Pick two different models to integrate.';
      return;
    }
    state.hybrid = buildHybrid(selA.value, selB.value);
    state.includeHybrid = true;
    $('#hybridMsg').textContent = `Created "${state.hybrid.name}" — added to the comparison and model list.`;
    renderModelCards();
    setActiveModel(state.hybrid.id);
    runAnalysis();
  });

  $('#btnClearHybrid').addEventListener('click', () => {
    if (state.activeModelId === state.hybrid?.id) setActiveModel('stream');
    state.hybrid = null;
    state.includeHybrid = false;
    $('#hybridMsg').textContent = '';
    renderModelCards();
    runAnalysis();
  });
}

/* ---------------- Analysis ---------------- */

function runAnalysis() {
  const ds = state.dataset;
  const models = comparedModels();
  const results = models.map(m => simulate(m, ds));

  Charts.buildRadar($('#radarChart'), models, ds);
  Charts.buildBars($('#barChart'), results);
  Charts.buildTimeline($('#timelineChart'), models);
  Charts.buildTable($('#comparisonBody'), results);

  // Recommendation
  const best = results.slice().sort((a, b) => b.efficiency - a.efficiency)[0];
  const bestModel = models.find(m => m.id === best.modelId);
  $('#recommendation').innerHTML = `
    <span class="rec-chip" style="background:${best.color}1f;color:${best.color};border-color:${best.color}55">
      Recommended: ${best.modelName}
    </span>
    <span class="rec-text">
      For <strong>${ds.name}</strong> (${ds.categoryLabel.toLowerCase()}, ${ds.velocity.toLocaleString()} rec/s),
      ${bestModel.short} scores <strong>${best.efficiency}/100</strong> —
      ${Math.round(best.affinity * 100)}% data-type affinity, ${Charts.fmtLatency(best.latencyMs)} latency,
      finishing the load in ~${Charts.fmtDuration(best.processingTimeSec)}.
    </span>`;

  updateKpis(results);
}

function updateKpis(results) {
  const ds = state.dataset;
  if (!results) results = comparedModels().map(m => simulate(m, ds));
  const active = results.find(r => r.modelId === state.activeModelId) ||
    simulate(getModel(state.activeModelId), ds);
  $('#kpiRecords').textContent = ds.records.toLocaleString();
  $('#kpiTput').textContent = active.effTputMBs.toFixed(1) + ' MB/s';
  $('#kpiLatency').textContent = Charts.fmtLatency(active.latencyMs);
  $('#kpiScore').textContent = active.efficiency + ' / 100';
  $('#kpiModelName').textContent = getModel(state.activeModelId).name;
}

/* ---------------- Init ---------------- */

document.addEventListener('DOMContentLoaded', () => {
  Visualizer.init($('#pipelineCanvas'));

  renderModelCards();
  renderDatasetCards();
  renderDatasetInfo();
  setupUpload();
  setupHybrid();

  $('#tabSamples').addEventListener('click', () => switchTab('samples'));
  $('#tabUpload').addEventListener('click', () => switchTab('upload'));

  $('#btnPlay').addEventListener('click', () => {
    const now = !Visualizer.isPlaying();
    Visualizer.setPlaying(now);
    $('#btnPlay').textContent = now ? '⏸ Pause' : '▶ Play';
  });
  $('#speedSlider').addEventListener('input', e => {
    Visualizer.setSpeed(parseFloat(e.target.value));
    $('#speedValue').textContent = parseFloat(e.target.value).toFixed(1) + '×';
  });
  $('#velocitySlider').addEventListener('input', e => {
    state.dataset.velocity = parseInt(e.target.value, 10);
    $('#velocityValue').textContent = state.dataset.velocity.toLocaleString() + ' rec/s';
  });
  $('#velocitySlider').addEventListener('change', runAnalysis);

  setActiveModel(state.activeModelId);
  runAnalysis();
});
