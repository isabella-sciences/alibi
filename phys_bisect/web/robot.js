// Shared shader expressions for WebGPU and the WebGL2 capture/fallback path.
// World units are metres. Each rigid link gets the same local transform as its MJCF body.
function initRobots() {
  const pack = JSON.parse(document.getElementById("data").textContent);
  const qs = new URLSearchParams(location.hash.slice(1));
  const item =
    pack.cases?.find((d) => d.id === qs.get("case")) || pack.cases?.[0] || pack;
  if (!item.mechanism || qs.has("signals")) return false;
  setTimeout(
    () =>
      robotPlayer(item, pack.cases, qs).catch((e) => {
        console.warn("3D unavailable, opening signal plots", e.message);
        qs.set("signals", "1");
        location.hash = qs.toString();
        location.reload();
      }),
    0,
  );
  return true;
}
const robotVS = `
  let wp = bone * vec4f(coord,1.0);
  let w = wp.xyz;
  let n = (bone*vec4f(norm,0.0)).xyz;
  let rel = w-cam.xyz;
  let d = dot(rel,dir.xyz);
  let clip = vec4f(dot(rel,right.xyz)*right.w,dot(rel,up.xyz)*up.w,d*0.999-0.046,d);
  let tint = vec4f(paint,bone[3].w);
`;
const robotFS = `
  let mode = cam.w;
  let v = normalize(cam.xyz-world);
  let n = normalize(normal+vec3f(.000001));
  let z = max(0.0,dot(n,v));
  let rim = pow(1.0-z,3.0);
  let key = normalize(vec3f(0.55,-0.27,0.95));
  let k = max(dot(key,n),0.0);
  let f = max(dot(normalize(vec3f(-0.35,0.9,0.6)),n),0.0);
  let top = max(n.z,0.0);
  let reflected = reflect(-v,n);
  let strip = smoothstep(0.90,0.985,dot(reflected,normalize(vec3f(0.4,0.2,1.0))));
  let band = pow(max(0.0,1.0-abs(reflected.y-0.36)),14.0);
  let side = pow(max(0.0,1.0-abs(reflected.x+0.78)),12.0);
  let back = vec3f(.44,.7,1.0)*f*.25;
  let spec = vec3f(.88,.93,1.0)*(strip*.145+band*.091+side*.093+rim*.14);
  let lit = vec3f(.255,.282,.322)+vec3f(.50,.49,.46)*k+vec3f(.16,.165,.18)*top+back;
  var rgb = color.xyz*lit+spec+vec3f(.15,.26,.42)*rim;
  var alpha = 1.0;
  if(mode==0.0 || mode==2.0){
    let dist = length(world.xy-target.xy);
    let close = 1.0-smoothstep(0.0,.17,dist);
    if(mode==2.0){rgb=rgb*.83+vec3f(.22,.036,.009)*close;}
    let fres = pow(max(0.0,dot(reflected,normalize(vec3f(-.45,-.45,.8)))),13.0);
    rgb=rgb+vec3f(.09,.11,.13)*fres;
    if(color.w<0.0){rgb=mix(rgb,vec3f(.055,1.0,.62),.32+.55*rim)+vec3f(.0,.38,.15)*rim;}
    let gap = 1.0-smoothstep(0.0,.042,abs(world.y));
    if(dir.w<0.5 && world.z<.197 && world.x>.30){rgb=rgb*(1.0-.67*gap);}
    if(dir.w<0.5 && color.r>.93 && color.g<.53){rgb=rgb+vec3f(.28,.049,.004);}
    rgb=rgb*(1.0-.18*max(0.0,-n.z));
    if(dir.w<.5 && world.z<.199 && world.x>.315 && world.x<.643){
      let shadow = (1.0-smoothstep(0.0,.106,length(world.xy-target.xy)))*(1.0-smoothstep(.20,.37,target.z));
      rgb=rgb*(1.0-.50*shadow);
    }
  }
  if(mode==1.0){
    rgb=vec3f(.20,.66,.86)*(.5+z*.8)+vec3f(.2,.25,.3)*top;
    if(color.r>color.g+.3){rgb=vec3f(1.0,.42,.07);}
    alpha=.69;
  }
  if(mode==3.0){
    rgb=vec3f(.19,.86,1.0)*(.42+.75*z);
    if(color.r>color.g+.3){rgb=vec3f(1.0,.42,.07);}
  }
  if(mode==4.0){
    rgb=vec3f(1.0,.037,.106);
    alpha=abs(color.w)*.30;
    if(color.w<0.0){rgb=vec3f(.06,1.0,.65);alpha=abs(color.w)*.94;}
  }
  if(mode==5.0){
    let planeX=world.x*select(1.0,1.06417777,dir.w>.5);
    let xy=vec2f(planeX,world.y);
    let uv=xy*10.0;
    let grid=abs(fract(uv+.5)-.5)/max(fwidth(uv),vec2f(.0001));
    let minor=abs(fract(uv*5.0+.5)-.5)/max(fwidth(uv*5.0),vec2f(.0001));
    let hair=1.0-min(min(grid.x,grid.y),1.0);
    let dotgrid=1.0-smoothstep(.45,1.68,length(minor));
    let light = 1.0-smoothstep(.0,2.3,length(world.xyz-target.xyz));
    rgb=vec3f(.047,.061,.082)+vec3f(.068,.093,.118)*light;
    rgb=rgb+vec3f(.095,.12,.158)*hair*.79+vec3f(.043,.06,.08)*dotgrid;
    if(dir.w>.5){
      let edge=abs(abs(world.y)-.47);
      if(edge<.009 || (edge<.04 && fract(planeX*13.0+world.y*14.0)<.46)){
        rgb=vec3f(.87,.50,.075);
      }
      if(abs(world.y)<.002){rgb=vec3f(.61,.71,.78);}
    }else{
      let distance=length(world.xy);
      let ring=1.0-smoothstep(.0,.003,abs(distance-.53));
      rgb=rgb+vec3f(.38,.49,.56)*ring;
      let bounds=max(abs(world.x-.48)-.2,abs(world.y)-.374);
      rgb=rgb*smoothstep(-.015,.086,bounds)*(.23+.77*smoothstep(.10,.24,distance));
    }
    rgb=rgb*(.27+.73*light);
  }
  if(mode==6.0){
    rgb=vec3f(.005,.01,.02);alpha=.12;
  }
  if(mode==7.0){
    rgb=mix(vec3f(.13,.08,.34),vec3f(.03,.72,.66),smoothstep(-.43,.11,dot(target.xyz-world,dir.xyz)));
    rgb=mix(rgb,vec3f(.98,.98,.19),smoothstep(.0,.55,dot(target.xyz-world,dir.xyz)));
  }
  let result=vec4f(rgb,alpha);
`;
// WGSL uses explicit vector splats. GLSL has scalar overloads.
function robotWGSL() {
  const adjust = (s) =>
    s
      .replace(/uv\+\.5/g, "uv+vec2f(.5)")
      .replace(/5\.0\+\.5/g, "5.0+vec2f(.5)")
      .replace(/\)-\.5\)/g, ")-vec2f(.5))");
  return `
  struct P {cam:vec4f,dir:vec4f,right:vec4f,up:vec4f,focus:vec4f}
  @group(0) @binding(0) var<uniform> u:P;
  @group(0) @binding(1) var<storage,read> transforms:array<mat4x4f>;
  struct Out { @builtin(position) pos:vec4f,@location(0) world:vec3f,@location(1) normal:vec3f,@location(2) color:vec4f }
  @vertex fn vs(@location(0) coord:vec3f,@location(1) norm:vec3f,@location(2) paint:vec3f,@location(3) body:f32,@builtin(instance_index) iid:u32)-> Out {
    let cam=u.cam;let dir=u.dir;let right=u.right;let up=u.up;
    let bone=transforms[iid*16u+u32(body)];
    ${robotVS}
    return Out(clip,w,n,tint);
  }
  @fragment fn fs(i:Out)-> @location(0) vec4f {
    let cam=u.cam;let dir=u.dir;let focus=u.focus;
    let world=i.world;let normal=i.normal;let color=i.color;
    ${adjust(robotFS).replace(/target/g, "focus")}
    return result;
  }`;
}
function robotGLSL(s) {
  return s
    .replace(/vec(\d)f/g, "vec$1")
    .replace(/\b(let|var) (\w+)\s*=/g, (_, kw, k) => {
      const t = ["wp", "clip", "tint", "result"].includes(k)
        ? "vec4"
        : [
              "w",
              "n",
              "rel",
              "v",
              "key",
              "reflected",
              "back",
              "spec",
              "lit",
              "rgb",
            ].includes(k)
          ? "vec3"
          : ["xy", "uv", "grid", "minor"].includes(k)
            ? "vec2"
            : "float";
      return t + " " + k + " =";
    });
}
async function inflateBuffer(data) {
  const bytes = Uint8Array.from(atob(data), (x) => x.charCodeAt(0));
  return await new Response(
    new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip")),
  ).arrayBuffer();
}
async function unpack(data) {
  const buf = await inflateBuffer(data);
  const skip = new Uint32Array(buf, 0, 1)[0],
    m = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, skip)));
  const start = skip + 4;
  m.v = new Float32Array(buf, start, m.vertices * 10);
  const idx = start + m.v.byteLength;
  m.f = new Uint32Array(buf, idx, m.indices);
  const g = new Uint32Array(buf, idx + m.indices * 4, m.ghost);
  const wire = new Uint32Array(m.indices * 2);
  for (let i = 0; i < m.indices; i += 3) {
    const [a, b, c] = [m.f[i], m.f[i + 1], m.f[i + 2]];
    wire.set([a, b, b, c, c, a], i * 2);
  }
  m.wire = wire;
  m.g = g;
  const ground = [];
  for (const [x, y] of [
    [-6, -6],
    [6, -6],
    [6, 6],
    [-6, -6],
    [6, 6],
    [-6, 6],
  ]) {
    ground.push(
      x,
      y,
      m.tree.length === 14 ? -x * 0.363970234 : -0.044,
      0,
      0,
      1,
      0,
      0,
      0,
      0,
    );
  }
  m.floor = new Float32Array(ground);
  return m;
}
function batches(m, mode, total, shadows) {
  const list = [[5, "floor", 6, 1, 0]];
  if (shadows) list.push([6, "solid", m.indices, 1, 65]);
  list.push([
    mode === 4 ? 7 : mode,
    mode === 1 ? "wire" : mode === 3 ? "dots" : "solid",
    mode === 1 ? m.wire.length : mode === 3 ? m.surface : m.indices,
    1,
    0,
  ]);
  if (total) list.splice(2, 0, [4, "ghost", m.ghost, total, 1]);
  return list;
}
function robotGL(c, m) {
  const gl = c.getContext("webgl2", {
    antialias: true,
    preserveDrawingBuffer: true,
    alpha: false,
  });
  if (!gl) throw Error("WebGL2 unavailable");
  const prog = gl.createProgram();
  function shader(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, "#version 300 es\nprecision highp float;\n" + src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
      throw Error(gl.getShaderInfoLog(s));
    gl.attachShader(prog, s);
  }
  shader(
    gl.VERTEX_SHADER,
    `
 layout(location=0) in vec3 coord;layout(location=1) in vec3 norm;layout(location=2) in vec3 paint;layout(location=3) in float body;
 uniform sampler2D bones;uniform int first;
 uniform vec4 cam,dir,right,up;
 out vec3 world,normal;out vec4 color;
 void main(){
 int row=gl_InstanceID+first;int x=int(body)*4;
 mat4 bone=mat4(texelFetch(bones,ivec2(x,row),0),texelFetch(bones,ivec2(x+1,row),0),texelFetch(bones,ivec2(x+2,row),0),texelFetch(bones,ivec2(x+3,row),0));
 ${robotGLSL(robotVS)}
 gl_Position=clip;gl_PointSize=1.9;color=tint;world=w;normal=n;
 }`,
  );
  shader(
    gl.FRAGMENT_SHADER,
    `uniform vec4 cam,dir,target;
 in vec3 world,normal;in vec4 color;out vec4 frag;
 float select(float a,float b,bool s){return s?b:a;}
 void main(){${robotGLSL(robotFS)}frag=result;}`,
  );
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS))
    throw Error(gl.getProgramInfoLog(prog));
  gl.useProgram(prog);
  const loc = Object.fromEntries(
    ["cam", "dir", "right", "up", "target", "first"].map((k) => [
      k,
      gl.getUniformLocation(prog, k),
    ]),
  );
  function buffer(t, data) {
    const b = gl.createBuffer();
    gl.bindBuffer(t, b);
    gl.bufferData(t, data, gl.STATIC_DRAW);
    return b;
  }
  const bodyBuf = buffer(gl.ARRAY_BUFFER, m.v);
  const vaos = {};
  for (const [kind, inds] of Object.entries({
    solid: m.f,
    wire: m.wire,
    ghost: m.g,
    floor: null,
    dots: null,
  })) {
    const vao = gl.createVertexArray();
    vaos[kind] = vao;
    gl.bindVertexArray(vao);
    if (kind === "floor") buffer(gl.ARRAY_BUFFER, m.floor);
    else gl.bindBuffer(gl.ARRAY_BUFFER, bodyBuf);
    for (let i = 0; i < 4; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, i === 3 ? 1 : 3, gl.FLOAT, false, 40, 12 * i);
    }
    if (inds) buffer(gl.ELEMENT_ARRAY_BUFFER, inds);
  }
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, 64, 66);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.enable(gl.BLEND);
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
  gl.clearColor(0.025, 0.035, 0.051, 1);
  return (p, bones, list) => {
    gl.viewport(0, 0, c.width, c.height);
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 64, 66, gl.RGBA, gl.FLOAT, bones);
    for (const [mode, kind, n, count, start] of list) {
      p[3] = mode;
      ["cam", "dir", "right", "up", "target"].forEach((k, j) =>
        gl.uniform4fv(loc[k], p.subarray(j * 4, j * 4 + 4)),
      );
      gl.uniform1i(loc.first, start);
      gl.bindVertexArray(vaos[kind]);
      gl.depthMask(mode !== 4 && mode !== 6);
      gl.depthFunc(mode === 4 ? gl.LESS : gl.LEQUAL);
      gl.blendFunc(gl.SRC_ALPHA, mode === 4 ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA);
      if (kind === "floor" || kind === "dots")
        gl.drawArrays(kind === "dots" ? gl.POINTS : gl.TRIANGLES, 0, n);
      else
        gl.drawElementsInstanced(
          kind === "wire" || kind === "ghost" ? gl.LINES : gl.TRIANGLES,
          n,
          gl.UNSIGNED_INT,
          0,
          count,
        );
    }
  };
}
async function robotGPU(c, m) {
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw Error("Missing GPU");
  const d = await adapter.requestDevice(),
    format = navigator.gpu.getPreferredCanvasFormat();
  const mod = d.createShaderModule({ code: robotWGSL() });
  const messages = (await mod.getCompilationInfo()).messages.filter(
    (a) => a.type === "error",
  );
  if (messages.length)
    throw Error(messages.map((k) => k.lineNum + " " + k.message).join("; "));
  const make = (usage, size) =>
    d.createBuffer({ usage: usage | GPUBufferUsage.COPY_DST, size });
  const upload = (usage, data) => {
    const buf = make(usage, data.byteLength);
    d.queue.writeBuffer(buf, 0, data);
    return buf;
  };
  const B = GPUBufferUsage,
    vertices = upload(B.VERTEX, m.v),
    floor = upload(B.VERTEX, m.floor),
    mat = make(B.STORAGE, 66 * 1024);
  const items = {};
  for (const [kind, inds] of Object.entries({
    solid: m.f,
    wire: m.wire,
    ghost: m.g,
    floor: null,
    dots: null,
    shadow: m.f,
  })) {
    const target = { format };
    if (["ghost", "shadow", "wire"].includes(kind))
      target.blend = {
        color: {
          srcFactor: "src-alpha",
          dstFactor: kind === "ghost" ? "one" : "one-minus-src-alpha",
        },
        alpha: { srcFactor: "one", dstFactor: "one-minus-src-alpha" },
      };
    const pipe = d.createRenderPipeline({
      layout: "auto",
      vertex: {
        module: mod,
        entryPoint: "vs",
        buffers: [
          {
            arrayStride: 40,
            attributes: [0, 12, 24, 36].map((offset, j) => ({
              shaderLocation: j,
              offset,
              format: j === 3 ? "float32" : "float32x3",
            })),
          },
        ],
      },
      fragment: { module: mod, entryPoint: "fs", targets: [target] },
      primitive: {
        topology:
          kind === "dots"
            ? "point-list"
            : ["ghost", "wire"].includes(kind)
              ? "line-list"
              : "triangle-list",
      },
      multisample: { count: 4 },
      depthStencil: {
        format: "depth24plus",
        depthWriteEnabled: !["ghost", "shadow"].includes(kind),
        depthCompare: "less-equal",
      },
    });
    const u = make(B.UNIFORM, 80);
    const group = d.createBindGroup({
      layout: pipe.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: u } },
        { binding: 1, resource: { buffer: mat } },
      ],
    });
    items[kind] = { pipe, u, group, index: inds && upload(B.INDEX, inds) };
  }
  const ctx = c.getContext("webgpu");
  ctx.configure({ device: d, format, alphaMode: "opaque" });
  let depth, color;
  return (p, bones, list) => {
    if (!depth || depth.width !== c.width || depth.height !== c.height) {
      depth?.destroy();
      color?.destroy();
      const attachment = (format) =>
        d.createTexture({
          size: [c.width, c.height],
          sampleCount: 4,
          format,
          usage: GPUTextureUsage.RENDER_ATTACHMENT,
        });
      depth = attachment("depth24plus");
      color = attachment(format);
    }
    const enc = d.createCommandEncoder();
    const pass = enc.beginRenderPass({
      colorAttachments: [
        {
          view: color.createView(),
          resolveTarget: ctx.getCurrentTexture().createView(),
          loadOp: "clear",
          clearValue: [0.025, 0.035, 0.051, 1],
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
    d.queue.writeBuffer(mat, 0, bones);
    for (const [mode, kind, n, count, start] of list) {
      const o = items[mode === 6 ? "shadow" : kind];
      p[3] = mode;
      d.queue.writeBuffer(o.u, 0, p);
      pass.setPipeline(o.pipe);
      pass.setBindGroup(0, o.group);
      pass.setVertexBuffer(0, kind === "floor" ? floor : vertices);
      if (o.index) {
        pass.setIndexBuffer(o.index, "uint32");
        pass.drawIndexed(n, count, 0, 0, start);
      } else pass.draw(n, count, 0, start);
    }
    pass.end();
    d.queue.submit([enc.finish()]);
  };
}
