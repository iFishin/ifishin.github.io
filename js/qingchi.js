/* 观鱼 · 青池绘本 —— 池塘布景层
 *
 * 这一层只负责「让池塘里长满东西」：池底草丘、卵石、水草、蝌蚪、
 * 荷叶、睡莲、浮萍、气泡、前景大叶、蜻蜓。全部是 SVG / 圆角 div，
 * 百分比定位，不参与命中（pointer-events: none 写在 CSS 里）。
 *
 * 鱼、点击投食、涟漪、猫、四时一律不动。随机数用固定种子，
 * 保证每次打开构图一致，截图与真机看到的是同一池水。
 */

/* ==========================================================================
   0. 页面背景：画心之外的那张纸
   --------------------------------------------------------------------------
   之前页面只有一层渐变加大三团模糊光斑，四边空得像没画完。
   这里铺一层固定的远景：天上几朵云、地上两层草坡、两角各一丛圆头叶，
   草坡上再散些嫩芽和小花。全部走 CSS 变量，夜色换色不用改结构。
   ========================================================================== */
(function pageBackdrop() {
    if (document.querySelector('.qc-bg')) return;

    let seed = 70415;
    const rnd = () => {
        seed = (seed * 1664525 + 1013904223) % 4294967296;
        return seed / 4294967296;
    };
    const range = (a, b) => a + rnd() * (b - a);

    /* 一朵圆滚滚的云：三个圆 + 一条圆角底座，叠成一个轮廓。
       中间那个圆要明显高出一截，不然缩到一百多像素宽就读成一颗药丸 */
    const cloud = `
        <svg viewBox="0 0 220 120" preserveAspectRatio="xMidYMid meet">
            <g class="qc-cloud-fill">
                <rect x="30" y="76" width="160" height="34" rx="17"/>
                <circle cx="64" cy="70" r="32"/>
                <circle cx="108" cy="52" r="44"/>
                <circle cx="156" cy="72" r="30"/>
            </g>
        </svg>`;

    /* 圆头叶：叶基在原点，朝上长。同一片叶子转三个角度就是一丛 */
    const leafD = 'M0,0 C-74,-48 -84,-148 -36,-230 Q0,-294 36,-230 C84,-148 74,-48 0,0 Z';
    const leaf = (cls, rot) => `
        <g transform="rotate(${rot})">
            <path class="${cls}" d="${leafD}"/>
            <path class="qc-leaf-vein" d="M0,-10 Q-6,-140 0,-266"/>
            <path class="qc-leaf-vein" d="M0,-96 Q-30,-128 -46,-166 M0,-150 Q30,-182 44,-220"/>
        </g>`;
    const cluster = (rots) => `
        <svg viewBox="0 0 320 300" preserveAspectRatio="xMidYMax meet">
            <g transform="translate(96,300)">
                ${rots.map((r, i) => leaf(i % 2 ? 'qc-leaf-2' : 'qc-leaf-1', r)).join('')}
            </g>
        </svg>`;

    const sprout = `<svg viewBox="0 0 28 28">
        <path class="qc-m-stem" d="M14,26 V12" fill="none" stroke-width="2.2" stroke-linecap="round"/>
        <path class="qc-m-a" d="M14,14 C14,8 9,5 4,6 C4,11 8,14 14,14 Z"/>
        <path class="qc-m-b" d="M14,17 C14,11 19,8 24,9 C24,14 20,17 14,17 Z"/>
    </svg>`;
    const flower = `<svg viewBox="0 0 28 28">
        <g class="qc-m-petal">
            <circle cx="14" cy="7" r="5"/><circle cx="21" cy="12" r="5"/><circle cx="19" cy="20" r="5"/>
            <circle cx="9" cy="20" r="5"/><circle cx="7" cy="12" r="5"/>
        </g>
        <circle class="qc-m-core" cx="14" cy="14" r="4"/>
    </svg>`;

    /* 草坡上的点缀：只撒在下三分之一，中段留给画心和船坞；
       右边那 18% 让开，猫坐在那儿，花长到猫脸上就乱了 */
    let motifs = '';
    for (let i = 0; i < 26; i++) {
        const kind = i % 3 === 2 ? flower : (i % 3 === 1 ? sprout : 'dot');
        const s = kind === 'dot' ? range(7, 13) : range(22, 36);
        const html = kind === 'dot' ? '' : (kind === flower ? flower : sprout);
        motifs += `<div class="qc-motif${kind === 'dot' ? ' qc-motif-dot' : ''}"
            style="left:${range(2, 80).toFixed(1)}%;bottom:${range(3, 26).toFixed(1)}%;width:${s.toFixed(0)}px;height:${s.toFixed(0)}px;animation-delay:${(-rnd() * 9).toFixed(1)}s"
            >${html}</div>`;
    }

    const bg = document.createElement('div');
    bg.className = 'qc-bg';
    bg.setAttribute('aria-hidden', 'true');
    bg.innerHTML = `
        <div class="qc-bg-cloud qc-c1">${cloud}</div>
        <div class="qc-bg-cloud qc-c2">${cloud}</div>
        <svg class="qc-bg-hills" viewBox="0 0 1440 320" preserveAspectRatio="none">
            <path class="qc-hill-far" d="M0,150 C160,92 300,172 480,132 C660,94 800,182 980,142 C1160,104 1320,172 1440,132 L1440,320 L0,320 Z"/>
            <path class="qc-hill-near" d="M0,224 C180,174 340,246 540,210 C740,174 900,250 1100,210 C1260,180 1380,230 1440,210 L1440,320 L0,320 Z"/>
            <path class="qc-hill-edge" d="M0,224 C180,174 340,246 540,210 C740,174 900,250 1100,210 C1260,180 1380,230 1440,210"/>
        </svg>
        <div class="qc-bg-leaves qc-bl">${cluster([-34, -6, 26])}</div>
        <div class="qc-bg-leaves qc-br">${cluster([34, 6, -26])}</div>
        <div class="qc-bg-motifs">${motifs}</div>`;

    document.body.insertBefore(bg, document.body.firstChild);
})();

(function () {
    const host = document.querySelector('.water-body');
    if (!host) return;

    let seed = 20261108;
    const rnd = () => {
        seed = (seed * 1664525 + 1013904223) % 4294967296;
        return seed / 4294967296;
    };
    const range = (a, b) => a + rnd() * (b - a);
    let uid = 0;

    function layer(cls, html) {
        const el = document.createElement('div');
        el.className = 'pond-scenery ' + cls;
        el.setAttribute('aria-hidden', 'true');
        if (html) el.innerHTML = html;
        host.appendChild(el);
        return el;
    }

    function put(parent, cls, css, html, extra) {
        const el = document.createElement('div');
        el.className = cls + (extra ? ' ' + extra : '');
        el.style.cssText = css;
        if (html) el.innerHTML = html;
        parent.appendChild(el);
        return el;
    }

    const back = layer('pond-back');
    const front = layer('pond-front');

    /* ---------- 1. 柔光斑 ---------- */
    [[8, 10, 210, 150, '0s'], [64, 4, 260, 180, '-4s'],
     [30, 40, 180, 130, '-9s'], [78, 52, 160, 120, '-13s']].forEach(p => {
        put(back, 'pond-glow',
            `left:${p[0]}%;top:${p[1]}%;width:${p[2]}px;height:${p[3]}px;animation-delay:${p[4]};animation-duration:${14 + rnd() * 8}s`);
    });

    /* ---------- 2. 池底草丘 ---------- */
    put(back, 'pond-hill', '', `
        <svg viewBox="0 0 1000 200" preserveAspectRatio="none" style="width:100%;height:100%;display:block">
            <path d="M0,118 C120,78 220,142 340,108 C470,76 560,134 690,100 C820,70 920,126 1000,94 L1000,200 L0,200 Z"
                  fill="#93C99F" opacity=".52"/>
            <path d="M0,156 C140,126 250,174 390,148 C520,128 640,170 780,140 C880,122 950,160 1000,144 L1000,200 L0,200 Z"
                  fill="#6CAE83" opacity=".62"/>
            <path d="M0,156 C140,126 250,174 390,148 C520,128 640,170 780,140 C880,122 950,160 1000,144"
                  fill="none" stroke="rgba(255,255,240,.42)" stroke-width="3"/>
        </svg>`);

    /* ---------- 3. 鹅卵石 ---------- */
    const stones = [
        [3, 1, 46, 24], [11, 3, 30, 17], [20, 0, 56, 28], [31, 4, 34, 19],
        [41, 1, 62, 30], [53, 3, 27, 16], [62, 0, 48, 25], [72, 4, 38, 20],
        [82, 1, 58, 27], [92, 3, 34, 18]
    ];
    stones.forEach(s => {
        put(back, 'pond-stone',
            `left:${s[0]}%;bottom:${s[1]}%;width:${s[2]}px;height:${s[3]}px;transform:rotate(${range(-12, 12).toFixed(1)}deg)`);
    });

    /* ---------- 4. 水草：宽圆叶 ---------- */
    function weed(seedNo, colors) {
        const blades = 4;
        let paths = '';
        for (let i = 0; i < blades; i++) {
            const x = 60 + (i - (blades - 1) / 2) * 19;
            const h = 112 + ((seedNo * 29 + i * 41) % 70);
            const bend = (i % 2 ? 1 : -1) * (12 + ((seedNo + i * 13) % 18));
            const top = 200 - h;
            const c = colors[i % colors.length];
            /* 圆头宽叶：顶部用 Q 收成一个圆弧，不要禾苗那种尖 */
            paths += `<path d="M ${x - 13},200
                        C ${x - 20 + bend * .25},${200 - h * .42} ${x - 15 + bend},${top + 30} ${x + bend - 7},${top + 10}
                        Q ${x + bend},${top - 8} ${x + bend + 11},${top + 14}
                        C ${x + 19 + bend * .3},${200 - h * .38} ${x + 17},${200 - h * .18} ${x + 13},200 Z"
                       fill="${c}" stroke="rgba(34,88,54,.38)" stroke-width="2.8" stroke-linejoin="round"/>`;
            paths += `<path d="M ${x},198 Q ${x + bend * .55},${200 - h * .52} ${x + bend},${top + 12}"
                       stroke="rgba(255,255,238,.48)" stroke-width="1.8" fill="none" stroke-linecap="round"/>`;
        }
        return `<svg viewBox="0 0 120 200" preserveAspectRatio="xMidYMax meet">${paths}</svg>`;
    }

    const weedColors = [
        ['#6BB384', '#57A271', '#7CC08E', '#4C956B'],
        ['#8AC791', '#6BB282', '#549B72', '#7FBE89'],
        ['#5AA876', '#74BB86', '#47906A', '#82C28E']
    ];
    [[2, 30, 0], [13, 24, 1], [24, 34, 2], [38, 26, 0], [52, 32, 1],
     [65, 24, 2], [78, 33, 0], [90, 26, 1]].forEach((w, i) => {
        put(back, 'pond-weed',
            `left:${w[0]}%;bottom:-3%;width:${range(58, 86).toFixed(0)}px;height:${w[1]}%;animation-delay:${(-i * .8).toFixed(1)}s;animation-duration:${(5.4 + rnd() * 3).toFixed(1)}s;opacity:${range(.78, .98).toFixed(2)}`,
            weed(i + 3, weedColors[w[2]]),
            i >= 6 ? 'qc-extra' : '');
    });

    /* ---------- 5. 小蝌蚪 ---------- */
    const tadpole = `<svg viewBox="0 0 44 26">
        <path d="M14,13 Q24,3 40,9 Q31,13 40,19 Q24,23 14,13 Z" fill="#4A7259" opacity=".85"/>
        <ellipse cx="13" cy="13" rx="10" ry="8" fill="#3E6349"/>
        <circle cx="10" cy="10" r="2.4" fill="rgba(255,255,240,.8)"/>
    </svg>`;
    [[12, 68, '0s'], [55, 76, '-4s'], [78, 58, '-7.5s']].forEach(t => {
        put(back, 'pond-tadpole',
            `left:${t[0]}%;top:${t[1]}%;animation-delay:${t[2]};animation-duration:${(10 + rnd() * 5).toFixed(1)}s`,
            tadpole);
    });

    /* ---------- 6. 荷叶 ---------- */
    function lily(c1, c2) {
        const id = 'qc-lily-' + (++uid);
        /* 一枚完整的圆叶，只在左上留一道小缺口。
           之前用「圆心 → 圆周两点 → 圆心」画，两端点没落在同一圆上，
           SVG 的 A 命令会自己找圆心，结果裂成了两瓣蝴蝶。 */
        /* 缺口只留一道 15° 的窄缝；开太大就会读成「被切掉一块的披萨」 */
        const leafD = 'M60,60 L60,10 A50,50 0 1 1 47.1,11.7 Z';
        let veins = '';
        for (let i = 0; i < 11; i++) {
            const a = (i / 10) * Math.PI * 1.82 + 0.1;
            const x = 60 + Math.cos(a) * 48;
            const y = 60 + Math.sin(a) * 48;
            veins += `<path d="M60,60 Q ${60 + Math.cos(a) * 26},${60 + Math.sin(a) * 26} ${x},${y}"
                       stroke="rgba(255,255,236,.36)" stroke-width="1.4" fill="none" stroke-linecap="round"/>`;
        }
        const rot = (rnd() * 56 - 28).toFixed(1);
        return `<svg viewBox="0 0 120 120">
            <defs>
                <radialGradient id="${id}" cx="34%" cy="26%">
                    <stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/>
                </radialGradient>
                <clipPath id="${id}-clip"><path d="${leafD}"/></clipPath>
            </defs>
            <g transform="rotate(${rot} 60 60)">
                <path d="${leafD}" fill="url(#${id})"
                      stroke="rgba(36,92,56,.40)" stroke-width="2.6" stroke-linejoin="round"/>
                <g clip-path="url(#${id}-clip)">
                    ${veins}
                    <ellipse cx="42" cy="34" rx="19" ry="9" transform="rotate(-26 42 34)" fill="rgba(255,255,238,.24)"/>
                </g>
            </g>
        </svg>`;
    }

    const lilyPairs = [['#C6E4AB', '#79BC86'], ['#B0DAA0', '#6BAE7C'],
                       ['#D3E9B4', '#8CC492'], ['#ACD69C', '#69AE7E']];
    /* 高低错落，别排成一条花边 */
    [[2, 9, 112, 0], [16, 2, 80, 1], [31, 17, 92, 2], [51, 4, 126, 0],
     [68, 21, 84, 3], [85, 8, 104, 1],
     /* 两片远处的小叶，沉一点、淡一点，把池心那块空补上 */
     [42, 36, 58, 2], [62, 42, 52, 0]].forEach((l, i) => {
        put(front, 'pond-lily',
            `left:${l[0]}%;top:${l[1]}%;width:${l[2]}px;height:${(l[2] * .82).toFixed(0)}px;animation-delay:${(-i * 1.1).toFixed(1)}s;animation-duration:${(6.2 + rnd() * 3).toFixed(1)}s`,
            lily(lilyPairs[l[3]][0], lilyPairs[l[3]][1]),
            (i >= 4 ? 'qc-extra' : '') + (i >= 6 ? ' qc-far' : ''));
    });

    /* ---------- 6.5 铜钱草：把中段两侧填起来 ---------- */
    function coinCluster(seedNo) {
        const leaf = (cx, cy, r, c) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${c}"
            stroke="rgba(40,96,60,.32)" stroke-width="2.2"/>
            <path d="M${cx},${cy} L${cx},${cy - r * .8} M${cx},${cy} L${cx + r * .7},${cy + r * .5} M${cx},${cy} L${cx - r * .7},${cy + r * .5}"
                  stroke="rgba(255,255,236,.40)" stroke-width="1.3" fill="none" stroke-linecap="round"/>
            <ellipse cx="${cx - r * .3}" cy="${cy - r * .38}" rx="${r * .42}" ry="${r * .2}"
                     fill="rgba(255,255,238,.26)"/>`;
        const cols = seedNo % 2
            ? ['#8FC98C', '#6BAE7C', '#A6D79C']
            : ['#A3D39A', '#79B986', '#8DC68C'];
        return `<svg viewBox="0 0 140 130">
            <path d="M70,128 Q58,86 38,52 M70,128 Q80,82 100,42 M70,128 Q68,78 68,26"
                  stroke="#5C9E73" stroke-width="3.4" fill="none" stroke-linecap="round"/>
            ${leaf(38, 46, 20, cols[0])}
            ${leaf(100, 38, 24, cols[1])}
            ${leaf(68, 22, 18, cols[2])}
        </svg>`;
    }
    [[4, 6, 150, 27, 0], [18, 2, 116, 20, 1], [36, 4, 104, 17, 0],
     [62, 3, 112, 19, 1], [76, 6, 146, 26, 0], [89, 2, 122, 22, 1]].forEach((c, i) => {
        put(back, 'pond-coin',
            `left:${c[0]}%;bottom:${c[1]}%;width:${c[2]}px;height:${c[3]}%;animation-delay:${(-i * 1.3).toFixed(1)}s;animation-duration:${(7 + rnd() * 3).toFixed(1)}s;opacity:${range(.82, .96).toFixed(2)}`,
            coinCluster(i + 1), i >= 4 ? 'qc-extra' : '');
    });

    /* 中段飘着的小光点，别让池心空成一张纸 */
    for (let i = 0; i < 14; i++) {
        const s = range(3, 7);
        put(back, 'pond-mote',
            `left:${range(10, 90).toFixed(1)}%;top:${range(30, 76).toFixed(1)}%;width:${s.toFixed(0)}px;height:${s.toFixed(0)}px;animation-delay:${(-rnd() * 8).toFixed(1)}s`,
            '');
    }

    /* ---------- 7. 睡莲 ---------- */
    function flower() {
        let petals = '';
        for (let i = 0; i < 8; i++) {
            petals += `<ellipse cx="50" cy="27" rx="10" ry="19"
                        transform="rotate(${i * 45} 50 50)"
                        fill="${i % 2 ? '#FFF7F0' : '#FFE9E0'}"
                        stroke="rgba(214,150,140,.32)" stroke-width="1.2"/>`;
        }
        return `<svg viewBox="0 0 100 100">${petals}
            <circle cx="50" cy="50" r="11" fill="#F7C96B" stroke="#E5A64C" stroke-width="2"/>
            <circle cx="46" cy="46" r="3.4" fill="rgba(255,255,235,.85)"/>
        </svg>`;
    }
    [[15, 2, 46, '-1s'], [70, 6, 40, '-4s']].forEach(f => {
        put(front, 'pond-flower',
            `left:${f[0]}%;top:${f[1]}%;width:${f[2]}px;height:${f[2]}px;animation-delay:${f[3]}`,
            flower());
    });

    /* ---------- 8. 浮萍 ---------- */
    for (let i = 0; i < 12; i++) {
        const s = range(7, 15);
        put(front, 'pond-duckweed',
            `left:${range(4, 94).toFixed(1)}%;top:${range(3, 24).toFixed(1)}%;width:${s.toFixed(0)}px;height:${(s * .78).toFixed(0)}px;animation-delay:${(-rnd() * 12).toFixed(1)}s;animation-duration:${(10 + rnd() * 8).toFixed(1)}s`,
            '', i >= 7 ? 'qc-extra' : '');
    }

    /* ---------- 9. 气泡 ---------- */
    for (let i = 0; i < 10; i++) {
        const s = range(6, 15);
        put(front, 'pond-bubble',
            `left:${range(8, 92).toFixed(1)}%;bottom:${range(2, 20).toFixed(1)}%;width:${s.toFixed(0)}px;height:${s.toFixed(0)}px;animation-delay:${(-rnd() * 9).toFixed(1)}s;animation-duration:${(7 + rnd() * 6).toFixed(1)}s`,
            '', i >= 6 ? 'qc-extra' : '');
    }

    /* ---------- 10. 前景大叶与蜻蜓 ---------- */
    /* 前景大叶也要圆头：尖顶会读成竹叶/粽子叶，和整池的圆润不搭 */
    const reed = `<svg viewBox="0 0 180 300">
        <path d="M90,300 C16,252 6,152 54,70 Q90,6 126,70 C174,152 164,252 90,300 Z"
              fill="#5DA77B" stroke="rgba(34,88,54,.40)" stroke-width="3" stroke-linejoin="round"/>
        <path d="M90,292 Q80,180 90,54" stroke="rgba(238,255,224,.46)" stroke-width="3" fill="none" stroke-linecap="round"/>
        <path d="M90,214 Q56,182 40,158 M90,174 Q124,144 140,120 M90,242 Q122,218 138,196"
              stroke="rgba(238,255,224,.28)" stroke-width="2" fill="none" stroke-linecap="round"/>
    </svg>`;
    [[130, 44], [140, 48]].forEach((r, i) => {
        put(front, 'pond-reed ' + (i ? 'right' : 'left'),
            `width:${r[0]}px;height:${r[1]}%;animation-delay:${(-i * 2.4).toFixed(1)}s;animation-duration:${(8 + i).toFixed(0)}s`,
            reed);
    });

    /* 试过一只小蜻蜓，缩到这个尺寸只像水面上一粒绿点，索性不画。
       布景的可爱交给荷叶、睡莲、铜钱草和蝌蚪，不加认不出的小东西。 */

    /* 绘本版配一只雪白的猫更柔和；用户自己在菜单里选过毛色就不覆盖 */
    try {
        if (!localStorage.getItem('guanyu-cat-coat') && typeof setCatCoat === 'function') {
            setCatCoat('snow');
        }
    } catch (e) { /* 隐私模式下 localStorage 不可用，忽略 */ }
})();
