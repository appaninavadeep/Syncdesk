import { useEffect, useRef } from "react";

const VERT = "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";

const INK_FRAG = [
  "#extension GL_OES_standard_derivatives : enable",
  "precision highp float;",
  "uniform vec2 uRes;",
  "uniform float uDpr;",
  "uniform vec3 uPts[48];",
  "uniform int uCount;",
  "uniform float uTime;",
  "uniform vec3 uInk;",
  "uniform float uAlpha;",
  "float field(vec2 q){",
  "  float f=0.;",
  "  for(int i=0;i<48;i++){",
  "    if(i>=uCount)break;",
  "    vec3 b=uPts[i];",
  "    vec2 d=q-b.xy;",
  "    float k=clamp(1.-dot(d,d)/(4.*b.z*b.z+.001),0.,1.);",
  "    f+=2.35*k*k*k;",
  "  }",
  "  return f;",
  "}",
  "void main(){",
  "  vec2 q=vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y)/uDpr;",
  "  float f=field(q);",
  "  float w=fwidth(f)*1.2+0.02;",
  "  float a=smoothstep(1.-w,1.+w,f)*uAlpha;",
  "  vec3 irid=0.55+0.45*cos(6.2832*(f*0.24+q.x*0.0018-q.y*0.0012+uTime*0.16+vec3(0.,0.33,0.67)));",
  "  float edge=1.-smoothstep(1.,2.3,f);",
  "  vec3 col=mix(uInk,irid,0.35+0.65*edge);",
  "  gl_FragColor=vec4(col*a,a);",
  "}"
].join("\n");

function initInkGl(canvas) {
  const hide = () => {
    canvas.style.display = "none";
    return null;
  };
  const gl = canvas.getContext("webgl", { premultipliedAlpha: true, alpha: true, antialias: false });
  if (!gl || gl.isContextLost()) return hide();

  gl.getExtension("OES_standard_derivatives");
  const compile = (type, src) => {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    return gl.getShaderParameter(shader, gl.COMPILE_STATUS) ? shader : null;
  };

  const vs = compile(gl.VERTEX_SHADER, VERT);
  const fs = compile(gl.FRAGMENT_SHADER, INK_FRAG);
  if (!vs || !fs) return hide();

  const prog = gl.createProgram();
  if (!prog) return hide();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return hide();

  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, "p");
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

  const uniforms = {};
  const u = (name) => (name in uniforms ? uniforms[name] : (uniforms[name] = gl.getUniformLocation(prog, name)));
  return { gl, u };
}

function getInkRgb(theme, variant) {
  if (theme === "white") return [0.18, 0.24, 0.65];
  if (theme === "black") return variant === "footer" ? [0.85, 0.85, 0.85] : [0.48, 0.48, 0.52];
  return variant === "footer" ? [0.45, 0.58, 1.0] : [0.28, 0.38, 0.96];
}

export default function MoltenInkBackdrop({ theme = "default", variant = "hero" }) {
  const canvasRef = useRef(null);
  const themeRef = useRef(theme);

  useEffect(() => {
    themeRef.current = theme;
  }, [theme]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      canvas.style.display = "none";
      return undefined;
    }

    const onLost = () => {
      canvas.style.display = "none";
    };
    canvas.addEventListener("webglcontextlost", onLost);

    const ctx = initInkGl(canvas);
    if (!ctx) return undefined;

    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    let width = 1;
    let height = 1;
    const size = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const r = parent.getBoundingClientRect();
      width = Math.max(1, Math.round(r.width));
      height = Math.max(1, Math.round(r.height));
      const pw = Math.round(width * dpr);
      const ph = Math.round(height * dpr);
      if (canvas.width !== pw || canvas.height !== ph) {
        canvas.width = pw;
        canvas.height = ph;
      }
    };
    size();

    const ro = new ResizeObserver(size);
    if (canvas.parentElement) ro.observe(canvas.parentElement);

    const trail = [];
    let px = -9999;
    let py = -9999;
    let lastPx = -9999;
    let lastPy = -9999;

    const onMove = (e) => {
      px = e.clientX;
      py = e.clientY;
    };
    window.addEventListener("pointermove", onMove, { passive: true });

    const pts = new Float32Array(48 * 3);
    let rafId = 0;

    const frame = (ms) => {
      rafId = window.requestAnimationFrame(frame);
      const parent = canvas.parentElement;
      if (!parent) return;
      const r = parent.getBoundingClientRect();
      if (r.bottom < -60 || r.top > window.innerHeight + 60) return;

      const t = ms * 0.001;
      const lx = px - r.left;
      const ly = py - r.top;

      if (lx > 0 && ly > 0 && lx < width && ly < height) {
        const d = Math.hypot(px - lastPx, py - lastPy);
        if (d > 10) {
          const speed = Math.min(1, d / 55);
          const steps = lastPx < -1000 ? 1 : Math.min(5, Math.ceil(d / 22));
          for (let i = 1; i <= steps; i++) {
            const f = i / steps;
            trail.push({
              x: lastPx < -1000 ? lx : lx - (px - lastPx) * (1 - f),
              y: lastPy < -1000 ? ly : ly - (py - lastPy) * (1 - f),
              r: (variant === "footer" ? 26 : 22) + speed * 14,
              born: t,
              hold: 0.45
            });
            if (trail.length > 36) trail.shift();
          }
          lastPx = px;
          lastPy = py;
        }
      }

      // Ambient drifting liquid metaballs inspired by Molten Ink
      const blobs = [
        {
          x: width * (0.28 + 0.14 * Math.sin(t * 0.55)),
          y: height * (0.34 + 0.12 * Math.cos(t * 0.42)),
          r: variant === "footer" ? 38 : 44
        },
        {
          x: width * (0.72 + 0.12 * Math.cos(t * 0.48)),
          y: height * (0.58 + 0.14 * Math.sin(t * 0.62)),
          r: variant === "footer" ? 32 : 36
        },
        {
          x: width * (0.48 + 0.18 * Math.sin(t * 0.36 + 1.4)),
          y: height * (0.52 + 0.1 * Math.cos(t * 0.52)),
          r: 26
        }
      ];

      for (let i = trail.length - 1; i >= 0; i--) {
        const b = trail[i];
        const age = t - b.born;
        if (age > b.hold + 0.35) {
          trail.splice(i, 1);
          continue;
        }
        const k = age < b.hold ? 1 : Math.max(0, 1 - Math.pow((age - b.hold) / 0.35, 2));
        if (blobs.length < 48) {
          blobs.push({ x: b.x, y: b.y + (1 - k) * 16, r: b.r * Math.sqrt(k) });
        }
      }

      const { gl, u } = ctx;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      pts.fill(0);
      const count = Math.min(48, blobs.length);
      for (let i = 0; i < count; i++) {
        pts[i * 3] = blobs[i].x;
        pts[i * 3 + 1] = blobs[i].y;
        pts[i * 3 + 2] = blobs[i].r;
      }
      const rgb = getInkRgb(themeRef.current, variant);
      gl.uniform2f(u("uRes"), canvas.width, canvas.height);
      gl.uniform1f(u("uDpr"), dpr);
      gl.uniform3fv(u("uPts"), pts);
      gl.uniform1i(u("uCount"), count);
      gl.uniform1f(u("uTime"), t);
      gl.uniform3f(u("uInk"), rgb[0], rgb[1], rgb[2]);
      gl.uniform1f(u("uAlpha"), variant === "footer" ? 0.24 : 0.19);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    rafId = window.requestAnimationFrame(frame);

    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("webglcontextlost", onLost);
    };
  }, [variant]);

  return <canvas ref={canvasRef} className="molten-ink-canvas" aria-hidden="true" />;
}
