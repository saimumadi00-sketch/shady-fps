// Application entry point: connects DOM menus, input, simulation, rendering, and offline installation.
import { NetworkClient } from "./network.js";
import { InputManager } from "./input.js";
import {
  SettingsManager,
  QualityManager,
  AudioManager,
  frameDue,
} from "./settings.js";
import { FrameTimings } from "./frame-timings.js";
import { FootstepTracker, ImpactTracker, lineOfSound } from "./audio.js";
import { outpostMap } from "./outpost-map.js";
import { TDM_MAPS, tdmMap, tdmOverview } from "./maps/tdm-maps.js";
import { OfflineSimulation } from "./game.js";
import { Renderer } from "./renderer.js";
import { HUDController } from "./hud.js";
import { TEAM_NAMES } from "./world.js";
import { speakBangla, translate } from "./bangla.js";
import { MatchIntro, INTRO_SECONDS, DROP_SECONDS } from "./match-intro.js";
import { Customization } from "./customization.js";
import { settingsPanelHTML, mountKeybinds } from "./settings-panel.js";
import { actionKeys, keyLabel } from "./bindings.js";
import { initOperatorSelect } from "./operator-select.js";
import { paintScene, paintMapCards } from "./lobby-scene.js";
import {
  SIDEARM,
  CLASS_IDS,
  LOADOUTS,
  loadout,
  classForWeapon,
  normalizeClass,
} from "./loadouts.js";
import { WEAPONS } from "./weapons.js";
import { weaponMesh } from "./weapon-models.js";
const $ = (id) => document.getElementById(id);
let network,
  localPaused = false;
let game,
  renderer,
  input,
  contextLost = false,
  rotationPaused = false;
// Surface initialization failures in the page as well as the console.
function fatal(error) {
  console.error(error);
  $("fatalText").textContent = error.message || String(error);
  $("fatal").hidden = false;
}
// Freeze gameplay and clear held controls before releasing pointer capture.
function pause(reason = "Combat is paused.") {
  if (!game || game.match.state !== "playing") return;
  if (network && !input.active) return;
  if (network) localPaused = true;
  else game.match.state = "paused";
  input.active = false;
  input.clear();
  if (document.pointerLockElement) document.exitPointerLock();
  $("pauseReason").textContent = network
    ? "Your controls are stopped. The shared match continues."
    : typeof reason === "string"
      ? reason
      : "Combat is paused.";
  $("pause").hidden = false;
  $("pauseWeapon").value = String(game.player.weapon);
  weaponInfo("pauseWeapon", "pauseWeaponInfo");
}
// Render weapon descriptions from the same data used by combat.
function weaponInfo(selectId, infoId) {
  const w = WEAPONS[Number($(selectId).value)];
  $(infoId).textContent =
    `${w.description} ${w.magazine} rounds · ${w.damage[0]}→${w.damage[1]} damage (${w.falloff[0]}–${w.falloff[1]} m) · ${w.headshot}x head · ${w.rpm} RPM · ${w.reload}s reload`;
}
// Switch control hints and touch overlays without restarting the match.
function controls() {
  document.body.classList.toggle("touch-mode", input.touch);
  $("touch").hidden = !input.touch || !input.active;
  const b = input.bindings;
  $("hint").textContent =
    input.mouseFallback && !input.touch
      ? "Mouse capture unavailable: hold the right button and drag to aim"
      : `${actionKeys(b, "sprint")} then ${actionKeys(b, "crouch")} to slide · ${keyLabel(b.swap)} or wheel swaps weapon · Esc pauses`;
  $("hint").dataset.keep = String(input.mouseFallback && !input.touch);
  $("controlsHelp").textContent = input.touch
    ? "Left stick move · SPRINT locks a run (or push the stick fully) · Drag the right side to look · Hold FIRE and drag to steer while shooting · AIM toggles sights · CROUCH, or slide while sprinting · JUMP, also cancels a slide · RELOAD · SWAP primary / pistol · PAUSE top right"
    : "";
  orientation();
}
// Pause touch gameplay in portrait so hidden controls cannot leave the player vulnerable.
// The setup screen works in portrait, so the prompt only covers an active match.
function orientation() {
  const portrait = input.touch && innerHeight > innerWidth;
  $("rotate").hidden = !(portrait && $("menu").hidden);
  if (portrait && game?.match.state === "playing") {
    rotationPaused = true;
    pause("Device rotated. Return to landscape, then resume.");
  }
  if (!portrait && rotationPaused) rotationPaused = false;
}
try {
  // The shared Settings panel must exist before SettingsManager binds its controls.
  $("settingsMount").innerHTML = settingsPanelHTML();
  const settings = new SettingsManager(),
    quality = new QualityManager(settings),
    timings = new FrameTimings(),
    audio = new AudioManager(settings);
  // Changing language reloads: the page is only ever rewritten from English.
  const bangla = settings.values.language === "bn";
  $("languageToggle").textContent = bangla ? "English" : "বাংলা";
  $("languageToggle").lang = bangla ? "en" : "bn";
  $("languageToggle").onclick = () => {
    settings.set("language", bangla ? "en" : "bn");
    location.reload();
  };
  if (bangla) speakBangla();
  input = new InputManager($("canvas"), pause, controls);
  mountKeybinds(document, settings);
  $("progress").textContent = "30%";
  const params = new URLSearchParams(location.search);
  game = new OfflineSimulation(input, audio, Math.random, {
    mode: params.get("mode"),
    map: params.get("map"),
  });
  $("matchMode").value = game.mode;
  $("matchMode").addEventListener("change", () => {
    params.set("mode", $("matchMode").value);
    location.search = params.toString();
  });
  // Team Deathmatch map choice; changing it reloads onto the new arena like the mode does.
  for (const m of TDM_MAPS) {
    const option = document.createElement("option");
    option.value = m.id;
    option.textContent = m.name;
    $("matchMap").append(option);
  }
  // The Mission drawer's map cards: every TDM map, then the Conquest arena.
  const mapCards = [
    ...TDM_MAPS.map((m) => ({ mode: "tdm", map: m.id, name: m.name })),
    { mode: "conquest", map: "outpost", name: "Outpost" },
  ].map((pick) => {
    const card = document.createElement("button"),
      name = document.createElement("b"),
      mode = document.createElement("span"),
      art = document.createElement("canvas"),
      on = pick.mode === game.mode && pick.map === game.arena.mapId;
    card.type = "button";
    card.className = "map-card";
    card.setAttribute("aria-pressed", String(on));
    name.textContent = pick.name;
    mode.textContent =
      pick.mode === "conquest" ? "Conquest" : "Team Deathmatch";
    art.width = 320;
    art.height = 180;
    art.setAttribute("aria-hidden", "true");
    card.append(art, name, mode);
    card.addEventListener("click", () => {
      if (on) return;
      params.set("mode", pick.mode);
      if (pick.mode === "tdm") params.set("map", pick.map);
      location.search = params.toString();
    });
    $("mapPicker").append(card);
    return { ...pick, art };
  });
  $("matchMapField").hidden = game.mode === "conquest";
  $("matchMap").value = game.mode === "conquest" ? TDM_MAPS[0].id : game.mapId;
  $("matchMap").addEventListener("change", () => {
    params.set("map", $("matchMap").value);
    location.search = params.toString();
  });
  if (game.mode !== "conquest") {
    const map = tdmMap(game.mapId);
    document.title = `Crosscurrent · ${map.name}`;
    $("mapName").textContent = $("briefMapName").textContent = map.name;
    $("briefDescription").textContent = map.description;
    $("tagline").textContent = map.tagline;
    $("introMap").textContent = map.name;
    // In English the opening still shows the place's own name.
    if (!bangla) $("introBangla").textContent = translate(map.name);
    $("introLocation").textContent = map.location || map.tagline;
    $("mapOverview").outerHTML = tdmOverview(game.arena, "mapOverview");
    $("mapCredit").textContent =
      `${map.name} · drawn to scale · grid squares 5 m`;
  }
  if (game.mode === "conquest") {
    document.title = "Crosscurrent · Conquest setup";
    $("mapName").textContent =
      $("briefMapName").textContent =
      $("introMap").textContent =
        game.arena.name;
    $("modeLabel").textContent = $("briefMode").textContent = "Conquest";
    $("briefDescription").textContent =
      "Capture A, B and C. Holding more sectors drains the enemy's tickets, and every death costs a ticket. The team with tickets left wins.";
    $("tagline").textContent = $("introLocation").textContent =
      "Three sectors, two teams, one outpost";
    $("ruleTargetLabel").textContent = "Tickets per team";
    // Conquest's score is the fixed 150 tickets shown in the rules strip; Time limit takes the row.
    $("target").disabled = true;
    $("target").closest("label").hidden = true;
    $("duration").closest("label").classList.add("wide");
    $("mapOverview").outerHTML = outpostMap("mapOverview");
    $("mapCredit").textContent =
      "FreeDM Outpost, from Freedoom (BSD-3-Clause), drawn to scale";
    $("objectives").hidden = false;
  }
  renderer = new Renderer($("canvas"), game.arena);
  // Walls between the listener and a sound muffle it.
  audio.occluded = lineOfSound(game.arena);
  const hud = new HUDController();
  // Settings that change live mid-match: keys, look inversion, HUD read-outs, motion.
  const applySettings = () => {
    const v = settings.values,
      b = v.bindings;
    input.bindings = b;
    input.setBindings(b);
    input.invertY = v.invertY;
    hud.showStats = v.showStats || params.has("debug");
    hud.slotKeys = [keyLabel(b.primary), keyLabel(b.sidearm)];
    hud.reloadKey = keyLabel(b.reload);
    hud.slideKey = actionKeys(b, "crouch");
    hud.jumpKey = keyLabel(b.jump);
    document.body.classList.toggle("reduced-motion", v.reducedMotion);
    controls();
  };
  settings.onChange(applySettings);
  applySettings();
  // Restore only a valid arsenal index; unavailable storage must not block play.
  let selectedWeapon = 0;
  try {
    const saved = Number(localStorage.getItem("crosscurrent-weapon"));
    if (Number.isInteger(saved) && WEAPONS[saved]) selectedWeapon = saved;
  } catch {}
  // Keep menu and pause selectors synchronized; equipping never replenishes ammunition.
  let selectedClass = classForWeapon(selectedWeapon);
  // The class primary the player picked; `selectedWeapon` is what they hold (it or the pistol).
  let selectedPrimary = selectedWeapon === SIDEARM ? null : selectedWeapon;
  try {
    const saved = Number(localStorage.getItem("crosscurrent-primary"));
    if (selectedPrimary === null && Number.isInteger(saved) && WEAPONS[saved])
      selectedPrimary = saved;
  } catch {}
  try {
    const saved = normalizeClass(localStorage.getItem("crosscurrent-class"));
    if (CLASS_IDS.includes(saved)) selectedClass = saved;
  } catch {}
  for (const id of CLASS_IDS) {
    const option = document.createElement("option");
    option.value = id;
    option.textContent = LOADOUTS[id].name;
    $("loadoutClass").append(option);
  }
  $("loadoutClass").value = selectedClass;
  // Online equips travel as the same slot keys a player would press.
  const slotKey = (index) => (index === SIDEARM ? "Digit2" : "Digit1");
  // Rebuild both weapon selectors from the class definition; never expose other class guns.
  function refreshLoadout() {
    const kit = loadout(selectedClass);
    if (!kit.primaries.includes(selectedPrimary)) selectedPrimary = kit.primary;
    if (selectedWeapon !== SIDEARM) selectedWeapon = selectedPrimary;
    $("classInfo").textContent =
      `${kit.description} Carries the ${WEAPONS[selectedPrimary].label} and a pistol.`;
    for (const id of ["startingWeapon", "pauseWeapon"]) {
      $(id).replaceChildren();
      // Setup offers every primary of the class; mid-match you only have what you carry.
      const choices =
        id === "startingWeapon"
          ? [...kit.primaries, SIDEARM]
          : [selectedPrimary, SIDEARM];
      choices.forEach((index) => {
        const w = WEAPONS[index];
        const option = document.createElement("option");
        option.value = String(index);
        option.textContent =
          index === SIDEARM
            ? `${w.label} (sidearm)`
            : w.era === "WW2"
              ? `${w.label} (WW2)`
              : w.label;
        $(id).append(option);
      });
      $(id).value = String(selectedWeapon);
      const infoId =
        id === "startingWeapon" ? "startingWeaponInfo" : "pauseWeaponInfo";
      weaponInfo(id, infoId);
    }
  }
  refreshLoadout();
  for (const id of ["startingWeapon", "pauseWeapon"]) {
    const infoId =
      id === "startingWeapon" ? "startingWeaponInfo" : "pauseWeaponInfo";
    $(id).addEventListener("change", () => {
      selectedWeapon = Number($(id).value);
      if (selectedWeapon !== SIDEARM && selectedWeapon !== selectedPrimary) {
        // A different primary: the kit, its description and the pause list all change.
        selectedPrimary = selectedWeapon;
        refreshLoadout();
        customization.refresh();
      }
      $("startingWeapon").value = String(selectedWeapon);
      weaponInfo("startingWeapon", "startingWeaponInfo");
      weaponInfo(id, infoId);
      if (id === "pauseWeapon") {
        if (network) input.actions.add(slotKey(selectedWeapon));
        else game.weapons.equip(game.player, selectedWeapon);
      }
      try {
        // Persist the inferred class too, so legacy primary saves retain their class after selecting a pistol.
        localStorage.setItem("crosscurrent-class", selectedClass);
        localStorage.setItem("crosscurrent-weapon", String(selectedWeapon));
        localStorage.setItem("crosscurrent-primary", String(selectedPrimary));
      } catch {}
    });
  }
  const customization = new Customization(settings);
  renderer.customization = customization.values;
  $("loadoutClass").addEventListener("change", () => {
    selectedClass = $("loadoutClass").value;
    selectedWeapon = selectedPrimary = loadout(selectedClass).primary;
    refreshLoadout();
    customization.refresh();
    try {
      localStorage.setItem("crosscurrent-class", selectedClass);
      localStorage.setItem("crosscurrent-weapon", String(selectedWeapon));
    } catch {}
  });
  // Operator cards, stage and tabs drive the class and weapon selects above.
  const operators = initOperatorSelect({
    // The map cards are drawn when first seen, so the menu itself stays quick to load.
    onMission: () => paintMapCards(mapCards),
  });
  $("progress").textContent = "100%";
  // Resume from a user gesture so the browser can grant pointer lock and audio access.
  async function resume() {
    if (contextLost) return;
    if (network && (!network.ready || game.match.state !== "playing")) return;
    if (!network) game.match.state = "playing";
    localPaused = false;
    input.clear();
    input.active = true;
    if (network && selectedWeapon !== game.player.weapon)
      input.actions.add(slotKey(selectedWeapon));
    $("pause").hidden = true;
    $("menu").hidden = true;
    $("end").hidden = true;
    $("hud").hidden = false;
    audio.unlock(); // taste-skill-ignore: audio.unlock() call, not copy
    controls();
    if (game.match.state === "playing") await input.lock();
  }
  // Browser tests (?debug) start straight in play unless they ask for the opening.
  const matchIntro = new MatchIntro(game.arena),
    showIntro = !params.has("debug") || params.has("intro");
  // Only Enter or the Skip button jumps to the last shot: a double-clicked Deploy or an early W
  // must not cut the opening. Online it is shared, so it runs in full.
  const skipIntro = (e) => {
    if (
      !network &&
      input.active &&
      !e.repeat &&
      (e.code === "Enter" || e.target.closest?.("#introSkip"))
    )
      game.match.intro = Math.min(game.match.intro, DROP_SECONDS);
  };
  window.addEventListener("keydown", skipIntro, { capture: true });
  window.addEventListener("pointerdown", skipIntro, { capture: true });
  // Apply saved match rules before resetting scores, actors, and timers.
  function start() {
    if (network) {
      if (network.ready) {
        quality.configure();
        resume();
      }
      return;
    }
    customization.apply(game);
    game.start(
      settings.values.difficulty,
      selectedWeapon,
      selectedClass,
      selectedPrimary,
    );
    if (showIntro) game.match.intro = INTRO_SECONDS;
    quality.configure();
    resume();
  }
  // Return to setup and refresh the preview after in-match weapon changes.
  function menu() {
    if (network) {
      network.leave().then(() => location.reload());
      return;
    }
    game.match.state = "menu";
    idleRenderTime = Infinity;
    input.active = false;
    input.clear();
    if (document.pointerLockElement) document.exitPointerLock();
    for (const id of ["pause", "end", "hud", "touch", "death"])
      $(id).hidden = true;
    customization.refresh();
    $("menu").hidden = false;
    orientation();
  }
  $("play").disabled = false;
  // Solve each gun's hand poses in idle time (they are cached per gun), so the first draw or
  // switch to a weapon never stalls a frame. The selected class's guns go first.
  {
    const order = [...new Set([selectedPrimary, SIDEARM, ...WEAPONS.keys()])],
      idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 60));
    const next = () => {
      if (!order.length) return;
      weaponMesh(order.shift(), "graphite", "iron", false, true);
      idle(next);
    };
    // The backdrop comes first: it is on screen, the hands are not.
    idle(() => {
      const scene = $("lobbyScene"),
        k = Math.min(1.5, devicePixelRatio || 1);
      scene.width = Math.min(1920, scene.clientWidth * k);
      scene.height = (scene.width * scene.clientHeight) / scene.clientWidth;
      try {
        paintScene(scene, game.arena);
        scene.classList.add("ready");
      } catch (e) {
        // Decoration only: the plain sky behind it stays.
        console.warn("Lobby backdrop unavailable", e);
      }
      idle(next);
    });
    hud.warm(idle);
  }
  $("play").textContent = "Deploy";
  $("status").textContent = "You and 9 bots, offline";
  $("play").onclick = start;
  $("resume").onclick = resume;
  $("restart").onclick = start;
  $("back").onclick = menu;
  $("endMenu").onclick = menu;
  $("pauseButton").onclick = () => pause();
  if (params.has("online")) {
    $("roomPanel").hidden = false;
    operators.showTab("mission");
    $("arenaEdition").textContent = "Private room";
    // The switch in the bar shows which of the two you are in.
    for (const link of document.querySelectorAll(".bar nav a"))
      if (link.getAttribute("href").includes("online="))
        link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    customization.values.duration = 420;
    customization.values.target = 30;
    customization.refresh();
    $("duration").value = "420";
    $("target").value = "30";
    $("roomCode").value = params.get("room") || "";
    $("roomTeam").value = params.get("team") === "1" ? "1" : "0";
    $("play").disabled = true;
    $("play").textContent = "Waiting for room";
    $("status").textContent = "Private room for up to 10 players";
    $("tagline").textContent = "Invite friends, pick a team, play together";
    $("scoreTarget").textContent =
      game.mode === "conquest" ? "Tickets · hold sectors" : "First to 30";
    $("duration").disabled =
      $("target").disabled =
      $("difficulty").disabled =
        true;
    network = new NetworkClient(game, input, {
      sensitivity: () => settings.aim,
      onState(packet) {
        $("matchMode").disabled =
          $("matchMap").disabled =
          $("mapPicker").disabled =
            true;
        $("roomCode").value = packet.code;
        $("roomMessage").textContent =
          `Room ${packet.code} · ${packet.host ? "you are the host" : "the host starts the match"} · ${{ menu: "waiting", playing: "playing", ended: "ended", paused: "paused" }[packet.match.state] || packet.match.state}`;
        $("roomRoster").textContent = packet.players
          .map(
            (p) =>
              `${p.name} / ${TEAM_NAMES[p.team]}${p.host ? " (host)" : ""}`,
          )
          .join(" · ");
        $("createRoom").disabled =
          $("joinRoom").disabled =
          $("roomTeam").disabled =
          $("loadoutClass").disabled =
          $("startingWeapon").disabled =
          $("callsign").disabled =
            true;
        $("copyRoom").hidden = $("leaveRoom").hidden = false;
        $("startRoom").hidden = !packet.host;
        $("startRoom").disabled = packet.match.state === "playing";
        $("startRoom").textContent =
          packet.match.state === "ended"
            ? "Restart shared match"
            : "Start shared match";
        $("play").disabled = packet.match.state !== "playing";
        $("play").textContent = "Enter shared match";
        $("restart").disabled = !packet.host;
        $("restart").textContent = packet.host
          ? "Restart shared match"
          : "Waiting for host";
        game.networkLabel = `Room ${packet.code} · ${network.ping} ms`;
        if (
          packet.match.state === "playing" &&
          !input.active &&
          !localPaused &&
          $("menu").hidden &&
          $("end").hidden === false
        ) {
          $("end").hidden = true;
          $("menu").hidden = false;
        }
      },
      onDisconnect(reason) {
        if (document.pointerLockElement) document.exitPointerLock();
        $("pause").hidden =
          $("end").hidden =
          $("touch").hidden =
          $("hud").hidden =
            true;
        $("menu").hidden = false;
        $("roomMessage").textContent = reason || "Left the room.";
        $("play").disabled = true;
        for (const id of [
          "createRoom",
          "joinRoom",
          "roomTeam",
          "loadoutClass",
          "startingWeapon",
          "callsign",
          "matchMode",
          "matchMap",
          "mapPicker",
        ])
          $(id).disabled = false;
        $("copyRoom").hidden =
          $("startRoom").hidden =
          $("leaveRoom").hidden =
            true;
      },
    });
    async function joinRoom(create) {
      localPaused = false;
      $("createRoom").disabled = $("joinRoom").disabled = true;
      try {
        await network.join(
          {
            code: $("roomCode").value.trim(),
            mode: game.mode,
            map: game.mapId,
            team: Number($("roomTeam").value),
            name: settings.values.callsign || "You",
            classId: selectedClass,
            weapon: selectedWeapon,
            primary: selectedPrimary,
          },
          create,
        );
      } catch (error) {
        $("roomMessage").textContent = error.message;
        $("createRoom").disabled = $("joinRoom").disabled = false;
      }
    }
    $("leaveRoom").onclick = menu;
    $("createRoom").onclick = () => joinRoom(true);
    $("joinRoom").onclick = () => joinRoom(false);
    async function startShared() {
      try {
        await network.request("start");
      } catch (error) {
        $("roomMessage").textContent = error.message;
      }
    }
    $("startRoom").onclick = startShared;
    $("restart").onclick = async () => {
      await startShared();
      $("end").hidden = true;
      $("menu").hidden = false;
      localPaused = false;
    };
    $("back").textContent = $("endMenu").textContent = "Leave room";
    $("copyRoom").onclick = async () => {
      const url = new URL(location.href);
      url.searchParams.set("room", network.code);
      url.searchParams.delete("debug");
      try {
        await navigator.clipboard.writeText(url.href);
        $("roomMessage").textContent = "Invite link copied.";
      } catch {
        $("roomMessage").textContent = `Send friends this link: ${url.href}`;
      }
    };
    setInterval(() => network.send(), 1000 / 30);
    window.addEventListener("pagehide", () => {
      if (network.token)
        fetch("/api/leave", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + network.token,
          },
          body: "{}",
          keepalive: true,
        }).catch(() => {});
    });
  }
  controls();
  window.addEventListener("resize", orientation);
  window.addEventListener("orientationchange", orientation);
  // Suspend rendering while GPU resources are invalid; restore them before allowing play.
  $("canvas").addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    contextLost = true;
    pause("Graphics context lost. Waiting for the browser to restore it…");
  });
  $("canvas").addEventListener("webglcontextrestored", () => {
    try {
      renderer.initialize();
      contextLost = false;
      $("pauseReason").textContent = "Graphics restored. Resume when ready.";
    } catch (e) {
      fatal(e);
    }
  });
  const footsteps = new FootstepTracker();
  const impacts = new ImpactTracker();
  let last = performance.now(),
    accumulator = 0,
    hudTime = 0,
    idleRenderTime = 0;
  const fixed = 1 / 60;
  // Use wall time for presentation and bounded fixed steps for deterministic gameplay.
  function frame(now) {
    requestAnimationFrame(frame);
    if (!frameDue(now - last, settings.values.limitFps)) return;
    const raw = (now - last) / 1000;
    last = now;
    if (document.hidden || contextLost) {
      accumulator = 0;
      return;
    }
    if (game.match.state === "playing") {
      quality.update(raw);
      timings.frame(raw);
      accumulator += Math.min(raw, 0.25);
      const updateStart = performance.now();
      // Catch up simulation ticks without tying movement speed to monitor refresh rate.
      while (accumulator >= fixed) {
        if (!network) game.update(fixed, settings.aim);
        else {
          game.match.intro = Math.max(0, game.match.intro - fixed);
          game.hit = Math.max(0, game.hit - fixed);
          game.hurt = Math.max(0, game.hurt - fixed);
        }
        accumulator -= fixed;
      }
      timings.add("update", performance.now() - updateStart);
    } else accumulator = 0;
    // Online end snapshots arrive asynchronously, outside the local tick loop.
    if (game.match.state === "ended" && $("menu").hidden && $("end").hidden) {
      input.active = false;
      input.clear();
      if (document.pointerLockElement) document.exitPointerLock();
      $("touch").hidden = $("pause").hidden = true;
      $("end").hidden = false;
      localPaused = false;
      hud.end(game);
      // Either team or neither: the results sheet takes the winner's colour.
      $("end").dataset.winner = String(game.match.winner);
    }
    if (network && game.match.state === "playing") network.updateView(raw);
    // Camera and cast of the match opening; null once play is live.
    game.cinema =
      game.match.intro > 0 && $("menu").hidden
        ? matchIntro.frame(
            game,
            game.match.intro,
            renderer.customization?.fov || 83,
            document.body.classList.contains("reduced-motion") ||
              matchMedia("(prefers-reduced-motion: reduce)").matches,
          )
        : null;
    if (game.cinema) {
      // Presses made while watching must not fire or reload on the first live tick.
      input.actions.clear();
      input.dx = input.dy = 0;
    }
    document.body.classList.toggle("cinema", Boolean(game.cinema));
    // Static menus do not need a full-rate GPU loop.
    idleRenderTime += raw;
    // Behind the setup screen nothing is visible, so one frame every few seconds is enough.
    const rest = $("menu").hidden ? 0.1 : 5;
    if (game.match.state === "playing" || idleRenderTime >= rest) {
      network?.renderActors(now);
      // Surround audio: the listener follows the camera; footsteps come from (interpolated) poses.
      if (game.match.state === "playing") {
        const p = game.renderPlayer || game.player,
          c = game.cinema;
        if (c)
          audio.setListener(
            c.camera.x,
            c.camera.y,
            c.camera.z,
            c.camera.yaw,
            c.camera.pitch,
          );
        else audio.setListener(p.x, p.y + p.eye, p.z, p.yaw, p.pitch);
        footsteps.update(
          c?.actors || game.renderActors || game.actors,
          c ? -1 : p.id,
          (kind, volume, source) => audio.play(kind, volume, 0, source),
        );
        impacts.update(game.effects, (kind, volume, source) =>
          audio.play(kind, volume, 0, source),
        );
      } else footsteps.clear();
      const renderStart = performance.now();
      const playing = game.match.state === "playing";
      renderer.render(game, quality, game.time, playing ? timings : null);
      if (playing) timings.add("render", performance.now() - renderStart);
      if (game.match.state === "playing") {
        hud.frame(game, renderer);
        // Incoming fire dulls what you hear as well as what you see.
        audio.setMuffle(
          game.player.alive ? (game.player.suppression || 0) * 0.85 : 0,
        );
      } else audio.setMuffle(0);
      idleRenderTime = 0;
    }
    // Throttle DOM updates separately from the rendering frame rate.
    hudTime += raw;
    if (hudTime > 0.05) {
      hud.update(game, quality, renderer, timings);
      if (input.touch) input.touchController.sync();
      hudTime = 0;
    }
  }
  requestAnimationFrame(frame);
  // Opt-in diagnostics for deterministic test harnesses; absent in normal URLs.
  if (new URLSearchParams(location.search).has("debug"))
    window.__arena = {
      game,
      network,
      input,
      renderer,
      quality,
      start,
      pause,
      resume,
      settings,
    };
  if ("serviceWorker" in navigator)
    window.addEventListener("load", () =>
      navigator.serviceWorker.register("./sw.js").catch(() => {}),
    );
} catch (e) {
  fatal(e);
}
