<div align="center">

# PipeFlow

**See how data travels from source to hub, and compare five pipeline models side by side.**

<p>
  <img alt="HTML" src="https://img.shields.io/badge/HTML-E34F26?style=flat-square&logo=html5&logoColor=white">
  <img alt="CSS" src="https://img.shields.io/badge/CSS-663399?style=flat-square&logo=css&logoColor=white">
  <img alt="JavaScript" src="https://img.shields.io/badge/JavaScript-B59B00?style=flat-square&logo=javascript&logoColor=white">
  <img alt="Chart.js" src="https://img.shields.io/badge/Chart.js-D6336C?style=flat-square&logo=chartdotjs&logoColor=white">
</p>

<img src="docs/screenshots/overview.jpg" alt="PipeFlow dashboard with headline numbers and five pipeline models to choose from" width="900">

</div>

Data pipeline designs are hard to compare on paper. PipeFlow animates each one, feeds it a dataset and scores how well they fit together.

> This is an educational simulator. The numbers are modelled from published characteristics of each architecture, not live benchmarks.

## What you can do

- **Watch** packets move through each model's real stages on an animated canvas
- **Compare** models with radar, bar and timeline charts and a table of exact numbers
- **Combine** any two models into a hybrid and see what the integration costs
- **Load** one of 5 built-in datasets, or your own CSV, TSV, JSON, TXT, LOG or XML file, which is read in the browser
- **Get a recommendation** for the dataset you loaded, with the reasoning

| The pipeline | The analysis |
|---|---|
| ![Animated pipeline from three sites to the main hub](docs/screenshots/pipeline.jpg) | ![Recommendation, radar chart, bar chart and delivery timeline](docs/screenshots/analysis.jpg) |

## The five models

| Model | How it works | Best for |
|---|---|---|
| **Batch (ETL)** | Collects data, then processes it in one scheduled job | Large structured data, reports, history |
| **Stream** | Processes every record as it arrives | Sensors, fraud detection, live monitoring |
| **Micro-batch** | Processes small batches every few seconds | Dashboards and moderate-speed feeds |
| **Lambda** | Runs a batch layer and a speed layer in parallel, then merges them | Instant estimates plus accurate totals |
| **Kappa** | Treats everything as a stream and replays the log to recompute | Event-sourced systems |

## Run it

Open `index.html` in a modern browser. There is no build step. Chart.js loads from a CDN, so you need to be online.

<details>
<summary><b>More about each model</b></summary>

### 1 Batch Processing (Traditional ETL)
- **How it works:** Data is collected at the sources and accumulated over a period (hourly / nightly). At a scheduled trigger, the whole batch is Extracted, Transformed, and Loaded into the hub in one large job.
- **Real-world tech:** Apache Hadoop MapReduce, AWS Glue, Informatica, SQL Server SSIS, Airflow-scheduled jobs.
- **Strengths:** Highest raw throughput per compute dollar; simple to build and debug; ideal for large historical/structured data.
- **Weaknesses:** Very high latency (minutes to hours) — data is stale until the next batch run.
- **Best for:** Large structured datasets, financial reports, data warehousing, historical analytics.

### 2 Stream Processing (Real-Time)
- **How it works:** Every record is processed *the moment it is produced*. Events flow continuously through a message broker into a stream processor and arrive at the hub in milliseconds.
- **Real-world tech:** Apache Kafka + Apache Flink, Amazon Kinesis, Google Cloud Dataflow, Apache Storm.
- **Strengths:** Millisecond latency; data is always fresh; natural fit for event/sensor data.
- **Weaknesses:** Higher operational cost and complexity; less efficient for huge historical reprocessing.
- **Best for:** IoT sensor feeds, fraud detection, live monitoring, clickstreams.

### 3 Micro-Batch Processing
- **How it works:** A compromise between batch and stream — incoming data is buffered into very small batches (seconds) and processed at short fixed intervals.
- **Real-world tech:** Apache Spark Structured Streaming, Databricks Auto Loader.
- **Strengths:** Near-real-time latency with batch-level efficiency and simpler fault tolerance (each micro-batch is retryable).
- **Weaknesses:** Latency floor of a few seconds; scheduling overhead per tiny batch.
- **Best for:** Dashboards refreshed every few seconds, ELT into lakehouses, moderate-velocity feeds.

### 4 Lambda Architecture (Hybrid Batch + Speed Layer)
- **How it works:** Incoming data is **duplicated into two parallel layers**: a *batch layer* (complete, accurate, slow) and a *speed layer* (approximate, instant). A *serving layer* merges both views at the hub.
- **Real-world tech:** Kafka + Spark (batch) + Storm/Flink (speed) + Cassandra/Druid (serving).
- **Strengths:** Both real-time freshness *and* batch accuracy/completeness; very fault tolerant.
- **Weaknesses:** Highest complexity — two codebases processing the same data must stay in sync.
- **Best for:** Mixed workloads that need instant estimates plus accurate end-of-day truth (ad analytics, telemetry platforms).

### 5 Kappa Architecture (Stream-Only, Replayable Log)
- **How it works:** Simplifies Lambda by removing the batch layer entirely. **Everything is a stream.** All raw data lands in an immutable, replayable log (e.g., Kafka); historical recomputation is done by *replaying the log* through the same stream processor.
- **Real-world tech:** Apache Kafka (long retention) + Flink/ksqlDB; pioneered at LinkedIn.
- **Strengths:** One codebase, one processing path; real-time by default; reprocessing = replay.
- **Weaknesses:** Replaying very large histories is slower than a purpose-built batch engine; log storage cost.
- **Best for:** Event-sourced systems, continuously-generated data where stream logic covers all needs.

</details>

<details>
<summary><b>How hybrids are calculated</b></summary>

Users can pick **any two models and integrate them** into a custom hybrid. The simulator derives the hybrid's characteristics from its parents:

| Property | Hybrid rule (simplified) |
|---|---|
| Latency | Best parent latency + 15% coordination overhead |
| Throughput | Best parent throughput − 10% coordination overhead |
| Cost | ~65% of the sum (shared infrastructure) |
| Complexity | Highest parent + 1 (integration cost) |
| Data-type affinity | Best of both parents per data type |

This demonstrates the classic engineering trade-off: hybrids widen the sweet spot but always pay an integration tax — exactly why Lambda (a "built-in hybrid") is powerful yet notoriously complex.

</details>

<details>
<summary><b>How the scores are calculated</b></summary>

For each model × dataset the simulator computes:

```
affinity          = model's fitness for the dataset's data category (0.5 – 1.0)
effective_tput    = base_throughput × affinity × velocity_match
processing_time   = dataset_size / effective_tput + startup_overhead
latency           = base_latency / affinity
cost              = size × cost_per_MB × (1 + 0.1 × complexity)
efficiency score  = weighted blend (throughput 30%, latency 25%, cost 25%, affinity 20%), normalized 0–100
```

A small deterministic noise term keeps runs realistic without making results irreproducible.

</details>

<details>
<summary><b>Built-in datasets</b></summary>

| Dataset | Category | Models it favors |
|---|---|---|
| IoT Temperature Sensors | Time-series / streaming | Stream, Kappa |
| Retail Sales Transactions | Structured tabular | Batch, Micro-Batch |
| Web Server Access Logs | Semi-structured events | Kappa, Lambda |
| Social Media Posts | Unstructured text | Lambda, Stream |
| Weather Station Records | Structured time-series | Micro-Batch, Batch |

</details>

## Code map

| File | What it does |
|---|---|
| `js/models.js` | The five models, the simulation and the hybrid builder |
| `js/datasets.js` | Built-in datasets and the uploaded-file profiler |
| `js/visualizer.js` | The animated pipeline map |
| `js/charts.js` | Charts and the comparison table |
| `js/app.js` | Page state and controls |

## Ideas for later

- Live benchmark mode using Web Workers to actually process the uploaded file per model strategy
- Export analysis report as PDF
- More models: Change-Data-Capture (CDC), ELT/Zero-ETL, Data Mesh
- Cost calculator with real cloud pricing (AWS Kinesis vs Glue vs EMR)

---

<div align="center">

Built by **Aidil Azani** in Kuala Lumpur · [Portfolio](https://aidilazani.netlify.app) · [LinkedIn](https://linkedin.com/in/azuhaidilazani) · [More projects](https://github.com/haidilazani)

</div>
