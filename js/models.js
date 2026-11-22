/* ============================================================
   models.js — Pipeline model definitions, simulation engine,
   and hybrid (integration) builder.
   All numbers are educational approximations of published
   characteristics of each architecture.
   ============================================================ */

const MODELS = {
  batch: {
    id: 'batch',
    name: 'Batch (ETL)',
    short: 'Batch',
    color: '#2ee59d',
    tagline: 'Scheduled bulk Extract–Transform–Load',
    tech: 'Hadoop · AWS Glue · SSIS · Airflow',
    description: 'Data accumulates at the sources, then a scheduled job moves the whole batch to the hub in one large run. Highest throughput, highest latency.',
    // Base characteristics
    metrics: {
      throughputMBs: 120,   // MB/s during a run
      latencyMs: 1800000,   // 30 min average staleness
      costPerMB: 0.008,     // cost units per MB
      complexity: 2,        // 1 (simple) – 5 (very complex)
      faultTolerance: 4,    // 1–5
      scalability: 4,       // 1–5
      startupSec: 45        // job spin-up overhead
    },
    // Fitness for each data category (0.5 – 1.0)
    affinity: { structured: 1.0, semiStructured: 0.85, unstructured: 0.75, timeSeries: 0.7, streaming: 0.5 },
    stages: [
      { id: 'stage', label: 'Staging Area', role: 'Raw files land here and accumulate until the scheduled run.' },
      { id: 'transform', label: 'Transform', role: 'The whole batch is cleaned, joined and reshaped in one job.' },
      { id: 'load', label: 'Load', role: 'Transformed results are bulk-inserted into the hub.' }
    ],
    flow: { burst: 8, intervalMs: 4200, speed: 1.5, packetSize: 5 },
    strengths: ['Highest throughput per dollar', 'Simple, mature tooling', 'Great for historical/structured data'],
    weaknesses: ['Data is stale between runs', 'Long feedback loop on failures']
  },

  stream: {
    id: 'stream',
    name: 'Stream (Real-Time)',
    short: 'Stream',
    color: '#22d3ee',
    tagline: 'Every record processed the instant it arrives',
    tech: 'Kafka + Flink · Kinesis · Dataflow',
    description: 'Records flow continuously through a message broker into a stream processor and reach the hub in milliseconds. Always fresh, costs more to keep running.',
    metrics: {
      throughputMBs: 45,
      latencyMs: 250,
      costPerMB: 0.022,
      complexity: 4,
      faultTolerance: 3,
      scalability: 5,
      startupSec: 2
    },
    affinity: { structured: 0.7, semiStructured: 0.85, unstructured: 0.7, timeSeries: 1.0, streaming: 1.0 },
    stages: [
      { id: 'broker', label: 'Message Broker', role: 'Durable queue (e.g. Kafka topic) that decouples sources from processing.' },
      { id: 'processor', label: 'Stream Processor', role: 'Transforms each event on the fly — windows, joins, aggregations.' },
      { id: 'sink', label: 'Sink', role: 'Continuously writes results into the hub.' }
    ],
    flow: { burst: 1, intervalMs: 220, speed: 3.2, packetSize: 2.5 },
    strengths: ['Millisecond latency', 'Data always fresh', 'Scales horizontally'],
    weaknesses: ['Always-on infrastructure cost', 'Harder to reason about ordering & state']
  },

  microbatch: {
    id: 'microbatch',
    name: 'Micro-Batch',
    short: 'Micro-Batch',
    color: '#a78bfa',
    tagline: 'Tiny batches every few seconds',
    tech: 'Spark Structured Streaming · Databricks',
    description: 'Incoming data is buffered for a few seconds and processed in small, retryable batches. Near-real-time freshness with batch-style efficiency.',
    metrics: {
      throughputMBs: 80,
      latencyMs: 5000,
      costPerMB: 0.014,
      complexity: 3,
      faultTolerance: 4,
      scalability: 4,
      startupSec: 8
    },
    affinity: { structured: 0.9, semiStructured: 0.9, unstructured: 0.7, timeSeries: 0.85, streaming: 0.8 },
    stages: [
      { id: 'buffer', label: 'Buffer', role: 'Collects a few seconds of incoming records into a micro-batch.' },
      { id: 'process', label: 'Micro-Batch Engine', role: 'Processes each small batch; failed batches are simply retried.' },
      { id: 'commit', label: 'Commit', role: 'Atomically commits each micro-batch result to the hub.' }
    ],
    flow: { burst: 3, intervalMs: 1300, speed: 2.4, packetSize: 3.5 },
    strengths: ['Good latency/efficiency balance', 'Easy exactly-once semantics', 'One engine for batch & near-real-time'],
    weaknesses: ['Latency floor of seconds', 'Per-batch scheduling overhead']
  },

  lambda: {
    id: 'lambda',
    name: 'Lambda Architecture',
    short: 'Lambda',
    color: '#fbbf24',
    tagline: 'Parallel speed layer + batch layer, merged views',
    tech: 'Kafka + Spark + Flink + Druid',
    description: 'Every record is duplicated down two paths: an instant (approximate) speed layer and a complete (accurate) batch layer. A serving layer merges both at the hub.',
    metrics: {
      throughputMBs: 95,
      latencyMs: 400,
      costPerMB: 0.030,
      complexity: 5,
      faultTolerance: 5,
      scalability: 5,
      startupSec: 20
    },
    affinity: { structured: 0.85, semiStructured: 0.9, unstructured: 0.85, timeSeries: 0.9, streaming: 0.9 },
    stages: [
      { id: 'speed', label: 'Speed Layer', role: 'Streams instant, approximate results within milliseconds.' },
      { id: 'batchlayer', label: 'Batch Layer', role: 'Recomputes complete, accurate views on the full history.' },
      { id: 'serving', label: 'Serving Layer', role: 'Merges real-time + batch views into one answer at the hub.' }
    ],
    flow: { burst: 4, intervalMs: 1600, speed: 2.6, packetSize: 3, split: true },
    strengths: ['Real-time + batch accuracy', 'Extremely fault tolerant', 'Handles any workload mix'],
    weaknesses: ['Two codebases to keep in sync', 'Highest complexity & cost']
  },

  kappa: {
    id: 'kappa',
    name: 'Kappa Architecture',
    short: 'Kappa',
    color: '#f87171',
    tagline: 'Everything is a stream — replay the log to recompute',
    tech: 'Kafka (long retention) + Flink · ksqlDB',
    description: 'Removes the batch layer entirely: all data lives in an immutable replayable log and is processed by a single stream pipeline. Reprocessing = replaying the log.',
    metrics: {
      throughputMBs: 55,
      latencyMs: 350,
      costPerMB: 0.018,
      complexity: 3,
      faultTolerance: 4,
      scalability: 4,
      startupSec: 4
    },
    affinity: { structured: 0.7, semiStructured: 0.95, unstructured: 0.75, timeSeries: 0.95, streaming: 1.0 },
    stages: [
      { id: 'log', label: 'Immutable Log', role: 'Every raw event is appended to a durable, replayable log.' },
      { id: 'sproc', label: 'Stream Processor', role: 'One codebase processes live events and historical replays alike.' },
      { id: 'view', label: 'Materialized View', role: 'Continuously updated result tables served from the hub.' }
    ],
    flow: { burst: 2, intervalMs: 450, speed: 3.0, packetSize: 2.8 },
    strengths: ['Single codebase & path', 'Real-time by default', 'Reprocess by replaying'],
    weaknesses: ['Large history replays are slow', 'Long log retention costs storage']
  }
};

const MODEL_IDS = Object.keys(MODELS);

/* ---------- Hybrid (integration) builder ---------- */

function buildHybrid(idA, idB) {
  const a = MODELS[idA], b = MODELS[idB];
  const best = (x, y) => Math.max(x, y);
  const affinity = {};
  for (const k of Object.keys(a.affinity)) affinity[k] = best(a.affinity[k], b.affinity[k]);
  return {
    id: `hybrid-${idA}-${idB}`,
    isHybrid: true,
    parents: [idA, idB],
    name: `${a.short} + ${b.short}`,
    short: `${a.short}+${b.short}`,
    color: '#f472b6',
    tagline: `Custom integration of ${a.short} and ${b.short}`,
    tech: `${a.tech.split('·')[0].trim()} + ${b.tech.split('·')[0].trim()}`,
    description: `Hybrid pipeline routing data through both ${a.name} and ${b.name}, paying an integration overhead in exchange for a wider sweet spot.`,
    metrics: {
      throughputMBs: best(a.metrics.throughputMBs, b.metrics.throughputMBs) * 0.9,
      latencyMs: Math.min(a.metrics.latencyMs, b.metrics.latencyMs) * 1.15,
      costPerMB: (a.metrics.costPerMB + b.metrics.costPerMB) * 0.65,
      complexity: Math.min(5, best(a.metrics.complexity, b.metrics.complexity) + 1),
      faultTolerance: best(a.metrics.faultTolerance, b.metrics.faultTolerance),
      scalability: best(a.metrics.scalability, b.metrics.scalability),
      startupSec: (a.metrics.startupSec + b.metrics.startupSec) / 2
    },
    affinity,
    stages: [
      { id: 'route', label: 'Router', role: `Splits incoming data between the ${a.short} path and the ${b.short} path.` },
      { id: 'patha', label: `${a.short} Path`, role: a.stages[1] ? a.stages[1].role : a.stages[0].role },
      { id: 'pathb', label: `${b.short} Path`, role: b.stages[1] ? b.stages[1].role : b.stages[0].role },
      { id: 'merge', label: 'Merge Layer', role: 'Reconciles results from both paths before serving from the hub.' }
    ],
    flow: { burst: 3, intervalMs: 1100, speed: 2.6, packetSize: 3, split: true },
    strengths: [`Best latency of ${a.short}/${b.short}`, 'Wider data-type sweet spot', 'Shared infrastructure savings'],
    weaknesses: ['Integration/coordination overhead', 'Higher operational complexity']
  };
}

/* ---------- Simulation engine ---------- */

// Deterministic pseudo-noise so results are stable per model+dataset
function noise(seedStr) {
  let h = 0;
  for (let i = 0; i < seedStr.length; i++) h = (h * 31 + seedStr.charCodeAt(i)) >>> 0;
  return 0.95 + (h % 1000) / 10000; // 0.95 – 1.05
}

function simulate(model, dataset) {
  const m = model.metrics;
  const affinity = model.affinity[dataset.category] ?? 0.7;
  const n = noise(model.id + dataset.name);

  // Velocity match: streaming models shine at high arrival velocity, batch at low
  const v = Math.min(1, dataset.velocity / 5000); // 0..1 (5000 rec/s = fully "hot")
  const streaminess = (model.affinity.streaming - 0.5) * 2; // 0..1 how stream-oriented
  const velocityMatch = 0.75 + 0.25 * (1 - Math.abs(streaminess - v));

  const effTput = m.throughputMBs * affinity * velocityMatch * n;
  const processingTimeSec = dataset.sizeMB / effTput + m.startupSec;
  const latencyMs = (m.latencyMs / affinity) * n;
  const costUnits = dataset.sizeMB * m.costPerMB * (1 + 0.1 * m.complexity) * n;

  // Normalized sub-scores (0–100)
  const tputScore = Math.min(100, (effTput / 120) * 100);
  const latScore = Math.min(100, Math.max(0, 100 - (Math.log10(Math.max(latencyMs, 1)) - 1) * 18));
  const costScore = Math.min(100, Math.max(0, 100 - (costUnits / dataset.sizeMB) * 2200));
  const affScore = ((affinity - 0.5) / 0.5) * 100;

  const efficiency = Math.round(tputScore * 0.30 + latScore * 0.25 + costScore * 0.25 + affScore * 0.20);

  return {
    modelId: model.id,
    modelName: model.name,
    color: model.color,
    affinity,
    effTputMBs: effTput,
    processingTimeSec,
    latencyMs,
    costUnits,
    efficiency: Math.max(1, Math.min(100, efficiency)),
    recordsPerSec: dataset.records / Math.max(processingTimeSec, 0.001)
  };
}

/* Timeline: fraction of dataset delivered to the hub over normalized time (0..1) */
function deliveryCurve(model, points = 21) {
  const base = model.isHybrid ? 'lambda' : model.id;
  const out = [];
  for (let i = 0; i < points; i++) {
    const t = i / (points - 1);
    let y;
    switch (base) {
      case 'batch':      // nothing until the scheduled run, then big steps
        y = t < 0.55 ? 0 : t < 0.7 ? 45 : t < 0.85 ? 80 : 100;
        break;
      case 'stream':     // continuous, linear
        y = Math.min(100, t * 105);
        break;
      case 'microbatch': // staircase of small steps
        y = Math.min(100, Math.floor(t * 10) * 10 + (t >= 1 ? 10 : 0));
        break;
      case 'lambda':     // speed layer delivers ~70% fast, batch layer completes it
        y = t < 0.5 ? t * 140 : 70 + (t - 0.5) * 60;
        y = Math.min(100, y);
        break;
      case 'kappa':      // linear with slight warm-up ramp
        y = Math.min(100, Math.pow(t, 1.15) * 104);
        break;
      default:
        y = t * 100;
    }
    out.push(Math.round(y));
  }
  return out;
}
