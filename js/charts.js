/* ============================================================
   charts.js — Radar / bar / timeline charts + comparison table
   (Chart.js 4). All charts share the dark minimalist theme.
   ============================================================ */

const Charts = (() => {
  let radar = null, bars = null, timeline = null;

  const GRID = 'rgba(130, 150, 170, 0.10)';
  const TICKS = '#68788a';
  const FONT = { family: 'Inter, system-ui, sans-serif', size: 11 };

  Chart.defaults.color = TICKS;
  Chart.defaults.font = FONT;
  Chart.defaults.borderColor = GRID;

  function fmtLatency(ms) {
    if (ms >= 60000) return (ms / 60000).toFixed(1) + ' min';
    if (ms >= 1000) return (ms / 1000).toFixed(1) + ' s';
    return Math.round(ms) + ' ms';
  }
  function fmtDuration(sec) {
    if (sec >= 3600) return (sec / 3600).toFixed(1) + ' h';
    if (sec >= 60) return (sec / 60).toFixed(1) + ' min';
    return sec.toFixed(1) + ' s';
  }

  /* Radar: 6 architectural dimensions per model */
  function radarData(models, dataset) {
    return models.map(m => {
      const met = m.metrics;
      return {
        label: m.short,
        data: [
          (met.throughputMBs / 120) * 100,
          Math.max(5, 100 - (Math.log10(Math.max(met.latencyMs, 1)) - 1) * 18),
          Math.max(5, 100 - met.costPerMB * 2800),
          (6 - met.complexity) * 20,
          met.faultTolerance * 20,
          met.scalability * 20
        ].map(v => Math.round(Math.min(100, Math.max(0, v)))),
        borderColor: m.color,
        backgroundColor: m.color + '22',
        pointBackgroundColor: m.color,
        pointRadius: 3,
        borderWidth: 2
      };
    });
  }

  function buildRadar(ctx, models, dataset) {
    if (radar) radar.destroy();
    radar = new Chart(ctx, {
      type: 'radar',
      data: {
        labels: ['Throughput', 'Low Latency', 'Cost Efficiency', 'Simplicity', 'Fault Tolerance', 'Scalability'],
        datasets: radarData(models, dataset)
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, boxHeight: 10, padding: 14 } } },
        scales: {
          r: {
            min: 0, max: 100,
            grid: { color: GRID },
            angleLines: { color: GRID },
            pointLabels: { color: '#93a4b5', font: { ...FONT, size: 11 } },
            ticks: { display: false, stepSize: 25 }
          }
        }
      }
    });
  }

  /* Bars: efficiency score + latency, per simulated result */
  function buildBars(ctx, results) {
    if (bars) bars.destroy();
    bars = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: results.map(r => r.modelName.replace(' Architecture', '')),
        datasets: [
          {
            label: 'Efficiency Score',
            data: results.map(r => r.efficiency),
            backgroundColor: results.map(r => r.color + 'cc'),
            borderColor: results.map(r => r.color),
            borderWidth: 1.5,
            borderRadius: 6,
            yAxisID: 'y'
          },
          {
            label: 'Throughput (MB/s)',
            data: results.map(r => Math.round(r.effTputMBs * 10) / 10),
            backgroundColor: 'rgba(147, 164, 181, 0.25)',
            borderColor: 'rgba(147, 164, 181, 0.6)',
            borderWidth: 1.5,
            borderRadius: 6,
            yAxisID: 'y1'
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, boxHeight: 10, padding: 14 } } },
        scales: {
          y: { min: 0, max: 100, title: { display: true, text: 'Efficiency', color: TICKS }, grid: { color: GRID } },
          y1: { min: 0, position: 'right', title: { display: true, text: 'MB/s', color: TICKS }, grid: { display: false } },
          x: { grid: { display: false } }
        }
      }
    });
  }

  /* Timeline: % of dataset delivered to hub over time */
  function buildTimeline(ctx, models) {
    if (timeline) timeline.destroy();
    const labels = Array.from({ length: 21 }, (_, i) => (i * 5) + '%');
    timeline = new Chart(ctx, {
      type: 'line',
      data: {
        labels,
        datasets: models.map(m => ({
          label: m.short,
          data: deliveryCurve(m),
          borderColor: m.color,
          backgroundColor: m.color + '14',
          fill: true,
          tension: 0.25,
          pointRadius: 0,
          borderWidth: 2
        }))
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'bottom', labels: { boxWidth: 10, boxHeight: 10, padding: 14 } },
          tooltip: { callbacks: { title: items => 'Elapsed time: ' + items[0].label } }
        },
        scales: {
          y: { min: 0, max: 100, title: { display: true, text: '% delivered to hub', color: TICKS }, grid: { color: GRID } },
          x: { title: { display: true, text: 'Elapsed processing time (normalized)', color: TICKS }, grid: { display: false } }
        }
      }
    });
  }

  /* Comparison table */
  function buildTable(tbody, results) {
    const best = Math.max(...results.map(r => r.efficiency));
    tbody.innerHTML = results
      .slice()
      .sort((a, b) => b.efficiency - a.efficiency)
      .map(r => `
        <tr>
          <td><span class="dot" style="background:${r.color}"></span>${r.modelName}</td>
          <td>${fmtDuration(r.processingTimeSec)}</td>
          <td>${fmtLatency(r.latencyMs)}</td>
          <td>${r.effTputMBs.toFixed(1)} MB/s</td>
          <td>${r.costUnits.toFixed(2)}</td>
          <td>${Math.round(r.affinity * 100)}%</td>
          <td><span class="score ${r.efficiency === best ? 'score-best' : r.efficiency >= 50 ? 'score-good' : 'score-low'}">${r.efficiency}</span></td>
          <td>${r.efficiency === best ? '<span class="badge badge-best">Most Efficient</span>' : r.efficiency >= 50 ? '<span class="badge badge-ok">Suitable</span>' : '<span class="badge badge-poor">Poor Fit</span>'}</td>
        </tr>`)
      .join('');
  }

  return { buildRadar, buildBars, buildTimeline, buildTable, fmtLatency, fmtDuration };
})();
