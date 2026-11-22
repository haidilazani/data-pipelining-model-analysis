/* ============================================================
   datasets.js — Built-in open sample datasets + uploaded-file
   profiler. Categories: structured | semiStructured |
   unstructured | timeSeries | streaming
   ============================================================ */

const SAMPLE_DATASETS = [
  {
    id: 'iot',
    name: 'IoT Temperature Sensors',
    icon: '🌡️',
    category: 'streaming',
    categoryLabel: 'Streaming / Sensor',
    records: 250000,
    sizeMB: 38,
    velocity: 4800, // records/sec arriving from sites
    fields: 6,
    description: '250k readings from 120 temperature/humidity sensors, arriving continuously at high velocity.',
    preview: [
      'sensor_id,site,timestamp,temp_c,humidity,battery',
      'S-014,A,2026-07-06T09:00:01Z,27.4,61,88',
      'S-102,B,2026-07-06T09:00:01Z,31.2,54,91',
      'S-077,C,2026-07-06T09:00:02Z,24.9,70,76'
    ]
  },
  {
    id: 'sales',
    name: 'Retail Sales Transactions',
    icon: '🛒',
    category: 'structured',
    categoryLabel: 'Structured Tabular',
    records: 1200000,
    sizeMB: 210,
    velocity: 300,
    fields: 12,
    description: '1.2M point-of-sale transactions from 3 branch sites, exported nightly. Classic warehouse workload.',
    preview: [
      'txn_id,site,datetime,sku,qty,unit_price,total,payment',
      'TXN-88231,A,2026-07-05 21:14,SKU-4432,2,12.90,25.80,card',
      'TXN-88232,B,2026-07-05 21:15,SKU-1177,1,349.00,349.00,ewallet',
      'TXN-88233,A,2026-07-05 21:15,SKU-9051,4,3.50,14.00,cash'
    ]
  },
  {
    id: 'logs',
    name: 'Web Server Access Logs',
    icon: '📜',
    category: 'semiStructured',
    categoryLabel: 'Semi-Structured Events',
    records: 890000,
    sizeMB: 145,
    velocity: 2200,
    fields: 9,
    description: '890k Nginx access-log events from 3 web servers — bursty traffic, JSON-ish structure.',
    preview: [
      '{"ts":"2026-07-06T08:59:58Z","site":"B","ip":"203.0.113.7","method":"GET","path":"/api/cart","status":200,"ms":41}',
      '{"ts":"2026-07-06T08:59:58Z","site":"A","ip":"198.51.100.23","method":"POST","path":"/login","status":401,"ms":230}',
      '{"ts":"2026-07-06T08:59:59Z","site":"C","ip":"192.0.2.101","method":"GET","path":"/","status":200,"ms":12}'
    ]
  },
  {
    id: 'social',
    name: 'Social Media Posts',
    icon: '💬',
    category: 'unstructured',
    categoryLabel: 'Unstructured Text',
    records: 340000,
    sizeMB: 96,
    velocity: 1500,
    fields: 4,
    description: '340k free-text posts with hashtags and emoji — messy, variable-length, needs heavy transformation.',
    preview: [
      '@user_9912: the new update is 🔥🔥 #tech #launch',
      '@daily_makan: best nasi lemak in Shah Alam, no debate 🍛',
      '@runner_zul: 10k done before 7am. legs = jelly 🏃'
    ]
  },
  {
    id: 'weather',
    name: 'Weather Station Records',
    icon: '⛅',
    category: 'timeSeries',
    categoryLabel: 'Structured Time-Series',
    records: 520000,
    sizeMB: 61,
    velocity: 900,
    fields: 8,
    description: '520k hourly observations from 40 stations over 18 months — ordered time-series, moderate velocity.',
    preview: [
      'station,ts,temp_c,rain_mm,wind_kmh,pressure_hpa',
      'WS-03,2026-07-06T08:00,29.1,0.0,11,1009',
      'WS-11,2026-07-06T08:00,26.4,2.2,19,1007',
      'WS-27,2026-07-06T08:00,30.0,0.0,7,1010'
    ]
  }
];

const CATEGORY_LABELS = {
  structured: 'Structured Tabular',
  semiStructured: 'Semi-Structured',
  unstructured: 'Unstructured Text',
  timeSeries: 'Time-Series',
  streaming: 'Streaming / Sensor'
};

/* ---------- Uploaded-file profiler ---------- */

function profileUploadedFile(file, text) {
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  const sizeMB = Math.max(0.01, file.size / (1024 * 1024));
  let category = 'unstructured';
  let records = 0;
  let fields = 0;

  try {
    if (ext === 'csv' || ext === 'tsv') {
      const lines = text.split(/\r?\n/).filter(l => l.trim().length);
      records = Math.max(0, lines.length - 1);
      fields = lines.length ? lines[0].split(ext === 'tsv' ? '\t' : ',').length : 0;
      category = 'structured';
      // Heuristic: a timestamp-looking first data row → time-series
      if (lines[1] && /\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(lines[1])) category = 'timeSeries';
    } else if (ext === 'json') {
      const parsed = JSON.parse(text);
      const arr = Array.isArray(parsed) ? parsed : (Array.isArray(parsed.data) ? parsed.data : [parsed]);
      records = arr.length;
      fields = arr.length && typeof arr[0] === 'object' ? Object.keys(arr[0]).length : 1;
      category = 'semiStructured';
    } else if (ext === 'xml') {
      records = (text.match(/<\/[A-Za-z][\w-]*>/g) || []).length;
      category = 'semiStructured';
    } else { // txt, log, anything else
      const lines = text.split(/\r?\n/).filter(l => l.trim().length);
      records = lines.length;
      category = (ext === 'log' || lines.some(l => l.trim().startsWith('{'))) ? 'semiStructured' : 'unstructured';
    }
  } catch {
    // JSON parse failure etc. — fall back to line counting
    records = text.split(/\r?\n/).filter(l => l.trim().length).length;
  }

  const previewLines = text.split(/\r?\n/).filter(l => l.trim().length).slice(0, 4);

  return {
    id: 'upload-' + Date.now(),
    name: file.name,
    icon: '📁',
    category,
    categoryLabel: CATEGORY_LABELS[category],
    records: records || Math.round(sizeMB * 5000),
    sizeMB: Math.round(sizeMB * 100) / 100,
    velocity: 1000, // user adjusts via slider
    fields: fields || '—',
    description: `Uploaded ${ext.toUpperCase() || 'raw'} file, profiled client-side as ${CATEGORY_LABELS[category].toLowerCase()} data.`,
    preview: previewLines,
    uploaded: true
  };
}
