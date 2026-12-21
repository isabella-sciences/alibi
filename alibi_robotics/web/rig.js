// Original parametric tooling, dimensions in mm. X and Z are MuJoCo slide axes.
// The jaws, fasteners and stage are visual geometry, never fed into the solver.
function tooling() {
  const solid = [],
    edges = [],
    dots = [],
    ghost = [],
    tau = 2 * Math.PI;
  const plus = (a, b) => a.map((v, i) => v + b[i]),
    sub = (a, b) => a.map((v, i) => v - b[i]);
  const times = (v, s) => v.map((x) => x * s),
    dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
  const unit = (v) => times(v, 1 / Math.max(0.0001, Math.hypot(...v)));
  const cross = ([x, y, z], [a, b, c]) => [
    y * c - z * b,
    z * a - x * c,
    x * b - y * a,
  ];
  const mix = (a, b, k) => plus(times(a, 1 - k), times(b, k));
  let moving = 0,
    part = 0,
    seed = 513;
  const rand = () => (seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296;
  const steel = 0x92918a,
    ink = 0x242422,
    black = 0x111110,
    alu = 0xc9c9c2,
    gray = 0x51514d,
    orange = 0xff5a14;
  function face(ps, color, ns = null, wire = true) {
    const norm = unit(cross(sub(ps[1], ps[0]), sub(ps[2], ps[0])));
    const attr = [
      (color >> 16) / 255,
      ((color >> 8) & 255) / 255,
      (color & 255) / 255,
      moving,
      part,
    ];
    const v = (p, n = norm) => [...p, ...n, ...attr];
    for (let j = 1; j < ps.length - 1; j++) {
      const [a, b, c] = [ps[0], ps[j], ps[j + 1]];
      for (const k of [0, j, j + 1]) solid.push(...v(ps[k], ns ? ns[k] : norm));
      const area = Math.hypot(...cross(sub(b, a), sub(c, a))) / 2;
      const count = Math.min(4500, Math.round(area * (moving ? 2.6 : 0.7)));
      for (let i = 0; i < count; i++) {
        let x = rand(),
          y = rand();
        if (x + y > 1) {
          x = 1 - x;
          y = 1 - y;
        }
        dots.push(
          ...v(plus(a, plus(times(sub(b, a), x), times(sub(c, a), y)))),
        );
      }
    }
    if (wire)
      for (let i = 0; i < ps.length; i++) {
        const segment = [...v(ps[i]), ...v(ps[(i + 1) % ps.length])];
        edges.push(...segment);
        if (
          moving &&
          (part === 2 ||
            (part === 1 &&
              Math.hypot(...sub(ps[i], ps[(i + 1) % ps.length])) > 6))
        )
          ghost.push(...segment);
      }
  }
  function box(x, y, z, w, d, h, c, b = 0.3, angle = 0) {
    b = Math.min(w / 3, d / 3, h / 3, b);
    const ring = (k, t) => {
      const u = w * 0.5 - k,
        v = d * 0.5 - k,
        f = Math.max(0.001, b - k * 0.55);
      return [
        [-u + f, -v],
        [u - f, -v],
        [u, -v + f],
        [u, v - f],
        [u - f, v],
        [-u + f, v],
        [-u, v - f],
        [-u, -v + f],
      ].map(([a, l]) => [
        x + Math.cos(angle) * a - Math.sin(angle) * l,
        y + Math.cos(angle) * l + Math.sin(angle) * a,
        z + t,
      ]);
    };
    const rs = [
      ring(b, -h / 2),
      ring(0, b - h / 2),
      ring(0, h / 2 - b),
      ring(b, h / 2),
    ];
    for (let j = 0; j < 3; j++)
      for (let i = 0; i < 8; i++) {
        let n = (i + 1) % 8;
        face(
          [rs[j][i], rs[j][n], rs[j + 1][n], rs[j + 1][i]],
          c,
          null,
          j === 1,
        );
      }
    face(rs[3], c);
    face(rs[0].reverse(), c);
  }
  function tube(a, b, r, c, n = 16, r2 = r) {
    const dir = unit(sub(b, a)),
      u = unit(cross(dir, Math.abs(dir[2]) < 0.99 ? [0, 0, 1] : [1, 0, 0])),
      v = cross(dir, u);
    const normal = Array.from({ length: n }, (_, i) =>
      plus(
        times(u, Math.cos((i * tau) / n)),
        times(v, Math.sin((i * tau) / n)),
      ),
    );
    const p = normal.map((k) => plus(a, times(k, r))),
      q = normal.map((k) => plus(b, times(k, r2)));
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      face(
        [p[i], p[j], q[j], q[i]],
        c,
        n > 8 ? [normal[i], normal[j], normal[j], normal[i]] : null,
        i % 2 === 0,
      );
    }
    face(q, c);
    face(p.reverse(), c);
  }
  const cyl = (x, y, z, r, h, c, n = 16) =>
    tube([x, y, z], [x, y, z + h], r, c, n);
  function bolt(x, y, z, s = 1) {
    cyl(x, y, z, 3.1 * s, 0.35, black);
    cyl(x, y, z + 0.35, 2.45 * s, 0.36, steel);
    cyl(x, y, z + 0.71, 2.1 * s, 0.08, ink);
    cyl(x, y, z + 0.79, 1.16 * s, 0.08, black, 6);
  }
  function hub(x, y, z, r) {
    for (const [w, depth, c] of [
      [1, 1, black],
      [0.84, 1.6, steel],
      [0.68, 2, ink],
      [0.35, 2.2, black],
    ])
      tube([x, y, z], [x, y - depth, z], r * w, c, w === 0.35 ? 6 : 20);
  }
  // Index table, two split dies, carriage rails and witness marks.
  box(0, 0, -43, 300, 200, 9, 0x1d2732, 1);
  for (let i = -7; i <= 7; i++)
    box(20 * i, 0, -38.43, 1.3, 195, 0.12, black, 0.02);
  for (let i = -4; i <= 4; i++)
    box(0, 20 * i, -38.42, 300, 0.24, 0.12, gray, 0.02);
  box(0, 0, -35.1, 175, 72, 6.2, 0x3b4652, 1);
  box(0, 0, -32.2, 19.9, 60, 0.4, black, 0.06);
  for (const s of [-1, 1]) {
    part = 3;
    box(45 * s, 0, -16, 70, 60, 32, 0x526171, 1.05);
    box(45 * s, 0, -3.6, 70.25, 60.25, 5.4, 0x778391, 0.48);
    box(45 * s, 0, -7.1, 70.1, 60.1, 0.6, black, 0.1);
    box(45 * s, 0, -25.6, 70.15, 60.15, 1.2, ink, 0.13);
    box(17 * s, 0, -0.26, 14, 59.4, 0.52, 0xa2adb7, 0.23);
    box(24.5 * s, 0, 0.01, 0.6, 59.2, 0.12, ink, 0.03);
    for (const j of [-1, 1]) {
      for (const x of [31, 70]) bolt(x * s, j * 21, 0, 1.18);
      for (const x of [16, 55]) hub(x * s, -30, -16, 4);
    }
    box(s * 36, -30.25, -16, 20, 0.6, 7, ink, 0.4);
    for (let k = 0; k < 9; k++)
      box(
        s * 36 - 8 + k * 2,
        -30.63,
        -16,
        k % 3 ? 0.44 : 1,
        0.18,
        k % 3 ? 3.4 : 4.7,
        alu,
        0.04,
      );
    for (let j = 0; j < 18; j++)
      box(
        s * (27 + j * 2.4),
        -27,
        0.03,
        0.29,
        j % 5 === 0 ? 4 : 1.9,
        0.12,
        0xd2dce4,
        0.03,
      );
    for (let j = 0; j < 5; j++)
      box(s * (36 + j * 5.5), 15, 0.08, 2.8, 7, 0.18, 0x27313d, 0.04, -0.38);
  }
  moving = 1;
  part = 2;
  box(0, 0, 23, 16, 18, 46, orange, 0.85);
  for (let j = 0; j < 3; j++)
    box(0, 0, 30 + j * 1.6, 16.4, 18.4, 0.74, 0xa52a08, 0.14);
  box(0, 0, 43, 17.4, 19.5, 4.6, 0xff7626, 0.46);
  box(-5, -9.06, 20, 0.54, 0.16, 10, 0xffab6b, 0.04);
  box(-3.5, -9.06, 23, 0.54, 0.16, 4, 0xffab6b, 0.04);
  part = 1;
  for (let s of [-1, 1]) {
    // Replaceable gripping pads and linkages.
    box(s * 10, 0, 38, 4, 16, 17, ink, 0.55);
    for (let j = 0; j < 7; j++)
      box(s * 10, -8.1, 32 + j * 1.87, 3.2, 0.32, 0.4, gray, 0.08);
    box(s * 15, 0, 40, 7, 19, 20, steel, 0.9);
    box(s * 17, 0, 48, 10, 19, 6, 0x9daaaf, 0.8);
    box(s * 22, 0, 54, 7.5, 19, 18, 0x94a1b3, 0.85);
    hub(s * 15, -9.5, 37, 2.35);
    hub(s * 22, -9.5, 56, 2.6);
    for (let y of [-7, 7]) {
      tube([s * 21, y, 56], [s * 31, y, 75], 4.6, ink, 10);
      tube([s * 12, y, 47], [s * 22, y, 72], 3.4, gray, 10);
      tube([s * 22, y - 1, 57], [s * 31, y - 1, 76], 1.1, steel, 10);
    }
    box(s * 25.5, 0, 73, 17, 24, 13, 0x333e49, 1.2);
    hub(s * 28, -12, 73, 4.7);
    hub(s * 20, -12, 72, 2.8);
    box(s * 31, 0, 84, 8, 23, 13, steel, 1);
    box(s * 31, -11.7, 84, 4, 0.5, 8, ink, 0.3);
    part = 5;
    let last = [s * 33, 6, 83];
    for (let j = 1; j <= 18; j++) {
      const t = j / 18,
        pt = [
          s * (33 + 18 * Math.sin(t * Math.PI) - 15 * t),
          6 + 4 * t,
          83 + t * 34,
        ];
      tube(last, pt, 1.3, s > 0 ? 0xe6551a : 0x263342, 8);
      last = pt;
    }
    part = 1;
  }
  part = 4;
  box(0, 0, 84, 55, 30, 24, ink, 2);
  box(0, 0, 84, 52, 31, 19, 0x475360, 1.4);
  box(0, -15.6, 84, 34, 1.6, 11, 0x151c24, 0.7);
  for (let i = -10; i <= 10; i += 2)
    box(i, -16.5, 84, 0.6, 0.35, 6, gray, 0.08);
  for (let x of [-21, 21]) for (let z of [79, 89]) hub(x, -15.5, z, 2.5);
  cyl(0, 0, 95, 23, 4, alu, 36);
  cyl(0, 0, 99, 21, 6, ink, 36);
  cyl(0, 0, 102, 21.2, 1, orange, 36);
  cyl(0, 0, 105, 22, 8, steel, 40);
  cyl(0, 0, 113, 25, 4, black, 40);
  cyl(0, 0, 117, 24, 54, 0x9ba5ae, 48);
  for (let i = 0; i < 12; i++)
    cyl(
      21 * Math.sin((i * tau) / 12),
      21 * Math.cos((i * tau) / 12),
      112,
      1.4,
      1.4,
      gray,
      8,
    );
  return [solid, edges, dots, ghost].map((a) => new Float32Array(a));
}

// The shared shader expressions are compiled to WGSL or GLSL ES for the local adapter.
const vertexBody = `
  let pos = coord + vec3f(lens.z*(1.0-tag.x),0.0,0.0) + vec3f(offset.x,0.0,offset.y)*tag.x;
  let eye = vec3f(sin(view.x)*cos(view.y),-cos(view.x)*cos(view.y),sin(view.y));
  let right = vec3f(cos(view.x),sin(view.x),0.0);
  let up = cross(right,eye)*(-1.0);
  let p = pos-vec3f(view.z,0.0,view.w);
  let depth = dot(p,eye);
  let zoom = lens.x / (1.0-depth/490.0);
  let clip = vec4f(dot(p,right)*zoom/lens.y,dot(p,up)*zoom,0.5-depth/620.0,1.0);
  let normal = normalize(norm+vec3f(0.0001));
  let v = normalize(eye-p/490.0);
  let n = normal*sign(dot(normal,v));
  let key = normalize(vec3f(-0.55,-0.6,1.0));
  let r = reflect(-v,n);
  let lit = 0.25 + 0.62*max(dot(n,key),0.0)+0.18*max(n.z,0.0) + 0.09*abs(n.x);
  let softbox = pow(max(0.0, dot(r,normalize(vec3f(-1.0,-0.25,0.85)))),9.0);
  let rim = pow(1.0-abs(dot(n,v)),3.0);
  let strip = pow(max(0.0,1.0-abs(r.x-0.52)),8.0);
  let light = vec3f(0.79,0.9,1.0)*(rim*0.26 + strip*0.25 + softbox*0.48);
  var col = paint*lit + light*(0.35+0.9*paint.g);
  let mode = offset.z;
  if(mode==1.0){
    col=vec3f(0.17,0.46,0.68);
    if(tag.x>0.5){col=vec3f(0.35,0.8,1.0);}
    if(tag.y==2.0){col=vec3f(1.0,0.37,0.09);}
  }
  if(mode==2.0){
    col=vec3f(0.19,0.32,0.49);
    if(tag.y==1.0){col=vec3f(0.04,0.84,0.77);}
    if(tag.y==2.0){col=vec3f(1.0,0.27,0.06);}
    if(tag.y==3.0){col=vec3f(0.31,0.26,0.77);}
    if(tag.y==4.0){col=vec3f(0.4,0.67,1.0);}
    if(tag.y==5.0){col=vec3f(1.0,0.74,0.15);}
  }
  if(mode==3.0){
    let d = clamp(0.48+depth/121.0,0.0,1.0);
    col = mix(vec3f(0.1,0.05,0.24),vec3f(0.04,0.64,0.65),smoothstep(0.0,0.64,d));
    col = mix(col,vec3f(0.94,1.0,0.35),smoothstep(0.52,1.0,d));
  }
  if(mode==4.0){
    col=vec3f(0.31,0.73,0.97)*(0.38+lit);
    if(tag.y==2.0){col=vec3f(1.0,0.4,0.11);}
  }
  if(mode==5.0){col=vec3f(0.1,1.0,0.75);}
  if(mode==6.0){col=vec3f(1.0,0.23,0.36);}
  let tint=vec4f(col,offset.w);
`;
const fragmentBody = `
  var rgb = color.rgb;
  if(style.x==0.0){
    let ground = 1.0-smoothstep(0.0,0.4,abs(world.z));
    let shade = 1.0-smoothstep(0.0,33.0+style.z*0.42,length((world.xy-vec2f(style.y,0.0))*vec2f(1.0,0.8)));
    rgb=rgb*(1.0-0.65*ground*shade);
    if(world.z < -37.8){
      rgb=rgb*(0.27+0.39*smoothstep(35.0,95.0,length(world.xy)));
    }
    if(abs(world.x)<10.2 && world.z<0.0 && style.w<0.5){
      rgb=rgb*(0.29+0.71*smoothstep(-18.0,0.0,world.z));
    }
    let grain = fract(52.982*fract(dot(pixel.xy,vec2f(0.06711,0.00584))));
    rgb=rgb+vec3f((grain-0.5)*0.033);
  }
  let result=vec4f(rgb,color.a);
`;
function renderList(mode, ghost) {
  return [
    [mode === 1 ? 1 : mode === 4 ? 2 : 0, mode],
    ...(ghost ? [[3, ghost]] : []),
  ];
}
function constants(o, kind) {
  const fade = kind >= 5 ? 0.28 : kind === 1 ? 0.48 : 1;
  return new Float32Array([
    o.yaw,
    o.pitch,
    o.cx,
    o.cz,
    2 / o.span,
    o.aspect,
    o.socket || 0,
    0,
    ...(kind >= 5 ? o.ghost : o.pos),
    kind,
    fade,
  ]);
}
async function gpuRenderer(canvas, mesh) {
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw Error("GPU unavailable");
  const device = await adapter.requestDevice();
  const format = navigator.gpu.getPreferredCanvasFormat();
  const mod = device.createShaderModule({
    code: `
  struct Params {view:vec4f,lens:vec4f,offset:vec4f}
  @group(0) @binding(0) var<uniform> settings: Params;
  struct Output {@builtin(position) pos:vec4f,@location(0) color:vec4f,@location(1) world:vec3f,@location(2) style:vec4f}
  @vertex fn vertex(@location(0) coord:vec3f,@location(1) norm:vec3f,@location(2) paint:vec3f,@location(3) tag:vec2f)-> Output{
    let view=settings.view;let lens=settings.lens;let offset=settings.offset;
    ${vertexBody}
    return Output(clip,tint,pos,vec4f(mode,offset.xy,tag.x));
  }
  @fragment fn fragment(in:Output)-> @location(0) vec4f{
    let pixel=in.pos;let color=in.color;let world=in.world;let style=in.style;
    ${fragmentBody}
    return result;
  }`,
  });
  const info = await mod.getCompilationInfo();
  const errors = info.messages.filter((m) => m.type === "error");
  if (errors.length) throw Error(errors.map((m) => m.message).join("\n"));
  const records = mesh.map((arr, i) => {
    const b = device.createBuffer({
      size: arr.byteLength,
      usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(b, 0, arr);
    const u = device.createBuffer({
      size: 48,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    const blend = {
      color: { srcFactor: "src-alpha", dstFactor: "one-minus-src-alpha" },
      alpha: { srcFactor: "one", dstFactor: "one-minus-src-alpha" },
    };
    const pipeline = device.createRenderPipeline({
      layout: "auto",
      vertex: {
        module: mod,
        entryPoint: "vertex",
        buffers: [
          {
            arrayStride: 44,
            attributes: [0, 12, 24, 36].map((offset, j) => ({
              shaderLocation: j,
              offset,
              format: j === 3 ? "float32x2" : "float32x3",
            })),
          },
        ],
      },
      fragment: {
        module: mod,
        entryPoint: "fragment",
        targets: [{ format, blend }],
      },
      primitive: {
        topology: ["triangle-list", "line-list", "point-list", "line-list"][i],
      },
      depthStencil: {
        format: "depth24plus",
        depthWriteEnabled: i !== 3,
        depthCompare: i === 3 ? "always" : "less-equal",
      },
      multisample: { count: 4 },
    });
    const group = device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: { buffer: u } }],
    });
    return { b, u, pipeline, group };
  });
  const ctx = canvas.getContext("webgpu");
  ctx.configure({ device, format, alphaMode: "premultiplied" });
  let depth, color;
  return (o) => {
    const size = [canvas.width, canvas.height];
    if (!depth || depth.width !== size[0] || depth.height !== size[1]) {
      depth?.destroy();
      color?.destroy();
      const make = (format) =>
        device.createTexture({
          size,
          format,
          sampleCount: 4,
          usage: GPUTextureUsage.RENDER_ATTACHMENT,
        });
      depth = make("depth24plus");
      color = make(format);
    }
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginRenderPass({
      colorAttachments: [
        {
          view: color.createView(),
          resolveTarget: ctx.getCurrentTexture().createView(),
          clearValue: [0, 0, 0, 0],
          loadOp: "clear",
          storeOp: "discard",
        },
      ],
      depthStencilAttachment: {
        view: depth.createView(),
        depthClearValue: 1,
        depthLoadOp: "clear",
        depthStoreOp: "discard",
      },
    });
    for (const [i, k] of renderList(o.mode, o.mark)) {
      const { b, u, pipeline, group } = records[i];
      device.queue.writeBuffer(u, 0, constants(o, k));
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, group);
      pass.setVertexBuffer(0, b);
      pass.draw(mesh[i].length / 11);
    }
    pass.end();
    device.queue.submit([encoder.finish()]);
  };
}
function glRenderer(canvas, mesh) {
  const gl = canvas.getContext("webgl2", {
    antialias: true,
    premultipliedAlpha: true,
    preserveDrawingBuffer: true,
  });
  if (!gl) throw Error("WebGL unavailable");
  const compile = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(
      s,
      "#version 300 es\nprecision highp float;\n" +
        src
          .replace(/vec(\d)f/g, "vec$1")
          .replace(/\b(let|var) (\w+)\s*=/g, (s, _, name) => {
            const type = "pos eye right up p normal v n r key light col rgb"
              .split(" ")
              .includes(name)
              ? "vec3"
              : ["clip", "tint", "result"].includes(name)
                ? "vec4"
                : "float";
            return type + " " + name + " =";
          }),
    );
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
      throw Error(gl.getShaderInfoLog(s));
    return s;
  };
  const pg = gl.createProgram();
  gl.attachShader(
    pg,
    compile(
      gl.VERTEX_SHADER,
      `
    layout(location=0) in vec3 coord;layout(location=1) in vec3 norm;
    layout(location=2) in vec3 paint;layout(location=3) in vec2 tag;
    uniform vec4 view,lens,offset;
    out vec4 color,style;out vec3 world;
    void main(){${vertexBody}gl_Position=clip;gl_PointSize=1.65;color=tint;world=pos;style=vec4(mode,offset.xy,tag.x);}`,
    ),
  );
  gl.attachShader(
    pg,
    compile(
      gl.FRAGMENT_SHADER,
      `in vec4 color,style;in vec3 world;out vec4 frag;
    void main(){vec4 pixel=gl_FragCoord;${fragmentBody}frag=result;}`,
    ),
  );
  gl.linkProgram(pg);
  if (!gl.getProgramParameter(pg, gl.LINK_STATUS))
    throw Error(gl.getProgramInfoLog(pg));
  gl.useProgram(pg);
  const bufs = mesh.map((a) => {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, a, gl.STATIC_DRAW);
    for (let i = 0; i < 4; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, i === 3 ? 2 : 3, gl.FLOAT, false, 44, i * 12);
    }
    return vao;
  });
  gl.enable(gl.BLEND);
  gl.blendFuncSeparate(
    gl.SRC_ALPHA,
    gl.ONE_MINUS_SRC_ALPHA,
    gl.ONE,
    gl.ONE_MINUS_SRC_ALPHA,
  );
  return (o) => {
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    for (const [i, k] of renderList(o.mode, o.mark)) {
      if (i === 3) gl.disable(gl.DEPTH_TEST);
      else gl.enable(gl.DEPTH_TEST);
      const c = constants(o, k);
      ["view", "lens", "offset"].forEach((n, j) =>
        gl.uniform4fv(
          gl.getUniformLocation(pg, n),
          c.subarray(j * 4, j * 4 + 4),
        ),
      );
      gl.bindVertexArray(bufs[i]);
      gl.drawArrays(
        [gl.TRIANGLES, gl.LINES, gl.POINTS, gl.LINES][i],
        0,
        mesh[i].length / 11,
      );
    }
  };
}
