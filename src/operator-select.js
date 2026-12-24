// The operator screen: the selected operator at full height holding their class weapon, the
// other three behind, and portrait cards for the roster. Mission and Settings open in a drawer
// over it. It drives the existing #loadoutClass and #startingWeapon selects, so the game logic
// is unchanged.
import { drawOperator } from "./operator-render.js";
import { OPERATORS, OPERATOR_ORDER, weaponRatings } from "./operators.js";
import { SIDEARM, LOADOUTS } from "./loadouts.js";
import { WEAPONS } from "./weapons.js";

const $ = (id) => document.getElementById(id);

export function initOperatorSelect({ onMission = () => {} } = {}) {
  const select = $("loadoutClass"),
    list = $("operatorList"),
    stage = $("operatorStage");
  if (!select || !list || !stage) return { showTab() {}, refresh() {} };

  // ---- Roster: one portrait card per operator
  const tabs = new Map();
  for (const id of OPERATOR_ORDER) {
    const op = OPERATORS[id],
      tab = document.createElement("button");
    tab.type = "button";
    tab.className = "op-card";
    tab.setAttribute("role", "radio");
    tab.dataset.class = id;
    const name = document.createElement("strong");
    name.textContent = op.codename;
    const role = document.createElement("span");
    role.textContent = LOADOUTS[id].name;
    const gun = document.createElement("small");
    gun.textContent = WEAPONS[LOADOUTS[id].primary].label;
    const key = document.createElement("kbd");
    key.textContent = op.key;
    key.setAttribute("aria-hidden", "true");
    const portrait = document.createElement("canvas");
    portrait.width = portrait.height = 192;
    portrait.setAttribute("aria-hidden", "true");
    drawOperator(portrait, id, { view: "portrait", yaw: -0.35 });
    tab.append(portrait, name, role, gun, key);
    tab.setAttribute(
      "aria-label",
      `${op.codename}, ${LOADOUTS[id].name}, ${WEAPONS[LOADOUTS[id].primary].label}`,
    );
    tab.addEventListener("click", () => choose(id));
    list.append(tab);
    tabs.set(id, tab);
  }
  function choose(id, focus = false) {
    if (select.disabled || select.value === id) return;
    select.value = id;
    select.dispatchEvent(new Event("change", { bubbles: true }));
    if (focus) tabs.get(id).focus();
  }
  list.addEventListener("keydown", (e) => {
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[
      e.key
    ];
    if (!step) return;
    e.preventDefault();
    const i = OPERATOR_ORDER.indexOf(select.value);
    choose(
      OPERATOR_ORDER[
        (i + step + OPERATOR_ORDER.length) % OPERATOR_ORDER.length
      ],
      true,
    );
  });
  // Number keys 1-4 pick an operator while the setup screen is showing.
  document.addEventListener("keydown", (e) => {
    if (
      $("menu").hidden ||
      e.target.closest?.("input, select, textarea, dialog")
    )
      return;
    if (!$("opsDrawer").hidden) return;
    const id = OPERATOR_ORDER.find((k) => OPERATORS[k].key === e.key);
    if (id) choose(id, true);
  });

  // ---- Stage: drawn on demand at the canvas's display size; drag or arrow keys turn it.
  let yaw = -0.4,
    // Extra turn while a newly picked operator swings round to face the player.
    swing = 0,
    drag = null,
    queued = 0;
  const plate = stage.parentElement;
  function size() {
    const r = stage.getBoundingClientRect(),
      dpr = Math.min(2, window.devicePixelRatio || 1),
      w = Math.max(1, Math.round(r.width * dpr)),
      h = Math.max(1, Math.round(r.height * dpr));
    if (stage.width !== w || stage.height !== h) {
      stage.width = w;
      stage.height = h;
    }
  }
  // Where the operator stands across the stage: midway between the roster and the weapon
  // panel, or centred when the panel stacks below on narrow screens.
  const frameX = () => {
    const c = $("panel-loadout").getBoundingClientRect(),
      r = stage.getBoundingClientRect();
    if (!r.width) return 0.4;
    const side = c.left > r.left + r.width * 0.45 && c.top < r.bottom - 40;
    return side ? ((c.left - r.left) / r.width) * 0.56 : 0.5;
  };
  function paint() {
    queued = 0;
    if ($("menu").hidden) return;
    size();
    const id = select.value;
    drawOperator(stage, id, {
      yaw: yaw + swing,
      // In a private room the uniform carries your team's colours.
      team: $("roomPanel").hidden ? 0 : Number($("roomTeam").value),
      weapon: Number($("startingWeapon").value) || LOADOUTS[id].primary,
      finish: $("finish").value,
      optic: $("optic").value,
      frameX: frameX(),
      squad: OPERATOR_ORDER.filter((k) => k !== id),
    });
  }
  const repaint = () => {
    if (!queued) queued = requestAnimationFrame(paint);
  };
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  function turnIn() {
    if (still.matches || document.body.classList.contains("reduced-motion"))
      return;
    const from = performance.now(),
      step = (now) => {
        const left = 1 - Math.min(1, (now - from) / 280);
        swing = -0.9 * left ** 3;
        paint();
        if (left) requestAnimationFrame(step);
      };
    requestAnimationFrame(step);
  }
  stage.addEventListener("pointerdown", (e) => {
    drag = e.clientX;
    stage.setPointerCapture(e.pointerId);
  });
  stage.addEventListener("pointermove", (e) => {
    if (drag === null) return;
    yaw -= (e.clientX - drag) * 0.012;
    drag = e.clientX;
    repaint();
  });
  const release = () => (drag = null);
  stage.addEventListener("pointerup", release);
  stage.addEventListener("pointercancel", release);
  stage.addEventListener("keydown", (e) => {
    const turn = { ArrowLeft: 0.2, ArrowRight: -0.2 }[e.key];
    if (!turn) return;
    e.preventDefault();
    yaw += turn;
    repaint();
  });
  new ResizeObserver(repaint).observe(plate);
  new MutationObserver(() => !$("menu").hidden && repaint()).observe(
    $("menu"),
    {
      attributes: true,
      attributeFilter: ["hidden"],
    },
  );
  for (const id of ["startingWeapon", "finish", "optic", "roomTeam"])
    $(id).addEventListener("change", () => {
      renderKit();
      repaint();
    });

  // ---- Kit read-outs follow the class and weapon selects.
  function renderKit() {
    const index = Number($("startingWeapon").value);
    const dl = $("weaponRatings");
    dl.replaceChildren();
    if (!Number.isInteger(index)) return;
    for (const { label, value } of weaponRatings(index)) {
      const dt = document.createElement("dt"),
        dd = document.createElement("dd"),
        bar = document.createElement("i");
      dt.textContent = label;
      bar.style.setProperty("--v", value.toFixed(3));
      dd.append(bar);
      dd.setAttribute(
        "aria-label",
        `${label} ${Math.round(value * 100)} of 100`,
      );
      dl.append(dt, dd);
    }
    const pistol = WEAPONS[SIDEARM];
    $("sidearmInfo").textContent =
      `${pistol.label} · ${pistol.magazine} rounds`;
  }
  function sync() {
    const id = select.value,
      op = OPERATORS[id];
    for (const [k, tab] of tabs) {
      const on = k === id;
      tab.setAttribute("aria-checked", String(on));
      tab.tabIndex = on ? 0 : -1;
      tab.disabled = select.disabled && !on;
    }
    $("operatorName").textContent = op.codename;
    $("operatorRole").textContent = op.role;
    stage.dataset.class = id;
    renderKit();
    repaint();
  }
  select.addEventListener("change", () => {
    sync();
    turnIn();
  });
  new MutationObserver(sync).observe(select, {
    attributes: true,
    attributeFilter: ["disabled"],
  });
  sync();

  // ---- Operator / Mission / Settings: the stage is the operator view; the other two open
  // in the drawer over it.
  const names = ["loadout", "mission", "settings"];
  function showTab(name, focus = false) {
    for (const t of names) {
      const tab = $("tab-" + t),
        on = t === name;
      tab.setAttribute("aria-selected", String(on));
      tab.tabIndex = on ? 0 : -1;
      if (t !== "loadout") $("panel-" + t).hidden = !on;
      if (on && focus) tab.focus();
    }
    $("opsDrawer").hidden = name === "loadout";
    if (name === "mission") onMission();
    repaint();
  }
  for (const t of names)
    $("tab-" + t).addEventListener("click", () => showTab(t));
  $("closeDrawer").addEventListener("click", () => showTab("loadout", true));
  document.querySelector(".ops-tabs").addEventListener("keydown", (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const i = names.findIndex(
      (t) => $("tab-" + t).getAttribute("aria-selected") === "true",
    );
    showTab(names[(i + step + names.length) % names.length], true);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !$("menu").hidden && !$("opsDrawer").hidden) {
      showTab("loadout", true);
    }
  });
  return { showTab, refresh: sync };
}
