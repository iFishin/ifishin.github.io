/* 观鱼 · 立体水院 —— 景深与交互层
 *
 * 这一层不动鱼缸的行为逻辑，只做三件事：
 *   1. 给每条手绘鱼分配一个「水深」，用缩放 / 透明度 / 层级 / 视差把它放进空间里；
 *   2. 把鼠标、滚轮、按键翻译成水面上的事件（涟漪、拨水、探深浅、潜入）；
 *   3. 把主题与四时同步给 Three.js 水体。
 *
 * 关键约束：不能旋转或变换 .water-body / #tank 容器。
 * tank.js 用 waterBody.getBoundingClientRect() 算命中坐标，容器一变形，
 * 点鱼、撸鱼、拖鱼就会全部偏移。视差因此只作用在各条鱼和 WebGL 相机上。
 */
(function () {
    'use strict';

    var G = (window.__GUANYU = window.__GUANYU || {});
    var tank = document.getElementById('tank');
    var water = document.querySelector('.water-body');
    if (!tank || !water) return;

    var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var depths = new WeakMap();
    var pointer = { x: 0, y: 0 };      // -1..1，鼠标相对画心中心
    var smooth = { x: 0, y: 0 };
    var lastMove = null;
    var lastWaveAt = 0;
    var strength = 1;
    var diving = false;
    var toastTimer = null;

    function W() { return (G.world3d && G.world3d.ready) ? G.world3d : null; }

    function depthOf(fish) {
        if (!depths.has(fish)) {
            depths.set(fish, { d: Math.random(), phase: Math.random() * 6.283 });
        }
        return depths.get(fish);
    }

    function toast(msg) {
        var el = document.getElementById('feedback-toast');
        if (!el) {
            // tank.js 里有同名函数，但作用域不对外；这里复用它的 DOM 与视觉约定
            el = document.createElement('div');
            el.id = 'feedback-toast';
            document.body.appendChild(el);
        }
        el.textContent = msg;
        el.style.opacity = '1';
        clearTimeout(toastTimer);
        toastTimer = setTimeout(function () { el.style.opacity = '0'; }, 1500);
    }

    /* ---------- 1. 鱼的水深 ---------- */
    function tick() {
        requestAnimationFrame(tick);
        var t = performance.now() * 0.001;
        var list = (typeof fishes !== 'undefined' && fishes) || [];

        smooth.x += (pointer.x - smooth.x) * 0.06;
        smooth.y += (pointer.y - smooth.y) * 0.06;

        for (var i = 0; i < list.length; i++) {
            var f = list[i], el = f.element;
            if (!el) continue;
            var info = depthOf(f);
            // 缓慢地在水里前后漂，景深不是钉死的
            var d = Math.max(0, Math.min(1, info.d + Math.sin(t * 0.21 + info.phase) * 0.075));
            el.style.setProperty('--dz', (0.87 + d * 0.30).toFixed(3));
            el.style.setProperty('--dpx', ((-smooth.x) * (d - 0.5) * 24 * strength).toFixed(1) + 'px');
            el.style.setProperty('--dpy', ((-smooth.y) * (d - 0.5) * 15 * strength).toFixed(1) + 'px');
            el.style.zIndex = String(10 + Math.round(d * 80));
            // 放生动画自带 opacity 曲线，别用行内样式压掉它
            if (!el.classList.contains('releasing')) {
                el.style.opacity = (0.74 + d * 0.26).toFixed(2);
            }
        }

        var w = W();
        if (w) w.setPointer(smooth.x, smooth.y);
    }
    requestAnimationFrame(tick);

    /* ---------- 2. 把屏幕坐标换成 0..1 的水面坐标 ---------- */
    function uvOf(e) {
        var r = water.getBoundingClientRect();
        return {
            x: Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)),
            y: Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)),
            px: e.clientX - r.left,
            py: e.clientY - r.top,
            w: r.width,
            h: r.height
        };
    }

    /* 疾划拨水：把附近的鱼轻轻推开，力道顺着划动方向 */
    function pushFish(u, dx, dy) {
        var list = (typeof fishes !== 'undefined' && fishes) || [];
        for (var i = 0; i < list.length; i++) {
            var f = list[i];
            var ox = (f.x / 100 - u.x) * 100 * (u.w / u.h);
            var oy = f.y / 100 - u.y;
            var dist = Math.sqrt(ox * ox + oy * oy) * 100;
            if (dist > 16) continue;
            var k = (1 - dist / 16) * 0.9;
            f.vx += dx * 0.016 * k;
            f.vy += dy * 0.016 * k;
            f.targetVx += dx * 0.010 * k;
            f.targetVy += dy * 0.010 * k;
        }
    }

    tank.addEventListener('mousemove', function (e) {
        var u = uvOf(e);
        pointer.x = (u.x - 0.5) * 2;
        pointer.y = (0.5 - u.y) * 2;   // WebGL 的 y 朝上

        var now = performance.now();
        if (!reduced && lastMove && (e.buttons & 1) === 0) {
            var dt = Math.max(8, now - lastMove.t);
            var dx = u.px - lastMove.px, dy = u.py - lastMove.py;
            var speed = Math.hypot(dx, dy) / dt * 1000;   // px/s
            if (speed > 780 && now - lastWaveAt > 170) {
                lastWaveAt = now;
                var w = W();
                if (w) w.ripple(u.x, u.y, Math.min(0.85, 0.35 + speed / 4000));
                pushFish(u, dx, dy);
            }
        }
        lastMove = { t: now, px: u.px, py: u.py };
    }, { passive: true });

    tank.addEventListener('mouseleave', function () {
        pointer.x = 0;
        pointer.y = 0;
        lastMove = null;
    });

    /* 点水面投食、点鱼看档案、双击鱼跃——都顺手在水面留一圈波 */
    tank.addEventListener('click', function (e) {
        var w = W();
        if (!w) return;
        var u = uvOf(e);
        w.ripple(u.x, u.y, 1);
        if (typeof nudgeFishToFood === 'function') {
            setTimeout(function () { w.ripple(u.x, u.y, 0.4); }, 90);
        }
    }, true);

    tank.addEventListener('dblclick', function (e) {
        var w = W(); if (!w) return;
        var u = uvOf(e);
        w.ripple(u.x, u.y, 1.3);
    }, true);

    /* 滚轮探深浅：加大景深与视差，也把水里光调亮一点 */
    tank.addEventListener('wheel', function (e) {
        e.preventDefault();
        strength = Math.max(0.35, Math.min(1.6, strength - e.deltaY * 0.0009));
        var w = W();
        if (w) w.setStrength(strength);
        toast('水之深浅 · ' + Math.round(strength * 100) + '%');
    }, { passive: false });

    /* ---------- 3. 潜入 / 出水 ---------- */
    var diveBtn = document.getElementById('diveBtn');

    function toggleDive(announce) {
        diving = !diving;
        document.body.classList.toggle('is-diving', diving);
        var w = W();
        if (w) w.setDive(diving);
        if (diveBtn) {
            var lab = document.getElementById('diveLabel');
            if (lab) lab.textContent = diving ? '出水' : '潜入';
            diveBtn.setAttribute('aria-pressed', diving ? 'true' : 'false');
        }
        if (announce) toast(diving ? '潜入水下 · 光沉下去' : '浮出水面');
    }

    if (diveBtn) diveBtn.addEventListener('click', function () { toggleDive(true); });

    // ?dive=1 可以直接分享「水下的那一眼」，也方便从别处带进来
    if (/[?&]dive=1/.test(location.search)) {
        setTimeout(function () { if (!diving) toggleDive(false); }, 900);
    }

    document.addEventListener('keydown', function (e) {
        if (e.metaKey || e.ctrlKey || e.altKey) return;
        var t = e.target;
        if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
        if (e.key.toLowerCase() === 'd') { e.preventDefault(); toggleDive(true); }
    });

    /* ---------- 4. 主题与四时同步给水体 ---------- */
    function syncPalette() {
        var w = W();
        if (!w || !w.setPalette) return;
        w.setPalette(document.body.classList.contains('theme-night'), G.season || 'spring');
    }

    window.addEventListener('DOMContentLoaded', syncPalette);
    setTimeout(syncPalette, 300);
    setTimeout(syncPalette, 1400);
    if (window.MutationObserver) {
        new MutationObserver(syncPalette).observe(document.body, {
            attributes: true, attributeFilter: ['class']
        });
    }

    /* WebGL 挂了就把新交互的入口收起来，别留一个按不动的按钮 */
    setTimeout(function () {
        if (document.body.dataset.webgl === 'off') {
            document.body.classList.add('no-webgl');
            if (diveBtn) diveBtn.disabled = true;
        }
    }, 800);
})();
