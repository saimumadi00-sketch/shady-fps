// WebGL 2 renderer: instanced arena/actors plus a separate animated first-person triangle mesh.
import { drawCharacter } from "./characters.js";
import { GaitTracker } from "./character-gait.js";
import { cameraMatrix } from "./math.js";
import { DISTANT, SHAPES, SHAPE_NAMES } from "./shapes.js";
import { gpuPreference, GpuTimer } from "./frame-timings.js";
import { reloadPose, animateWeapon } from "./reload-animation.js";
import { weaponMesh, weaponAim } from "./weapon-models.js";
import {
  viewmodelPose,
  GunRecoil,
  ViewmodelMotion,
  easeAim,
} from "./viewmodel.js";
import { isPistol, WEAPONS, aimZoom, isScoped } from "./weapons.js";
import { CameraPunch, CombatFx, punchStrength } from "./combat-fx.js";
// The vertex shader shares lighting and transform logic across instances and weapon vertices.
const VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 vertex;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 offset;
layout(location=3) in vec3 size;
layout(location=4) in vec3 color;
layout(location=5) in float angle;
layout(location=6) in float pitch;
layout(location=7) in float roll;
uniform mat4 vp;uniform vec3 eye;
out vec3 tint;out float dist;out vec3 surfacePosition;out vec3 surfaceNormal;
void main(){float c=cos(angle),s=sin(angle);float cp=cos(pitch),sp=sin(pitch);float cr=cos(roll),sr=sin(roll);mat3 rot=mat3(c,0,-s,0,1,0,s,0,c)*mat3(1,0,0,0,cp,sp,0,-sp,cp)*mat3(cr,sr,0,-sr,cr,0,0,0,1);vec3 world=rot*(vertex*size)+offset;vec3 n=normalize(rot*(normal/max(abs(size),vec3(1e-4))));tint=color;surfacePosition=world;surfaceNormal=n;dist=length(world-eye);gl_Position=vp*vec4(world,1.);}`;
// Distance fog blends distant geometry into the sky color without textures or postprocessing.
const FS = `#version 300 es
precision highp float;
in vec3 tint;in float dist;in vec3 surfacePosition;in vec3 surfaceNormal;
uniform float surfaceDetail;uniform float firstPerson;uniform float muzzle;uniform vec3 eye;
// Maps with their own look: vivid 1 switches to clean flat colour, backdrop 1 draws the sky.
uniform float vivid;uniform float backdrop;uniform vec3 zenith;uniform vec3 horizon;out vec4 pixel;
void main(){
  if(backdrop>.5){
    // Flat colour bands from horizon to zenith, and a hard-edged sun disc.
    vec3 ray=normalize(surfacePosition-eye);
    float band=floor(clamp(ray.y*1.7,0.,1.)*9.)/9.;
    vec3 air=mix(horizon,zenith,pow(band,.75));
    float glow=dot(ray,normalize(vec3(-.8,.42,.35)));
    air=mix(air,vec3(1.,.93,.78),.35*step(.975,glow));
    pixel=vec4(mix(air,vec3(1.,.97,.86),step(.992,glow)),1.);
    return;
  }
  vec3 n=normalize(surfaceNormal);
  vec3 sunDir=normalize(vec3(-.45,.8,.35));
  float sun=max(0.,dot(n,sunDir));
  float sky=.5+.5*n.y;
  // Overcast field light: dim, cool ambient under a low, slightly warm sun.
  vec3 lighting=mix(vec3(.20,.22,.22),vec3(.43,.47,.50),sky)+vec3(.74,.68,.57)*sun;
  lighting=mix(lighting,mix(vec3(.42,.40,.46),vec3(.56,.62,.70),sky)+vec3(.62,.52,.36)*sun,vivid*(1.-firstPerson));
  // Restrained grain avoids the previous cloudy concrete pattern.
  float grain=fract(sin(dot(floor(surfacePosition*95.),vec3(12.9898,78.233,39.425)))*43758.5453)-.5;
  float variation=1.+surfaceDetail*(1.-vivid)*grain*.018;
  // Fade the grain at distance to avoid sparkling on low-resolution displays.
  variation=mix(1.,variation,1.-smoothstep(8.,35.,dist));
  // Walls darken toward the ground, where dirt and contact shadow gather.
  float baseShade=mix(.74,1.,smoothstep(0.,.9,surfacePosition.y));
  baseShade=mix(baseShade,1.,max(firstPerson,abs(n.y)));
  float luminance=dot(tint,vec3(.2126,.7152,.0722));
  // Muted, weathered colour in the world; the gun and hands keep theirs.
  vec3 material=mix(tint,vec3(luminance),.3*(1.-vivid)*(1.-firstPerson));
  vec3 shaded=material*lighting*variation*baseShade;
  // The local muzzle flash lights nearby surfaces for the instant of each shot.
  vec3 toEye=normalize(eye-surfacePosition);
  float reach=1.-smoothstep(0.,11.,dist);
  shaded+=material*vec3(1.6,1.15,.6)*muzzle*reach*reach*(.35+.65*max(0.,dot(n,toEye)))*(1.-firstPerson);
  shaded+=tint*vec3(1.1,.8,.42)*muzzle*.3*firstPerson;
  // A small steel highlight gives firearm edges definition without glossy gloves.
  vec3 halfLight=normalize(sunDir+normalize(-surfacePosition));
  float steel=firstPerson*(1.-step(.17,tint.r));
  shaded+=vec3(.075)*steel*pow(max(0.,dot(n,halfLight)),24.);
  // Gentle filmic contrast and a faint olive cast, like graded field footage.
  vec3 c=clamp(shaded,0.,1.);
  float clean=vivid*(1.-firstPerson);
  shaded=mix(c,c*c*(3.-2.*c),.4)*mix(vec3(.97,1.,.955),vec3(1.),clean);
  // Haze closes in sooner than clear air would, flattening distant cover into the sky.
  float fog=smoothstep(18.,85.,dist)*(1.-firstPerson);
  pixel=vec4(mix(shaded,mix(vec3(.5,.55,.56),horizon,vivid),fog*mix(.72,.6,vivid)),1.);
}`;
// The gun and hands use a narrower field of view than the world, as shooters do: it keeps the
// weapon from stretching toward the screen centre and lets it sit close without distortion.
// Aiming tightens it further, so the sights fill the eye and the hands drop out of the frame.
const VIEWMODEL_FOV = (58 * Math.PI) / 180,
  VIEWMODEL_FOV_AIM = (42 * Math.PI) / 180,
  // A pistol is held out at arm's length, so it keeps a wider view of the hands and slide.
  VIEWMODEL_FOV_PISTOL = (46 * Math.PI) / 180;
// Rods, trim and small props that the Low preset leaves out of maps with their own look: the older
// maps are light already. Beyond the walls only larger shapes read. Cover is always drawn, and so are
// uprights, or the roofs and domes they carry would float.
export function isDetail(arena, b) {
  // The lobby backdrop passes a bare scene without solids or bounds: draw all of it.
  if (!arena.look || !arena.solids || arena.solids.includes(b)) return false;
  if (b.h > 1.5 && !b.pitch) return false;
  const across = [b.w, b.h, b.d].sort((x, y) => x - y)[1],
    { w, d } = arena.bounds,
    outside = Math.abs(b.x) > w / 2 + 1 || Math.abs(b.z) > d / 2 + 1;
  return across < (outside ? 1.8 : 0.3);
}
export class Renderer {
  // Allocate reusable CPU buffers before creating GPU resources.
  constructor(canvas, arena) {
    this.canvas = canvas;
    this.arena = arena;
    this.matrix = new Float32Array(16);
    // Moving instances are grouped by shape: one buffer and one draw call each.
    this.dynamic = Object.fromEntries(
      SHAPE_NAMES.map((s) => [s, new Float32Array(1024 * 11)]),
    );
    this.weaponModels = new Map();
    this.drawCalls = 0;
    this.initialize();
  }
  // Create or recreate all GPU objects, including after WebGL context restoration.
  initialize() {
    const gl = this.canvas.getContext("webgl2", {
      antialias: false,
      alpha: false,
      stencil: false,
      powerPreference: gpuPreference(matchMedia("(pointer: coarse)").matches),
    });
    if (!gl)
      throw Error(
        "WebGL 2 is unavailable. Enable hardware acceleration in your browser, or try a compatible browser.",
      );
    this.gl = gl;
    this.gpuTimer = new GpuTimer(gl);
    // Fail early with shader diagnostics instead of silently drawing an empty canvas.
    const compile = (type, code) => {
      let s = gl.createShader(type);
      gl.shaderSource(s, code);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
        throw Error(gl.getShaderInfoLog(s));
      return s;
    };
    const vs = compile(gl.VERTEX_SHADER, VS),
      fs = compile(gl.FRAGMENT_SHADER, FS);
    this.program = gl.createProgram();
    gl.attachShader(this.program, vs);
    gl.attachShader(this.program, fs);
    gl.linkProgram(this.program);
    if (!gl.getProgramParameter(this.program, gl.LINK_STATUS))
      throw Error(gl.getProgramInfoLog(this.program));
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    gl.useProgram(this.program);
    this.vp = gl.getUniformLocation(this.program, "vp");
    this.eye = gl.getUniformLocation(this.program, "eye");
    this.surfaceDetail = gl.getUniformLocation(this.program, "surfaceDetail");
    this.firstPerson = gl.getUniformLocation(this.program, "firstPerson");
    this.muzzle = gl.getUniformLocation(this.program, "muzzle");
    this.backdrop = gl.getUniformLocation(this.program, "backdrop");
    const look = this.arena.look;
    gl.uniform1f(gl.getUniformLocation(this.program, "vivid"), look ? 1 : 0);
    if (look)
      for (const name of ["zenith", "horizon"])
        gl.uniform3f(gl.getUniformLocation(this.program, name), ...look[name]);
    this.staticBatches = [];
    this.dynamicBatches = {};
    for (const shape of SHAPE_NAMES) {
      const vertices = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
      gl.bufferData(gl.ARRAY_BUFFER, SHAPES[shape], gl.STATIC_DRAW);
      if (shape === "sphere" && look) {
        this.sky = {
          vao: gl.createVertexArray(),
          count: SHAPES.sphere.length / 6,
        };
        gl.bindVertexArray(this.sky.vao);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
      }
      const count = SHAPES[shape].length / 6,
        all = this.arena.boxes.filter(
          (b) => !b.hidden && (b.shape || "box") === shape,
        ),
        main = all.filter((b) => !isDetail(this.arena, b)),
        // Detail goes last, so the Low preset can simply draw fewer instances.
        boxes = [...main, ...all.filter((b) => isDetail(this.arena, b))];
      if (boxes.length) {
        const data = new Float32Array(boxes.length * 11);
        boxes.forEach((b, i) =>
          this.write(
            data,
            i,
            b.x,
            b.y,
            b.z,
            b.w,
            b.h,
            b.d,
            b.color,
            b.angle,
            b.pitch,
          ),
        );
        const batch = this.batch(vertices, count, data, gl.STATIC_DRAW);
        batch.instances = boxes.length;
        batch.mainInstances = main.length;
        this.staticBatches.push(batch);
      }
      this.dynamicBatches[shape] = this.batch(
        vertices,
        count,
        this.dynamic[shape],
        gl.DYNAMIC_DRAW,
      );
    }
    this.weaponModels.clear();
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.clearColor(0.5, 0.55, 0.56, 1);
  }
  // Create a VAO with a shape's vertices and per-instance position, size, color, yaw and pitch.
  batch(vertices, count, data, usage) {
    const g = this.gl,
      vao = g.createVertexArray(),
      buffer = g.createBuffer();
    g.bindVertexArray(vao);
    g.bindBuffer(g.ARRAY_BUFFER, vertices);
    for (let i = 0; i < 2; i++) {
      g.enableVertexAttribArray(i);
      g.vertexAttribPointer(i, 3, g.FLOAT, false, 24, i * 12);
    }
    g.bindBuffer(g.ARRAY_BUFFER, buffer);
    g.bufferData(g.ARRAY_BUFFER, data, usage);
    for (let i = 2; i <= 6; i++) {
      g.enableVertexAttribArray(i);
      g.vertexAttribPointer(
        i,
        i >= 5 ? 1 : 3,
        g.FLOAT,
        false,
        44,
        i < 5 ? (i - 2) * 12 : 36 + (i - 5) * 4,
      );
      g.vertexAttribDivisor(i, 1);
    }
    return { vao, buffer, count };
  }
  // Pack one shape instance into eleven floats, matching the attribute stride configured in batch().
  write(array, i, x, y, z, w, h, d, color, angle = 0, pitch = 0) {
    const k = i * 11;
    array[k] = x;
    array[k + 1] = y;
    array[k + 2] = z;
    array[k + 3] = w;
    array[k + 4] = h;
    array[k + 5] = d;
    array[k + 6] = color[0];
    array[k + 7] = color[1];
    array[k + 8] = color[2];
    array[k + 9] = angle;
    array[k + 10] = pitch;
  }
  // Change framebuffer dimensions only when render scale or CSS viewport size changes.
  resize(scale) {
    const w = Math.max(1, Math.round(this.canvas.clientWidth * scale)),
      h = Math.max(1, Math.round(this.canvas.clientHeight * scale));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
      this.gl.viewport(0, 0, w, h);
    }
  }
  // Upload only the live instance range before issuing a single instanced draw.
  draw(batch, count, data) {
    if (!count) return;
    const g = this.gl;
    g.bindVertexArray(batch.vao);
    if (data) {
      g.bindBuffer(g.ARRAY_BUFFER, batch.buffer);
      g.bufferSubData(g.ARRAY_BUFFER, 0, data, 0, count * 11);
    }
    g.drawArraysInstanced(g.TRIANGLES, 0, batch.count, count);
    this.drawCalls++;
  }
  // A shell around the camera, just inside the far plane; drawn after the world it sits behind.
  drawSky(cam) {
    const g = this.gl;
    g.uniform1f(this.backdrop, 1);
    g.bindVertexArray(this.sky.vao);
    g.vertexAttrib3f(1, 0, 1, 0);
    g.vertexAttrib3f(2, cam.x, cam.y, cam.z);
    g.vertexAttrib3f(3, 200, 200, 200);
    for (const attribute of [5, 6, 7]) g.vertexAttrib1f(attribute, 0);
    g.drawArrays(g.TRIANGLES, 0, this.sky.count);
    g.uniform1f(this.backdrop, 0);
    this.drawCalls++;
  }
  // Draw the world, actors/effects, then a camera-relative weapon with its own depth layer.
  // `timings` is passed only during matches, so menu frames never reach the GPU average.
  render(game, quality, time, timings) {
    const g = this.gl,
      p = game.renderPlayer || game.player;
    this.gpuTimer.poll((ms) => timings?.add("gpu", ms));
    if (timings) this.gpuTimer.begin();
    this.resize(quality.scale);
    g.useProgram(this.program);
    g.uniform1f(this.surfaceDetail, quality.shadows ? 1 : 0);
    g.uniform1f(this.firstPerson, 0);
    g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
    this.drawCalls = 0;
    // Use the player camera during a match and an overview camera behind the start menu. The
    // match opening (match-intro.js) supplies its own camera and cast, and shows no viewmodel.
    const cinema = game.cinema,
      inGame = game.match.state !== "menu" && !cinema,
      cam = cinema
        ? { ...cinema.camera }
        : inGame
          ? { x: p.x, y: p.y + p.eye, z: p.z, yaw: p.yaw, pitch: p.pitch }
          : { x: -21, y: 12, z: 22, yaw: 0.72, pitch: -0.4 };
    // ADS narrows the world view; reloading temporarily returns to the normal field of view.
    const baseFov = cinema?.camera.fov || this.customization?.fov || 83;
    const now = performance.now();
    const sinceLast = (now - (this.viewTime ?? now)) / 1000,
      elapsed = Math.min(sinceLast, 0.05);
    this.viewTime = now;
    this.gunRecoil ??= new GunRecoil();
    this.punch ??= new CameraPunch();
    this.fx ??= new CombatFx();
    this.motion ??= new ViewmodelMotion();
    this.gaits ??= new GaitTracker();
    if (this.viewWeapon !== p.weapon || !inGame || !p.alive) {
      this.aimBlend = this.aimProgress = 0;
      this.motion.reset();
      // Each new weapon (and each spawn) is drawn up into view over its equip time.
      this.motion.raise(WEAPONS[p.weapon]?.equipTime);
      this.viewWeapon = p.weapon;
      this.gunRecoil.reset();
      this.punch.reset();
    }
    if (!inGame) this.fx.reset();
    // Kick the viewmodel once per new local shot (several may land in one frame at low FPS).
    const shots = game.localShots || 0,
      fresh = Math.min(3, shots - (this.seenShots ?? shots));
    this.seenShots = shots;
    if (inGame && p.alive)
      for (let i = 0; i < fresh; i++) {
        this.gunRecoil.kick(
          punchStrength(p.weapon),
          this.aimBlend || 0,
          Math.random() * 2 - 1,
        );
        // The view itself jolts and settles; aim (and so hit detection) is untouched.
        this.punch.kick(punchStrength(p.weapon), this.aimBlend || 0);
        this.fx.eject({ ...cam, floor: p.y }, p.weapon);
      }
    // Taking a round jolts the view (presentation only; aim is untouched). Skipped when the
    // player asked for reduced motion.
    const hurt = game.hurt || 0;
    if (
      inGame &&
      p.alive &&
      hurt > (this.seenHurt || 0) + 0.05 &&
      !document.body.classList.contains("reduced-motion")
    )
      this.punch.kick(1.8, 0);
    this.seenHurt = hurt;
    this.gunRecoil.update(elapsed);
    this.punch.update(elapsed);
    // Muzzle flash light: full on the frame of the shot, gone within the flash's 55 ms.
    g.uniform1f(
      this.muzzle,
      // The opening borrows it as a soft lamp by the camera, for squads standing in shade.
      cinema?.camera.light ||
        (inGame && p.alive
          ? Math.min(1, Math.max(0, p.flash || 0) / 0.055)
          : 0),
    );
    if (inGame) {
      cam.pitch += this.punch.pitch;
      cam.yaw += this.punch.yaw;
    }
    this.fx.scan(game.effects, cam);
    this.fx.update(elapsed);
    // ADS raises over the weapon's own ADS time (lowering is 1.5x quicker, as in the
    // simulation) along an eased curve; reloading drops back to the hip.
    const aimTarget = p.aim && p.reload <= 0 && inGame ? 1 : 0,
      adsTime = WEAPONS[p.weapon]?.adsTime || 0.2;
    this.aimProgress = Math.max(
      0,
      Math.min(
        1,
        (this.aimProgress || 0) + ((aimTarget ? 1 : -1.5) * elapsed) / adsTime,
      ),
    );
    this.aimBlend = easeAim(this.aimProgress);
    if (inGame && p.alive) this.motion.update(elapsed, p);
    // Magnify by the weapon's ADS zoom (narrowing tan(fov/2), so zoom is a true factor).
    // Fully aimed through a scope, the HUD shows the scope overlay instead of the gun.
    const optic = this.customization?.optic || "iron",
      zoom = 1 + (aimZoom(p.weapon, optic) - 1) * this.aimBlend,
      fov = 2 * Math.atan(Math.tan((baseFov * Math.PI) / 360) / zoom);
    this.zoom = zoom;
    this.scoped =
      inGame && p.alive && isScoped(p.weapon, optic) && this.aimBlend > 0.85;
    cameraMatrix(
      this.matrix,
      cam.x,
      cam.y,
      cam.z,
      cam.yaw,
      cam.pitch,
      fov,
      this.canvas.width / this.canvas.height,
    );
    g.uniformMatrix4fv(this.vp, false, this.matrix);
    g.uniform3f(this.eye, cam.x, cam.y, cam.z);
    for (const batch of this.staticBatches)
      this.draw(batch, quality.lite ? batch.mainInstances : batch.instances);
    if (this.arena.look) this.drawSky(cam);
    const used = Object.fromEntries(SHAPE_NAMES.map((s) => [s, 0])),
      capacity = this.dynamic.box.length / 11;
    // `shape` is a name from shapes.js; instances past a shape's capacity are dropped.
    const add = (x, y, z, w, h, d, color, angle, pitch, shape = "box") => {
      if (used[shape] < capacity)
        this.write(
          this.dynamic[shape],
          used[shape]++,
          x,
          y,
          z,
          w,
          h,
          d,
          color,
          angle,
          pitch,
        );
    };
    const addDistant = (x, y, z, w, h, d, color, angle, pitch, shape) =>
      add(x, y, z, w, h, d, color, angle, pitch, DISTANT[shape] || shape);
    for (const s of game.match.sectors || []) {
      const color = s.contested
        ? [1, 0.85, 0.3]
        : s.owner === 0
          ? [0.25, 0.78, 0.72]
          : s.owner === 1
            ? [0.96, 0.38, 0.19]
            : [0.84, 0.85, 0.7];
      add(s.x, 1.7, s.z, 0.09, 3.4, 0.09, [0.22, 0.3, 0.31]);
      add(s.x + 0.6, 2.9, s.z, 1.15, 0.65, 0.07, color);
      const diameter = s.radius * 2;
      for (const sign of [-1, 1]) {
        add(s.x + sign * s.radius, 0.01, s.z, 0.08, 0.03, diameter, color);
        add(s.x, 0.01, s.z + sign * s.radius, diameter, 0.03, 0.08, color);
      }
    }
    // Everyone keeps stepping, in view or not, so nobody is caught mid-reset on turning round.
    const cast = cinema?.actors || game.renderActors || game.actors;
    for (const b of cinema?.boxes || [])
      add(b.x, b.y, b.z, b.w, b.h, b.d, b.color, b.angle, b.pitch, b.shape);
    this.gaits.update(cast, sinceLast);
    for (const a of cast) {
      if (!a.alive || (a === p && inGame)) continue;
      const dx = a.x - cam.x,
        dz = a.z - cam.z; // Cheap conservative horizontal view culling.
      if (inGame && dx * Math.sin(cam.yaw) - dz * Math.cos(cam.yaw) < -3)
        continue;
      // A narrow view (a scope) brings the detail back.
      const far =
        Math.hypot(dx, dz) * Math.tan(fov / 2) > (quality.lite ? 7 : 16);
      drawCharacter(
        far ? addDistant : add,
        a,
        time,
        quality.shadows,
        true,
        this.gaits.get(a.id),
      );
    }
    // Respect the adaptive visual-effect budget.
    this.fx.draw(add, quality.effects * 5);
    for (const shape of SHAPE_NAMES)
      this.draw(this.dynamicBatches[shape], used[shape], this.dynamic[shape]);
    if (inGame && p.alive && game.match.state !== "ended" && !this.scoped) {
      // Keep nearby world geometry from clipping through the first-person weapon.
      g.clear(g.DEPTH_BUFFER_BIT);
      g.uniform1f(this.firstPerson, 1);
      cameraMatrix(
        this.matrix,
        0,
        0,
        0,
        0,
        0,
        VIEWMODEL_FOV +
          ((isPistol(p.weapon) ? VIEWMODEL_FOV_PISTOL : VIEWMODEL_FOV_AIM) -
            VIEWMODEL_FOV) *
            easeAim(this.aimBlend),
        this.canvas.width / this.canvas.height,
      );
      g.uniformMatrix4fv(this.vp, false, this.matrix);
      g.uniform3f(this.eye, 0, 0, 0);
      // Derive visual reload motion from the authoritative remaining reload timer.
      const pose = reloadPose(p);
      const sightHeight = weaponAim(p.weapon, optic);
      const view = viewmodelPose(
        p,
        now / 1000,
        this.aimBlend,
        pose,
        sightHeight,
        this.gunRecoil,
        this.motion,
      );
      const finish = this.customization?.finish || "graphite";
      // Cache by discrete model choices, never by animation time, to keep cache growth bounded.
      // Once the sights are mostly up, switch to the variant without the stock behind them.
      // A reload always uses the full variant: its support hand has to reach the magazine.
      const aimed = this.aimBlend > 0.55 && !(p.reload > 0);
      const key =
        (aimed ? "ads:" : "") +
        p.weapon +
        ":" +
        finish +
        ":" +
        optic +
        ":" +
        (p.flash > 0) +
        ":" +
        p.classId +
        ":" +
        p.team;
      let model = this.weaponModels.get(key);
      // Build and upload each chosen weapon variant once; reuse its buffer on later frames.
      if (!model) {
        const data = weaponMesh(
          p.weapon,
          finish,
          optic,
          p.flash > 0,
          true,
          p.classId,
          p.team,
          aimed,
        );
        const vao = g.createVertexArray(),
          buffer = g.createBuffer();
        g.bindVertexArray(vao);
        g.bindBuffer(g.ARRAY_BUFFER, buffer);
        g.bufferData(g.ARRAY_BUFFER, data, g.DYNAMIC_DRAW);
        for (const [attribute, offset] of [
          [0, 0],
          [1, 12],
          [4, 24],
        ]) {
          g.enableVertexAttribArray(attribute);
          g.vertexAttribPointer(attribute, 3, g.FLOAT, false, 36, offset);
        }
        model = {
          vao,
          buffer,
          count: data.length / 9,
          base: data,
          animated: new Float32Array(data.length),
        };
        this.weaponModels.set(key, model);
      }
      // Animate into reusable storage, then set constant transform attributes for the weapon draw.
      g.bindVertexArray(model.vao);
      g.bindBuffer(g.ARRAY_BUFFER, model.buffer);
      g.bufferSubData(
        g.ARRAY_BUFFER,
        0,
        animateWeapon(model.base, model.animated, pose),
      );
      g.vertexAttrib3f(2, view.x, view.y, view.z);
      g.vertexAttrib3f(3, 1, 1, 1);
      g.vertexAttrib1f(5, view.yaw);
      g.vertexAttrib1f(6, view.pitch);
      g.vertexAttrib1f(7, view.roll);
      g.drawArrays(g.TRIANGLES, 0, model.count);
      // Generic attribute values are global state: leave world instances unrolled.
      g.vertexAttrib1f(7, 0);
      this.drawCalls++;
    }
    this.gpuTimer.end();
  }
}
