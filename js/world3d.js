/* 观鱼 · 立体水院 —— Three.js 水体层
 *
 * 分工：这一层只画「水」，不画鱼。
 * 鱼仍是原来那套手绘 SVG（js/fish.js），带着毛笔滤镜与摆尾动画，
 * 浮在 canvas 上方。行为逻辑、命中判定、拖拽抚摸一概不动。
 *
 * 场景是真正分层的 3D：远景水色 → 体积光 → 浮游微粒 → 莲叶 → 水面波纹，
 * 相机随鼠标平移，各层因此产生真实的视差；涟漪以 shader 里的环形波前扩散。
 *
 * 没有构建链：three 以本地 ESM 引入，WebGL 不可用时整体降级为 CSS 水体。
 */
import * as THREE from '../vendor/three.module.min.js';

const G = (window.__GUANYU = window.__GUANYU || {});

const host = document.querySelector('.water-body');
const canvas = document.getElementById('world3d');

if (!host || !canvas) {
    G.world3d = { ready: false };
} else {
    boot();
}

function boot() {
    let renderer;
    try {
        renderer = new THREE.WebGLRenderer({
            canvas,
            alpha: true,
            antialias: true,
            powerPreference: 'low-power'
        });
    } catch (err) {
        console.warn('[观鱼] WebGL 不可用，回退到平面水体', err);
        document.body.dataset.webgl = 'off';
        G.world3d = { ready: false };
        return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setClearColor(0x000000, 0);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, 2.15, 0.1, 100);
    const BASE_Z = 14;
    camera.position.set(0, 0, BASE_Z);
    camera.lookAt(0, 0, 0);

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const clock = new THREE.Clock();
    let elapsed = 0;

    /* ---------- 共享 uniform：涟漪最多同时 8 圈 ---------- */
    const ripples = [];
    for (let i = 0; i < 8; i++) ripples.push(new THREE.Vector4(0, 0, -99, 0));
    let rippleCursor = 0;

    const shared = {
        uTime:     { value: 0 },
        uAspect:   { value: 2.15 },
        uRipples:  { value: ripples },
        uDive:     { value: 0 },
        uDark:     { value: 0 },
        uStrength: { value: 1 }
    };

    const RIPPLE_GLSL = /* glsl */`
        uniform vec4  uRipples[8];
        uniform float uAspect;
        uniform float uTime;

        float rippleField(vec2 uv, out vec2 distortion) {
            distortion = vec2(0.0);
            float glow = 0.0;
            for (int i = 0; i < 8; i++) {
                vec4 r = uRipples[i];
                float age = uTime - r.z;
                if (r.w <= 0.0 || age < 0.0 || age > 3.2) continue;
                vec2 d2 = (uv - r.xy) * vec2(uAspect, 1.0);
                float d = length(d2);
                float radius = age * 0.26;
                float band = exp(-pow((d - radius) * 20.0, 2.0));
                float decay = exp(-age * 1.25) * r.w;
                glow += band * decay;
                distortion += normalize(uv - r.xy + vec2(0.0001)) * band * decay * 0.010;
            }
            return glow;
        }
    `;

    /* ---------- 远景：水色纵深 + 焦散 ---------- */
    const bgUniforms = {
        ...shared,
        uShallow: { value: new THREE.Vector3(0.930, 0.938, 0.918) },
        uDeep:    { value: new THREE.Vector3(0.775, 0.818, 0.795) },
        uTint:    { value: new THREE.Vector3(0.36, 0.47, 0.42) }
    };

    const bgMat = new THREE.ShaderMaterial({
        uniforms: bgUniforms,
        depthWrite: false,
        vertexShader: /* glsl */`
            varying vec2 vUv;
            void main() {
                vUv = uv;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
        `,
        fragmentShader: /* glsl */`
            precision highp float;
            varying vec2 vUv;
            ${RIPPLE_GLSL}
            uniform vec3  uShallow;
            uniform vec3  uDeep;
            uniform vec3  uTint;
            uniform float uDive;
            uniform float uDark;
            uniform float uStrength;

            /* 细密的水纹网络：三组互相错位的正弦，只取脊线。
               早先那版经典的迭代焦散会糊成一团团大白斑，把鱼整个盖掉——
               水墨要的是「几笔」，不是一池子光斑。 */
            float caustic(vec2 p, float t) {
                vec2 q = p * 2.2;
                float v = 0.0;
                v += sin(q.x * 1.7 + t * 0.9 + sin(q.y * 0.8 + t * 0.42));
                v += sin(q.y * 1.9 - t * 0.7 + sin(q.x * 0.9 - t * 0.34));
                v += sin((q.x + q.y) * 1.25 + t * 0.5);
                return 1.0 - smoothstep(0.0, 0.40, abs(v));
            }

            void main() {
                vec2 distortion;
                float glow = rippleField(vUv, distortion);
                vec2 uv = vUv + distortion;

                /* 上浅下深：把"一池水"立起来 */
                float depth = pow(vUv.y, 1.15);
                vec3 col = mix(uDeep, uShallow, depth);

                /* 几团极淡的水色晕染，避免纯色渐变像背景板 */
                float blot = sin(uv.x * 5.2 + uTime * 0.06) * cos(uv.y * 3.4 - uTime * 0.05);
                col = mix(col, uTint, 0.035 + blot * 0.018);

                /* 焦散集中在上半部，像光透过水面打下来 */
                float ca = caustic(uv * vec2(uAspect, 1.0) * 2.6, uTime * 0.30);
                float caMask = smoothstep(0.05, 0.95, vUv.y) * (0.050 + uDive * 0.040);
                col += vec3(1.0, 0.99, 0.94) * ca * caMask * uStrength * (1.0 - uDark * 0.55);

                /* 涟漪亮环 */
                col += vec3(1.0, 0.99, 0.95) * glow * 0.16 * uStrength;

                /* 潜到水下：整体压暗一档，光会更显得是「从上面漏下来的」 */
                col *= 1.0 - uDive * 0.13;

                /* 池底暗角 */
                float vig = smoothstep(0.0, 0.32, vUv.x) * smoothstep(1.0, 0.68, vUv.x)
                          * smoothstep(0.0, 0.22, vUv.y);
                col *= 0.94 + vig * 0.06;

                gl_FragColor = vec4(col, 1.0);
            }
        `
    });

    /* ---------- 通用：按相机距离把平面撑满视锥 ---------- */
    const unitPlane = new THREE.PlaneGeometry(1, 1);
    const layers = [];

    function addPlane(material, z, cover = 1.55) {
        const mesh = new THREE.Mesh(unitPlane, material);
        mesh.position.z = z;
        mesh.userData = { z, cover };
        scene.add(mesh);
        layers.push(mesh);
        return mesh;
    }

    const bg = addPlane(bgMat, -6, 1.7);

    /* ---------- 体积光：三道斜插进水里的软光柱 ---------- */
    const shaftMat = new THREE.ShaderMaterial({
        uniforms: { ...shared, uSeed: { value: 0 } },
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        depthTest: false,
        vertexShader: /* glsl */`
            varying vec2 vUv;
            void main() {
                vUv = uv;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
        `,
        fragmentShader: /* glsl */`
            precision highp float;
            varying vec2 vUv;
            uniform float uTime;
            uniform float uSeed;
            uniform float uDive;
            uniform float uDark;
            uniform float uStrength;
            void main() {
                float x = vUv.x + sin(uTime * 0.11 + uSeed) * 0.05;
                float edge = smoothstep(0.0, 0.46, x) * smoothstep(1.0, 0.54, x);
                float fade = smoothstep(0.0, 0.55, vUv.y) * smoothstep(1.0, 0.30, vUv.y);
                float flick = 0.78 + 0.22 * sin(uTime * 0.55 + uSeed * 3.0 + vUv.y * 2.0);
                float a = edge * fade * flick * (0.060 + uDive * 0.045 + uDark * 0.02) * uStrength;
                gl_FragColor = vec4(vec3(1.0, 0.985, 0.90), a);
            }
        `
    });

    const shafts = [];
    [-2.6, 0.2, 3.0].forEach((x, i) => {
        const m = shaftMat.clone();
        m.uniforms = THREE.UniformsUtils.clone(shaftMat.uniforms);
        // 共享时间与涟漪引用，但每道光柱有自己的种子
        m.uniforms.uTime = shared.uTime;
        m.uniforms.uDive = shared.uDive;
        m.uniforms.uDark = shared.uDark;
        m.uniforms.uStrength = shared.uStrength;
        m.uniforms.uSeed = { value: i * 2.1 };
        const mesh = new THREE.Mesh(unitPlane, m);
        mesh.position.set(x, 0.4, -3.5 - i * 0.6);
        mesh.rotation.z = -0.20 + i * 0.06;
        mesh.userData = { z: mesh.position.z, cover: 0.34, isShaft: true };
        scene.add(mesh);
        layers.push(mesh);
        shafts.push(mesh);
    });

    /* ---------- 浮游微粒：带 z 深度的 Points，视差全靠它们显形 ---------- */
    const PARTICLE_COUNT = reduced ? 60 : 150;
    const pGeo = new THREE.BufferGeometry();
    const pPos = new Float32Array(PARTICLE_COUNT * 3);
    const pSize = new Float32Array(PARTICLE_COUNT);
    const pPhase = new Float32Array(PARTICLE_COUNT);
    for (let i = 0; i < PARTICLE_COUNT; i++) {
        pPos[i * 3]     = (Math.random() - 0.5) * 26;
        pPos[i * 3 + 1] = (Math.random() - 0.5) * 12;
        pPos[i * 3 + 2] = -5 + Math.random() * 7;
        pSize[i]  = 0.7 + Math.random() * 2.0;
        pPhase[i] = Math.random();
    }
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    pGeo.setAttribute('aSize', new THREE.BufferAttribute(pSize, 1));
    pGeo.setAttribute('aPhase', new THREE.BufferAttribute(pPhase, 1));

    const pMat = new THREE.ShaderMaterial({
        uniforms: {
            ...shared,
            uScale: { value: 400 }
        },
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        depthTest: false,
        vertexShader: /* glsl */`
            attribute float aSize;
            attribute float aPhase;
            varying float vAlpha;
            uniform float uTime;
            uniform float uScale;
            uniform float uDive;
            uniform float uStrength;
            void main() {
                vec3 p = position;
                float rise = mod(uTime * (0.055 + aPhase * 0.075) + aPhase * 12.0, 12.0);
                p.y = mod(p.y + rise + 6.0, 12.0) - 6.0;
                p.x += sin(uTime * 0.28 + aPhase * 6.2831) * 0.22;
                vec4 mv = modelViewMatrix * vec4(p, 1.0);
                gl_Position = projectionMatrix * mv;
                gl_PointSize = aSize * (uScale / max(1.0, -mv.z)) * (1.0 + uDive * 0.25);
                vAlpha = (0.16 + 0.30 * aPhase) * uStrength * (0.55 + uDive * 0.35);
            }
        `,
        fragmentShader: /* glsl */`
            precision highp float;
            varying float vAlpha;
            uniform float uDark;
            void main() {
                float d = length(gl_PointCoord - vec2(0.5));
                float a = smoothstep(0.5, 0.02, d) * vAlpha * (1.0 + uDark * 0.9);
                gl_FragColor = vec4(vec3(1.0, 0.99, 0.94), a);
            }
        `
    });
    const particles = new THREE.Points(pGeo, pMat);
    scene.add(particles);

    /* ---------- 莲叶：canvas 画一枚带缺口的叶，比几何体更像手绘 ---------- */
    function leafTexture() {
        const c = document.createElement('canvas');
        c.width = c.height = 256;
        const x = c.getContext('2d');
        const g = x.createRadialGradient(112, 100, 12, 128, 128, 122);
        g.addColorStop(0, 'rgba(78,116,86,0.95)');
        g.addColorStop(0.65, 'rgba(56,96,72,0.90)');
        g.addColorStop(1, 'rgba(36,72,56,0.72)');
        x.beginPath();
        x.arc(128, 128, 118, 0.05, Math.PI * 2 - 0.05);
        x.lineTo(128, 128);
        x.closePath();
        x.fillStyle = g;
        x.fill();
        x.strokeStyle = 'rgba(52,84,64,0.30)';
        x.lineWidth = 1.1;
        x.stroke();
        // 放射叶脉
        x.strokeStyle = 'rgba(48,78,60,0.22)';
        x.lineWidth = 1;
        for (let i = 0; i < 15; i++) {
            const a = 0.2 + (i / 14) * (Math.PI * 2 - 0.4);
            x.beginPath();
            x.moveTo(128, 128);
            x.quadraticCurveTo(
                128 + Math.cos(a) * 60, 128 + Math.sin(a) * 60,
                128 + Math.cos(a) * 108, 128 + Math.sin(a) * 108
            );
            x.stroke();
        }
        const t = new THREE.CanvasTexture(c);
        t.colorSpace = THREE.SRGBColorSpace;
        return t;
    }

    const leafTex = leafTexture();
    const leaves = [];
    // 莲叶贴着水面：位置靠上、尺寸收小，才不会读成悬在半空的圆片
    [[-3.9, 3.45, 0.50], [1.9, 3.85, 0.40], [5.6, 3.25, 0.32]].forEach((p, i) => {
        const mat = new THREE.MeshBasicMaterial({
            map: leafTex, transparent: true, opacity: 0.60 - i * 0.06,
            depthWrite: false, side: THREE.DoubleSide
        });
        const mesh = new THREE.Mesh(new THREE.CircleGeometry(1, 48), mat);
        mesh.position.set(p[0], p[1], p[2]);
        // 从岸上斜看水面，圆叶应当被压成扁椭圆；正圆会读成悬空的贴纸
        const r = p[2] * 2.3;
        mesh.scale.set(r, r * 0.44, 1);
        mesh.rotation.z = (Math.random() - 0.5) * 0.22;
        mesh.userData = { baseY: p[1], phase: i * 1.7, baseOpacity: mat.opacity };
        scene.add(mesh);
        leaves.push(mesh);
    });

    /* ---------- 水面：只画波前与一道天光 ---------- */
    const surfMat = new THREE.ShaderMaterial({
        uniforms: shared,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        vertexShader: /* glsl */`
            varying vec2 vUv;
            void main() {
                vUv = uv;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
        `,
        fragmentShader: /* glsl */`
            precision highp float;
            varying vec2 vUv;
            ${RIPPLE_GLSL}
            uniform float uDive;
            uniform float uDark;
            uniform float uStrength;
            void main() {
                vec2 distortion;
                float glow = rippleField(vUv, distortion);
                float sheen = smoothstep(0.90, 1.0, vUv.y) * (0.10 + uDark * 0.05);
                float band = sin((vUv.x + vUv.y * 0.3) * 16.0 + uTime * 0.5) * 0.5 + 0.5;
                sheen *= 0.7 + band * 0.3;
                float a = clamp(glow * 0.42 * uStrength + sheen * (1.0 - uDive * 0.7), 0.0, 0.65);
                gl_FragColor = vec4(vec3(1.0, 0.995, 0.96), a);
            }
        `
    });
    const surface = addPlane(surfMat, 3.2, 1.7);

    /* ---------- 尺寸 ---------- */
    function resize() {
        const w = Math.max(1, host.clientWidth);
        const h = Math.max(1, host.clientHeight);
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        shared.uAspect.value = camera.aspect;
        // 点精灵按透视缩放：系数给大了会变成一团团散景白斑，
        // 浮游微粒应该只是「看得见但看不清」的尘
        pMat.uniforms.uScale.value = h * renderer.getPixelRatio() * 0.13;

        layers.forEach(mesh => {
            const d = BASE_Z - mesh.userData.z;
            const vh = 2 * d * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
            const cover = mesh.userData.cover;
            if (mesh.userData.isShaft) {
                mesh.scale.set(vh * camera.aspect * 0.12, vh * cover * 3.0, 1);
            } else {
                mesh.scale.set(vh * camera.aspect * cover, vh * cover, 1);
            }
        });
    }

    const ro = new ResizeObserver(resize);
    ro.observe(host);
    resize();

    /* ---------- 状态 ---------- */
    let pointer = { x: 0, y: 0 };
    let target = { x: 0, y: 0 };
    let diveTarget = 0;
    let darkTarget = 0;
    let strengthTarget = 1;
    let running = true;

    const api = {
        ready: true,

        /** x,y 用 0..1 的屏幕坐标（左上角为原点），strength 0..1 */
        ripple(x, y, strength = 1) {
            const r = ripples[rippleCursor];
            r.set(THREE.MathUtils.clamp(x, 0, 1), THREE.MathUtils.clamp(1 - y, 0, 1), elapsed, strength);
            rippleCursor = (rippleCursor + 1) % ripples.length;
        },

        /** nx,ny 为 -1..1 */
        setPointer(nx, ny) { target.x = nx; target.y = ny; },

        setDive(on) { diveTarget = on ? 1 : 0; },

        setDark(on) { darkTarget = on ? 1 : 0; },

        setStrength(v) { strengthTarget = THREE.MathUtils.clamp(v, 0.3, 1.6); },

        setPalette(dark, season) {
            const palettes = {
                light: {
                    shallow: [0.930, 0.938, 0.918],
                    deep:    [0.775, 0.818, 0.795],
                    tint:    [0.36, 0.47, 0.42]
                },
                dark: {
                    shallow: [0.145, 0.160, 0.150],
                    deep:    [0.070, 0.085, 0.080],
                    tint:    [0.10, 0.17, 0.18]
                }
            };
            const p = palettes[dark ? 'dark' : 'light'];
            // 四季只在色相上轻轻拧一下，不动明度
            const shift = { spring: [0.010, 0.004, -0.008], summer: [-0.006, 0.010, -0.004],
                            autumn: [0.014, -0.006, -0.016], winter: [-0.010, -0.004, 0.014] }[season] || [0, 0, 0];
            bgUniforms.uShallow.value.set(p.shallow[0] + shift[0], p.shallow[1] + shift[1], p.shallow[2] + shift[2]);
            bgUniforms.uDeep.value.set(p.deep[0] + shift[0], p.deep[1] + shift[1], p.deep[2] + shift[2]);
            bgUniforms.uTint.value.set(p.tint[0], p.tint[1], p.tint[2]);
            api.setDark(dark);
        },

        setPaused(v) { running = !v; }
    };
    G.world3d = api;

    /* ---------- 主循环 ---------- */
    function frame() {
        requestAnimationFrame(frame);
        if (!running || document.hidden) return;

        const dt = Math.min(clock.getDelta(), 0.05);
        if (!reduced) elapsed += dt;
        shared.uTime.value = elapsed;

        const lerp = reduced ? 0.12 : 0.045;
        pointer.x += (target.x - pointer.x) * lerp;
        pointer.y += (target.y - pointer.y) * lerp;
        shared.uDive.value += (diveTarget - shared.uDive.value) * 0.035;
        shared.uDark.value += (darkTarget - shared.uDark.value) * 0.045;
        shared.uStrength.value += (strengthTarget - shared.uStrength.value) * 0.05;

        // 相机横移 + 微微俯仰：分层平面因此产生真实视差
        const dive = shared.uDive.value;
        const cz = BASE_Z - dive * 3.4;
        camera.position.x += (pointer.x * 0.95 - camera.position.x) * 0.05;
        camera.position.y += (pointer.y * 0.55 - dive * 0.9 - camera.position.y) * 0.05;
        camera.position.z += (cz - camera.position.z) * 0.035;
        camera.lookAt(0, -dive * 0.25, 0);

        if (!reduced) {
            leaves.forEach((leaf, i) => {
                const u = leaf.userData;
                leaf.position.y = u.baseY + Math.sin(elapsed * 0.42 + u.phase) * 0.10;
                leaf.rotation.z += Math.sin(elapsed * 0.23 + u.phase) * 0.00035;
                // 沉下去以后莲叶该退成水面上的几片暗影，而不是还浮在眼前
                leaf.material.opacity = u.baseOpacity * (1 - dive * 0.82);
            });
        }

        renderer.render(scene, camera);
    }
    frame();

    /* 首帧确认 WebGL 真的画出来了 */
    document.body.dataset.webgl = 'on';
}
