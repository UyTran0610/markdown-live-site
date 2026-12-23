/**
 * Toàn bộ tương tác DOM phía trên canvas 3D (không dùng thư viện ngoài):
 * - Chuyển theme sáng/tối
 * - Reveal + thanh tiến độ cuộn + chấm định vị section
 * - Hero 3D tilt khi cuộn & thanh kéo so sánh Sáng / Tối trực tiếp
 * - Tour phóng to ảnh thật (App Spotlight) + tự chuyển nhẹ
 * - Khung gõ thử Markdown mini cho người dùng phổ thông
 * - Spotlight viền theo con trỏ trên thẻ .card & bộ đếm số liệu Hero
 * - Bộ sưu tập ảnh + Lightbox phóng to toàn màn hình
 */
export function createUI({ onTheme, onPointer }) {
  const root = document.documentElement;
  const REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const langVi = root.lang === 'vi';

  /* ── theme ─────────────────────────────────────────────── */
  const btnTheme = document.getElementById('theme');
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  let light = root.dataset.theme === 'light';

  if (btnTheme) {
    btnTheme.addEventListener('click', () => {
      light = !light;
      applyTheme();
    });
  }
  applyTheme();

  function applyTheme() {
    root.dataset.theme = light ? 'light' : 'dark';
    if (metaTheme) {
      metaTheme.content = getComputedStyle(root).getPropertyValue('--bg').trim();
    }
    onTheme?.(light);
  }

  /* ── reveal + animation toggle ─────────────────────────── */
  const io = new IntersectionObserver(
    (entries) => entries.forEach((e) => {
      if (e.isIntersecting) {
        e.target.classList.add('on');
        if (e.target.dataset.countReady === '1') runCounters(e.target);
      }
      e.target.classList.toggle('live', e.isIntersecting);
    }),
    { rootMargin: '0px 0px -12% 0px', threshold: 0.08 }
  );
  document.querySelectorAll('.reveal').forEach((el, i) => {
    el.style.transitionDelay = `${Math.min(i % 4, 3) * 65}ms`;
    io.observe(el);
  });

  /* ── nav + scroll progress + section rail + hero tilt ──── */
  const nav = document.querySelector('.nav');
  const progressBar = document.querySelector('.scroll-progress i');
  const railDots = [...document.querySelectorAll('.rail a')];
  const sections = [...document.querySelectorAll('.sec')];
  const heroStage = document.querySelector('[data-tilt-stage]');

  let ticking = false;
  function updateScroll() {
    ticking = false;
    const y = scrollY;
    const max = Math.max(1, document.documentElement.scrollHeight - innerHeight);
    if (nav) nav.classList.toggle('solid', y > 36);
    if (progressBar) progressBar.style.transform = `scaleX(${Math.min(1, y / max).toFixed(4)})`;

    // cập nhật chấm section đang xem
    if (railDots.length && sections.length) {
      let active = 0;
      const probe = y + innerHeight * 0.42;
      sections.forEach((sec, idx) => {
        if (probe >= sec.offsetTop) active = idx;
      });
      railDots.forEach((d, idx) => d.classList.toggle('active', idx === active));
    }

    // Hero stage dựng phẳng dần khi cuộn xuống
    if (heroStage && !REDUCE) {
      const p = Math.max(0, Math.min(1, y / Math.max(320, innerHeight * 0.55)));
      heroStage.style.setProperty('--stage-p', p.toFixed(4));
    }
  }
  const onScroll = () => {
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(updateScroll);
    }
  };
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll, { passive: true });
  updateScroll();

  /* ── bộ đếm số liệu Hero ───────────────────────────────── */
  const statsEl = document.querySelector('.stats');
  if (statsEl && !REDUCE) statsEl.dataset.countReady = '1';

  function runCounters(container) {
    container.dataset.countReady = '0';
    container.querySelectorAll('[data-count]').forEach((el) => {
      const target = Number(el.dataset.count);
      const prefix = el.dataset.prefix || '';
      const decimals = Number(el.dataset.decimals || 0);
      const unit = el.querySelector('span')?.outerHTML || '';
      const dur = 820;
      const start = performance.now();
      const step = (now) => {
        const t = Math.min(1, (now - start) / dur);
        const eased = 1 - Math.pow(1 - t, 3);
        let val = (target * eased).toFixed(decimals);
        if (langVi && decimals > 0) val = val.replace('.', ',');
        el.innerHTML = `${prefix}${val}${unit}`;
        if (t < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  }

  /* ── sheen nút + spotlight viền thẻ .card ──────────────── */
  document.querySelectorAll('.btn').forEach((b) => {
    b.addEventListener('pointermove', (e) => {
      const r = b.getBoundingClientRect();
      b.style.setProperty('--mx', `${e.clientX - r.left}px`);
      b.style.setProperty('--my', `${e.clientY - r.top}px`);
    });
  });

  document.querySelectorAll('.card').forEach((card) => {
    card.addEventListener('pointermove', (e) => {
      const r = card.getBoundingClientRect();
      card.style.setProperty('--cx', `${e.clientX - r.left}px`);
      card.style.setProperty('--cy', `${e.clientY - r.top}px`);
    });
  });

  /* ── parallax con trỏ cho WebGL ────────────────────────── */
  addEventListener('pointermove', (e) => {
    onPointer?.((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1);
  }, { passive: true });

  /* ── Hero: thanh kéo so sánh Dark / Light ──────────────── */
  const compare = document.querySelector('[data-compare]');
  if (compare) {
    const range = compare.querySelector('.cmp-range');
    const setBtns = [...document.querySelectorAll('[data-compare-set]')];
    let touched = false;

    const setSplit = (val) => {
      const v = Math.max(0, Math.min(100, Number(val)));
      compare.style.setProperty('--split', `${v}%`);
      if (range) range.value = String(Math.round(v));
      setBtns.forEach((b) => {
        const target = Number(b.dataset.compareSet);
        b.classList.toggle('is-active', Math.abs(v - target) < 6);
      });
    };
    setSplit(50);

    if (range) {
      ['input', 'pointerdown', 'keydown'].forEach((ev) => {
        range.addEventListener(ev, () => {
          touched = true;
          setSplit(range.value);
        });
      });
    }
    setBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        touched = true;
        compare.classList.add('is-anim');
        setSplit(btn.dataset.compareSet);
        setTimeout(() => compare.classList.remove('is-anim'), 500);
      });
    });

    // nhá nhẹ thanh kéo 1 lần lúc mới vào để người dùng phổ thông nhận ra kéo được
    if (!REDUCE) {
      setTimeout(() => {
        if (touched) return;
        const start = performance.now();
        const wobble = (now) => {
          if (touched) return;
          const p = (now - start) / 1400;
          if (p >= 1) { setSplit(50); return; }
          const offset = Math.sin(p * Math.PI * 2) * 14 * (1 - p);
          setSplit(50 + offset);
          requestAnimationFrame(wobble);
        };
        requestAnimationFrame(wobble);
      }, 900);
    }
  }

  /* ── Section 01: Tour phóng to ảnh thật (App Spotlight) ── */
  const tour = document.querySelector('[data-tour]');
  if (tour) {
    const tabs = [...tour.querySelectorAll('[data-tour-tab]')];
    const viewport = tour.querySelector('.tour-viewport');
    const caption = tour.querySelector('.tour-caption');
    const hotspot = tour.querySelector('.tour-hotspot');
    const PRESETS = {
      full:    { sc: 1.00, tx:  '0%',    ty:  '0%',    spot: true },
      toolbar: { sc: 1.85, tx:  '0%',    ty:  '0%',    spot: false },
      editor:  { sc: 1.75, tx:  '0%',    ty: '-74.9%', spot: false },
      preview: { sc: 1.75, tx: '-74.9%', ty: '-74.9%', spot: false },
    };

    let idx = 0;
    let userPicked = false;
    let timer = 0;

    const activate = (nextIdx, fromUser = false) => {
      if (fromUser) {
        userPicked = true;
        clearInterval(timer);
      }
      idx = nextIdx;
      const btn = tabs[idx];
      const key = btn.dataset.tourTab;
      const cfg = PRESETS[key] || PRESETS.full;

      tabs.forEach((t, i) => {
        const active = i === idx;
        t.classList.toggle('active', active);
        t.setAttribute('aria-selected', active ? 'true' : 'false');
      });

      if (viewport) {
        viewport.style.setProperty('--sc', String(cfg.sc));
        viewport.style.setProperty('--tx', cfg.tx);
        viewport.style.setProperty('--ty', cfg.ty);
      }
      if (caption) caption.textContent = btn.dataset.caption || '';
      if (hotspot) hotspot.hidden = !cfg.spot;
    };

    tabs.forEach((btn, i) => {
      btn.addEventListener('click', () => activate(i, true));
    });
    activate(0, false);

    // tự đổi góc xem mỗi 4.8s khi tour đang nằm trong khung nhìn
    if (!REDUCE) {
      const tourIO = new IntersectionObserver((entries) => {
        const vis = entries[0]?.isIntersecting;
        clearInterval(timer);
        if (vis && !userPicked) {
          timer = setInterval(() => activate((idx + 1) % tabs.length, false), 4800);
        }
      }, { threshold: 0.35 });
      tourIO.observe(tour);
    }
  }

  /* ── Section 02: Mini Live Markdown Playground ─────────── */
  const pg = document.querySelector('[data-playground]');
  if (pg) {
    const input = pg.querySelector('.pg-input');
    const out = pg.querySelector('.pg-output');
    const counter = pg.querySelector('.pg-count');
    const chips = [...pg.querySelectorAll('[data-pg-preset]')];

    const PRESETS = langVi ? {
      heading: '# Xin chào Markdown Live!\n\nGõ **chữ đậm**, *chữ nghiêng* hoặc `mã code` ngay bên trái.\n\n- Tự động xem trước tức thì\n- Xuất sang Word, PDF, HTML',
      format:  '## Báo cáo tuần\n\nĐã xong **phần mở đầu** và ~~bản nháp cũ~~.\nHàm chính: `renderPreview(doc)` chạy hoàn toàn *offline*.',
      alert:   '> [!TIP]\n> Không cần nhớ cú pháp!\n> Bạn cứ bôi đen chữ rồi bấm nút trên thanh công cụ.',
      math:    '## Công thức Vật lý\n\nPhương trình nổi tiếng:\n\n$$E = mc^2$$\n\nVà biểu thức trong dòng: $a^2 + b^2 = c^2$.',
    } : {
      heading: '# Hello Markdown Live!\n\nType **bold**, *italic* or `inline code` on the left.\n\n- Instant live preview\n- Export to Word, PDF or HTML',
      format:  '## Weekly Report\n\nFinished the **introduction** and cut the ~~old draft~~.\nMain helper: `renderPreview(doc)` runs *offline*.',
      alert:   '> [!TIP]\n> No syntax to memorize!\n> Highlight any text and click a toolbar button.',
      math:    '## Physics Note\n\nThe classic equation:\n\n$$E = mc^2$$\n\nAnd inline maths like $a^2 + b^2 = c^2$.',
    };

    const escapeHtml = (s) =>
      s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

    const formatInline = (s) =>
      s
        .replace(/`([^`]+)`/g, '<code>$1</code>')
        .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
        .replace(/\*([^*]+)\*/g, '<em>$1</em>')
        .replace(/~~([^~]+)~~/g, '<del>$1</del>')
        .replace(/\$([^$]+)\$/g, '<span class="pg-math-inline">$1</span>');

    const renderMd = (raw) => {
      const lines = raw.split(/\r?\n/);
      const html = [];
      let inList = false;
      let i = 0;

      const closeList = () => {
        if (inList) { html.push('</ul>'); inList = false; }
      };

      while (i < lines.length) {
        const line = lines[i];
        const safe = escapeHtml(line);

        if (safe.startsWith('$$') && safe.endsWith('$$') && safe.length > 4) {
          closeList();
          html.push(`<div class="pg-math-block">${safe.slice(2, -2).trim()}</div>`);
          i++; continue;
        }
        if (/^&gt; \[!(TIP|NOTE|WARNING)\]/i.test(safe)) {
          closeList();
          const kind = RegExp.$1.toUpperCase();
          const body = [];
          i++;
          while (i < lines.length && lines[i].startsWith('>')) {
            body.push(formatInline(escapeHtml(lines[i].replace(/^>\s?/, ''))));
            i++;
          }
          html.push(`<div class="pg-alert ${kind.toLowerCase()}"><b>${kind}</b><p>${body.join(' ')}</p></div>`);
          continue;
        }
        if (safe.startsWith('## ')) {
          closeList();
          html.push(`<h4>${formatInline(safe.slice(3))}</h4>`);
        } else if (safe.startsWith('# ')) {
          closeList();
          html.push(`<h3>${formatInline(safe.slice(2))}</h3>`);
        } else if (safe.startsWith('- ')) {
          if (!inList) { html.push('<ul>'); inList = true; }
          html.push(`<li>${formatInline(safe.slice(2))}</li>`);
        } else if (safe.trim() === '') {
          closeList();
        } else {
          closeList();
          html.push(`<p>${formatInline(safe)}</p>`);
        }
        i++;
      }
      closeList();
      return html.join('');
    };

    const sync = () => {
      const val = input.value;
      out.innerHTML = renderMd(val);
      if (counter) {
        counter.textContent = langVi ? `${val.length} ký tự` : `${val.length} chars`;
      }
    };

    chips.forEach((chip) => {
      chip.addEventListener('click', () => {
        chips.forEach((c) => c.classList.toggle('active', c === chip));
        input.value = PRESETS[chip.dataset.pgPreset] || '';
        sync();
        out.classList.remove('pg-flash');
        void out.offsetWidth;
        out.classList.add('pg-flash');
      });
    });

    input.addEventListener('input', () => {
      chips.forEach((c) => c.classList.remove('active'));
      sync();
    });

    input.value = PRESETS.heading;
    sync();
  }

  /* ── Lightbox toàn màn hình cho bộ sưu tập ảnh ─────────── */
  const lb = document.getElementById('lightbox');
  const triggers = [...document.querySelectorAll('.gallery [data-lb-index]')];
  const shortcuts = [...document.querySelectorAll('[data-lb-open]')];

  if (lb && triggers.length) {
    const lbImg = lb.querySelector('.lb-img');
    const lbCap = lb.querySelector('.lb-caption');
    const lbCount = lb.querySelector('.lb-count');
    const btnPrev = lb.querySelector('.lb-prev');
    const btnNext = lb.querySelector('.lb-next');
    const btnClose = lb.querySelector('.lb-close');
    const btnZoom = lb.querySelector('.lb-zoom');
    const stage = lb.querySelector('.lb-stage');

    // Lấy URL đã được Vite rewrite từ thẻ <img> sẵn có trong cùng thẻ .g-card
    const resolveItemSrcs = (el) => {
      const darkImg = el.querySelector('img.shot-dark') || el.querySelector('img');
      const lightImg = el.querySelector('img.shot-light');
      return {
        src: darkImg?.getAttribute('src') || '',
        srcLight: lightImg?.getAttribute('src') || '',
      };
    };

    const items = triggers.map((el) => ({
      ...resolveItemSrcs(el),
      alt: el.dataset.lbAlt || '',
      caption: el.dataset.lbCaption || '',
    }));

    let current = 0;
    let zoomed = false;
    let lastFocus = null;
    let closeTimer = 0;
    const zoomLabel = btnZoom?.textContent || (langVi ? 'Phóng to' : 'Zoom');
    const unzoomLabel = langVi ? 'Thu nhỏ' : 'Reset zoom';

    const setZoomUI = (on) => {
      zoomed = on;
      stage.classList.toggle('is-zoomed', on);
      if (btnZoom) btnZoom.textContent = on ? unzoomLabel : zoomLabel;
      if (!on) lbImg.style.transformOrigin = '50% 50%';
    };

    const show = (index) => {
      current = (index + items.length) % items.length;
      const item = items[current];
      const useLight = light && item.srcLight;
      lbImg.src = useLight ? item.srcLight : item.src;
      lbImg.alt = item.alt;
      lbCap.textContent = item.caption;
      lbCount.textContent = `${current + 1} / ${items.length}`;
      setZoomUI(false);
    };

    const open = (index) => {
      clearTimeout(closeTimer);
      lastFocus = document.activeElement;
      show(index);
      lb.hidden = false;
      requestAnimationFrame(() => lb.classList.add('open'));
      document.body.style.overflow = 'hidden';
      btnClose?.focus();
    };

    const close = () => {
      lb.classList.remove('open');
      document.body.style.overflow = '';
      clearTimeout(closeTimer);
      closeTimer = setTimeout(() => {
        lb.hidden = true;
        lastFocus?.focus?.();
      }, 220);
    };

    const toggleZoom = (e) => {
      const next = !zoomed;
      if (next && typeof e?.clientX === 'number') {
        const r = lbImg.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) {
          const px = Math.max(0, Math.min(100, ((e.clientX - r.left) / r.width) * 100));
          const py = Math.max(0, Math.min(100, ((e.clientY - r.top) / r.height) * 100));
          lbImg.style.transformOrigin = `${px}% ${py}%`;
        }
      }
      setZoomUI(next);
    };

    triggers.forEach((el, i) => {
      el.addEventListener('click', () => open(i));
    });
    shortcuts.forEach((el) => {
      el.addEventListener('click', () => {
        const target = el.dataset.lbOpen === 'workspace'
          ? (light ? 1 : 0)
          : Number(el.dataset.lbOpen);
        if (Number.isFinite(target)) open(target);
      });
    });

    btnPrev?.addEventListener('click', () => show(current - 1));
    btnNext?.addEventListener('click', () => show(current + 1));
    btnClose?.addEventListener('click', close);
    btnZoom?.addEventListener('click', () => toggleZoom());
    lbImg?.addEventListener('click', toggleZoom);
    lb.addEventListener('click', (e) => {
      if (e.target === lb || e.target === stage) close();
    });

    addEventListener('keydown', (e) => {
      if (lb.hidden) return;
      if (e.key === 'Escape') close();
      if (e.key === 'ArrowLeft') show(current - 1);
      if (e.key === 'ArrowRight') show(current + 1);
    });
  }
}