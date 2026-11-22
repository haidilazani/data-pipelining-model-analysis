/* ============================================================
   visualizer.js — Animated canvas map of the active pipeline.
   Source sites (left) emit packets that travel through the
   model's stages to the central hub (right). Packet cadence
   mirrors the model: batch = big rare bursts, stream = trickle,
   lambda/hybrid = split paths.
   ============================================================ */

const Visualizer = (() => {
  let canvas, ctx, raf = null;
  let model = null;
  let nodes = [], paths = [], packets = [];
  let lastSpawn = 0, playing = true, speedFactor = 1;
  let hubPulse = 0;

  const SITES = [
    { id: 'siteA', label: 'Site A' },
    { id: 'siteB', label: 'Site B' },
    { id: 'siteC', label: 'Site C' }
  ];

  /* ---- Layout: normalized coordinates (0..1) per model ---- */
  function buildLayout(m) {
    nodes = [];
    paths = [];
    packets = [];

    // Source sites on the left
    SITES.forEach((s, i) => nodes.push({ id: s.id, label: s.label, x: 0.07, y: 0.22 + i * 0.28, type: 'site' }));
    // Hub on the right
    nodes.push({ id: 'hub', label: 'Main Hub', x: 0.93, y: 0.5, type: 'hub' });

    const st = m.stages;
    if (m.flow.split && st.length >= 3) {
      // Two parallel middle paths (lambda / hybrid)
      const top = st[0], bottom = st[1], merge = st[st.length - 1];
      nodes.push({ id: top.id, label: top.label, x: 0.42, y: 0.24, type: 'stage' });
      nodes.push({ id: bottom.id, label: bottom.label, x: 0.42, y: 0.76, type: 'stage' });
      nodes.push({ id: merge.id, label: merge.label, x: 0.7, y: 0.5, type: 'stage' });
      // Router node if 4 stages (custom hybrid)
      let entry = null;
      if (st.length === 4) {
        entry = st[0];
        nodes.pop(); nodes.pop(); nodes.pop();
        nodes.push({ id: st[0].id, label: st[0].label, x: 0.3, y: 0.5, type: 'stage' });
        nodes.push({ id: st[1].id, label: st[1].label, x: 0.52, y: 0.24, type: 'stage' });
        nodes.push({ id: st[2].id, label: st[2].label, x: 0.52, y: 0.76, type: 'stage' });
        nodes.push({ id: st[3].id, label: st[3].label, x: 0.74, y: 0.5, type: 'stage' });
        SITES.forEach(s => {
          paths.push({ route: [s.id, st[0].id, st[1].id, st[3].id, 'hub'], lane: 'fast' });
          paths.push({ route: [s.id, st[0].id, st[2].id, st[3].id, 'hub'], lane: 'slow' });
        });
      } else {
        SITES.forEach(s => {
          paths.push({ route: [s.id, top.id, merge.id, 'hub'], lane: 'fast' });
          paths.push({ route: [s.id, bottom.id, merge.id, 'hub'], lane: 'slow' });
        });
      }
    } else {
      // Linear chain of stages
      const startX = 0.3, endX = 0.72;
      st.forEach((s, i) => {
        const x = st.length === 1 ? (startX + endX) / 2 : startX + (i / (st.length - 1)) * (endX - startX);
        nodes.push({ id: s.id, label: s.label, x, y: 0.5, type: 'stage' });
      });
      SITES.forEach(s => paths.push({ route: [s.id, ...st.map(x => x.id), 'hub'], lane: 'main' }));
    }
  }

  function nodeById(id) { return nodes.find(n => n.id === id); }

  /* ---- Packet spawning & motion ---- */
  function spawnPackets(now) {
    const f = model.flow;
    const interval = f.intervalMs / speedFactor;
    if (now - lastSpawn < interval) return;
    lastSpawn = now;

    for (let b = 0; b < f.burst; b++) {
      const path = paths[Math.floor(Math.random() * paths.length)];
      packets.push({
        path,
        seg: 0,
        t: -b * 0.12,                    // stagger packets inside a burst
        size: f.packetSize * (0.8 + Math.random() * 0.4),
        speed: f.speed * (path.lane === 'slow' ? 0.45 : 1) * (0.9 + Math.random() * 0.2)
      });
    }
  }

  function stepPackets(dt) {
    for (let i = packets.length - 1; i >= 0; i--) {
      const p = packets[i];
      p.t += p.speed * speedFactor * dt * 0.55;
      if (p.t >= 1) {
        p.seg++;
        p.t = 0;
        if (p.seg >= p.path.route.length - 1) {
          packets.splice(i, 1);
          hubPulse = 1;
        }
      }
    }
    if (packets.length > 400) packets.splice(0, packets.length - 400); // safety cap
    hubPulse = Math.max(0, hubPulse - dt * 1.8);
  }

  /* ---- Drawing ---- */
  function px(n) { return { x: n.x * canvas.width, y: n.y * canvas.height }; }

  function drawEdge(a, b) {
    const A = px(a), B = px(b);
    ctx.strokeStyle = 'rgba(120, 140, 160, 0.16)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 7]);
    ctx.beginPath();
    ctx.moveTo(A.x, A.y);
    ctx.lineTo(B.x, B.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function drawNode(n) {
    const P = px(n);
    ctx.textAlign = 'center';
    if (n.type === 'hub') {
      const r = 34 + hubPulse * 8;
      const grad = ctx.createRadialGradient(P.x, P.y, 4, P.x, P.y, r * 1.9);
      grad.addColorStop(0, `rgba(46, 229, 157, ${0.35 + hubPulse * 0.3})`);
      grad.addColorStop(1, 'rgba(46, 229, 157, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(P.x, P.y, r * 1.9, 0, Math.PI * 2); ctx.fill();

      ctx.fillStyle = '#101820';
      ctx.strokeStyle = model.color;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(P.x, P.y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#e8f4ee';
      ctx.font = '600 12px Inter, system-ui, sans-serif';
      ctx.fillText('MAIN', P.x, P.y - 3);
      ctx.fillText('HUB', P.x, P.y + 11);
    } else if (n.type === 'site') {
      ctx.fillStyle = '#141b23';
      ctx.strokeStyle = 'rgba(140, 160, 180, 0.35)';
      ctx.lineWidth = 1.5;
      roundRect(P.x - 34, P.y - 17, 68, 34, 8);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#aebccb';
      ctx.font = '500 11px Inter, system-ui, sans-serif';
      ctx.fillText(n.label, P.x, P.y + 4);
    } else {
      const w = Math.min(150, Math.max(96, n.label.length * 7.5)), h = 40;
      ctx.fillStyle = '#121922';
      ctx.strokeStyle = model.color + '66';
      ctx.lineWidth = 1.5;
      roundRect(P.x - w / 2, P.y - h / 2, w, h, 9);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = model.color;
      ctx.font = '600 11px Inter, system-ui, sans-serif';
      ctx.fillText(n.label, P.x, P.y + 4, w - 12);
    }
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawPacket(p) {
    if (p.t < 0) return; // still staggered inside its burst
    const a = nodeById(p.path.route[p.seg]);
    const b = nodeById(p.path.route[p.seg + 1]);
    if (!a || !b) return;
    const A = px(a), B = px(b);
    const x = A.x + (B.x - A.x) * p.t;
    const y = A.y + (B.y - A.y) * p.t;
    ctx.fillStyle = model.color;
    ctx.shadowColor = model.color;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(x, y, p.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  let lastFrame = 0;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - lastFrame) / 1000 || 0.016);
    lastFrame = now;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Edges (dedup)
    const seen = new Set();
    paths.forEach(p => {
      for (let i = 0; i < p.route.length - 1; i++) {
        const key = p.route[i] + '>' + p.route[i + 1];
        if (seen.has(key)) continue;
        seen.add(key);
        drawEdge(nodeById(p.route[i]), nodeById(p.route[i + 1]));
      }
    });

    if (playing) {
      spawnPackets(now);
      stepPackets(dt);
    }
    packets.forEach(drawPacket);
    nodes.forEach(drawNode);
  }

  function resize() {
    const rect = canvas.parentElement.getBoundingClientRect();
    canvas.width = rect.width;
    canvas.height = Math.max(300, Math.min(420, rect.width * 0.42));
  }

  return {
    init(canvasEl) {
      canvas = canvasEl;
      ctx = canvas.getContext('2d');
      resize();
      window.addEventListener('resize', resize);
      if (!raf) raf = requestAnimationFrame(frame);
    },
    setModel(m) {
      model = m;
      buildLayout(m);
      lastSpawn = 0;
    },
    setPlaying(v) { playing = v; },
    isPlaying() { return playing; },
    setSpeed(v) { speedFactor = v; }
  };
})();
