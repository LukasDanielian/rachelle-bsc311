import {
  records,
  getValue,
  save,
  gradeWritten,
  connected,
  pairingLink,
  pair,
  sync,
  syncLabel,
} from "./progress.js";
const main = document.querySelector("main"),
  modal = document.querySelector("#pair"),
  notice = document.querySelector("#notice");
const lectures = {
  23: [
    "Antimicrobial resistance",
    "Public health, antibiotic discovery, and phage therapy",
  ],
  24: [
    "Metal respiration",
    "Electron acceptors and electron transfer in Shewanella",
  ],
  25: [
    "Oxygenic phototrophs",
    "Cyanobacteria, photosynthesis, and cell differentiation",
  ],
  26: [
    "Anoxygenic phototrophs",
    "Purple bacteria, green bacteria, and heliobacteria",
  ],
  27: ["Sulfur reduction", "Dissimilative sulfate and sulfur reducers"],
  28: ["Sulfide oxidation", "Sulfur oxidizers and microbial partnerships"],
  29: [
    "The nitrogen cycle",
    "Nitrogen transformations and the microbes behind them",
  ],
  30: [
    "Predators and chemotrophs",
    "Bacterial predation, iron oxidation, and methylotrophy",
  ],
  31: ["Bacterial form", "Spiral, budding, stalked, and sheathed bacteria"],
  32: [
    "Bacterial phylogeny",
    "Proteobacteria, Firmicutes, Tenericutes, and Actinobacteria",
  ],
};
const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
let renderedTicket = null;
let questions = [],
  lookup = new Map(),
  ephemeral = null,
  busy = false,
  selfCheck = false,
  error = "",
  page = 0,
  search = "",
  bankLecture = "all",
  bankStatus = "all",
  busyTicket = null;
const byLecture = Object.entries(lectures);
const view = () =>
  ["practice", "bank", "slides", "progress"].includes(location.hash.slice(1))
    ? location.hash.slice(1)
    : "practice";
const state = () => getValue("session") || ephemeral;
const attempts = () =>
  Array.from(records.entries())
    .filter(([k]) => k.startsWith("attempt:"))
    .map(([, row]) => row.v)
    .sort((a, b) => b.at - a.at);
function totals() {
  const m = new Map();
  for (const a of attempts())
    if (a.score === 2) m.set(a.q, (m.get(a.q) || 0) + 1);
  return m;
}
const hidden = (id) => getValue("hidden:" + id) === true;
const kind = (q) =>
  !q.choices
    ? "Short answer"
    : q.choices.length === 2
      ? "True / false"
      : "Multiple choice";
const fmt = (f) =>
  ({
    all: "All question types",
    choice: "Multiple choice",
    tf: "True / false",
    short: "Short answer",
  })[f];
const match = (q, lec, f) =>
  (lec === "all" || q.lecture === Number(lec)) &&
  (f === "all" ||
    (f === "short"
      ? !q.choices
      : f === "tf"
        ? q.choices?.length === 2
        : q.choices?.length === 4));
const countLabel = (n, str) => n + " " + str + (n === 1 ? "" : "s");
function shuffle(a) {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    let j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}
function lectureOptions(v) {
  return (
    '<option value="all">All lectures</option>' +
    byLecture
      .map(
        ([n, [title]]) =>
          '<option value="' +
          n +
          '" ' +
          (String(v) === n ? "selected" : "") +
          ">" +
          n +
          " · " +
          esc(title) +
          "</option>",
      )
      .join("")
  );
}
function choose(lec = "all", filter = "all", previous = "", specific = "") {
  const t = totals(),
    eligible = questions.filter(
      (q) => match(q, lec, filter) && !hidden(q.id) && (t.get(q.id) || 0) < 2,
    );
  const prior = attempts(),
    latest = new Map();
  for (const a of prior) if (!latest.has(a.q)) latest.set(a.q, a);
  let pool = eligible.filter((q) => q.id !== previous);
  if (!pool.length) pool = eligible;
  // Revisit missed material between new items, without immediately repeating it.
  const missed = pool.filter(
    (q) => latest.has(q.id) && latest.get(q.id).score < 2,
  );
  const newQuestions = pool.filter((q) => !latest.has(q.id));
  if (missed.length && Math.random() < 0.35) pool = missed;
  else if (newQuestions.length && Math.random() < 0.65) pool = newQuestions;
  const q = specific
    ? lookup.get(specific)
    : pool[Math.floor(Math.random() * pool.length)];
  return {
    q: q?.id || "",
    lec: String(lec),
    filter,
    ticket: crypto.randomUUID(),
    order: q?.choices
      ? q.choices.length === 2
        ? q.choices
            .map((s, i) => [s, i])
            .sort((a, b) => b[0].localeCompare(a[0]))
            .map((x) => x[1])
        : shuffle(q.choices.map((_, i) => i))
      : [],
    choice: null,
    draft: "",
    done: false,
  };
}
function setSession(s) {
  ephemeral = s;
  save("session", s);
}
function go(lec = "all", filter = "all", specific = "") {
  setSession(choose(lec, filter, state()?.q, specific));
  error = "";
  selfCheck = false;
  if (view() !== "practice") location.hash = "practice";
  else render();
}
function toast(msg) {
  notice.textContent = msg;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => (notice.textContent = ""), 3000);
}
function refs(q) {
  return (
    '<div class="source"><strong>Where this is taught</strong> ' +
    q.pages
      .map(
        (p) =>
          '<a target="_blank" rel="noopener noreferrer" href="slides/lecture-' +
          q.lecture +
          ".pdf#page=" +
          p +
          '">Lecture ' +
          q.lecture +
          " · slide " +
          p +
          "</a>",
      )
      .join("") +
    "</div>"
  );
}
function questionFigures(q) {
  return (q.figures || [])
    .map(({ src, alt, page, width, height }) => {
      const file = esc(src);
      const source = "Lecture " + q.lecture + " · slide " + page;
      return `<figure class="question-figure">
        <img src="${file}" alt="${esc(alt)}" width="${width}" height="${height}">
        <figcaption><span>${source}</span>
          <a href="${file}" target="_blank" rel="noopener noreferrer" aria-label="Enlarge figure from ${source}">Enlarge figure</a>
        </figcaption>
      </figure>`;
    })
    .join("");
}
function button(action, text, cls = "quiet", attrs = "") {
  return (
    '<button class="' +
    cls +
    '" data-act="' +
    action +
    '" ' +
    attrs +
    ">" +
    text +
    "</button>"
  );
}
function citeHero() {
  return '<section class="hero"><div class="intro"><div class="eyebrow">BSC 311 · University of Alabama</div><h1>Microbiology II</h1><p>Final exam practice · Lectures 23–32</p></div><figure class="micro"><img src="cyanobacteria.webp" alt="Filamentous cyanobacteria under fluorescence microscopy"><figcaption>Lecture 25 · Cyanobacteria</figcaption></figure></section>';
}
function questionCard(q, s) {
  if (!q)
    return (
      '<article class="card empty"><h2>Pool complete</h2><p>Every available question in this pool has been mastered or removed.</p><div class="actions">' +
      button("all", "Practice all lectures", "btn") +
      '<a class="quiet" href="#bank">Review question bank</a></div></article>'
    );
  const previous = s.done ? getValue("attempt:" + s.ticket) : null;
  const n = Math.min(totals().get(q.id) || 0, 2);
  const choices = q.choices
    ? '<div class="choices" role="radiogroup" aria-labelledby="question-title">' +
      s.order
        .map(
          (idx, i) =>
            '<label class="option ' +
            (s.done
              ? idx === 0
                ? "right"
                : idx === s.choice
                  ? "wrong"
                  : ""
              : "") +
            '"><input type="radio" name="answer" value="' +
            idx +
            '" ' +
            (s.choice === idx ? "checked " : "") +
            (s.done ? "disabled" : "") +
            '><span class="letter">' +
            String.fromCharCode(65 + i) +
            "</span><span>" +
            esc(q.choices[idx]) +
            "</span></label>",
        )
        .join("") +
      "</div>"
    : '<label for="draft" class="small">Your answer</label><textarea id="draft" class="written" maxlength="2500" placeholder="A sentence or two is plenty." ' +
      (s.done || busy ? "disabled" : "") +
      ">" +
      esc(s.draft) +
      "</textarea>";
  const result = previous
    ? '<div class="feedback" role="status"><h3>' +
      ["Keep practicing", "Partly correct", "Correct"][previous.score] +
      " · " +
      previous.score +
      "/2</h3>" +
      (previous.feedback ? "<p>" + esc(previous.feedback) + "</p>" : "") +
      (q.choices && previous.score !== 2
        ? "<p><strong>Correct choice</strong> · " + esc(q.choices[0]) + "</p>"
        : "") +
      "<p>" +
      esc(q.answer) +
      "</p>" +
      refs(q) +
      "</div>"
    : "";
  const self =
    !s.done && selfCheck
      ? '<div class="feedback"><h3>Check your answer</h3><p>' +
        esc(q.answer) +
        "</p>" +
        refs(q) +
        '<div class="actions">' +
        [0, 1, 2]
          .map((v) =>
            button(
              "selfgrade",
              ["Missed it", "Partly correct", "Got it"][v],
              "quiet",
              'data-score="' + v + '"',
            ),
          )
          .join("") +
        "</div></div>"
      : "";
  const disabled = q.choices ? s.choice === null : !s.draft.trim();
  const check = q.choices ? "Check answer" : "Grade short answer";
  return (
    '<article class="card"><div class="qtop"><span class="pill">' +
    kind(q) +
    "</span><span>Lecture " +
    q.lecture +
    " · " +
    esc(lectures[q.lecture][0]) +
    '</span></div><h2 class="qtitle" id="question-title">' +
    esc(q.prompt) +
    "</h2>" +
    questionFigures(q) +
    choices +
    result +
    self +
    (error ? '<p class="hint error" role="alert">' + esc(error) + "</p>" : "") +
    '<div class="actions">' +
    (s.done
      ? button("next", "Next question", "btn")
      : button(
          "check",
          busy ? "Grading…" : check,
          "btn",
          disabled || busy || selfCheck ? "disabled" : "",
        ) +
        (!q.choices && !selfCheck
          ? button(
              "reveal",
              "Self-check",
              "quiet",
              disabled || busy ? "disabled" : "",
            )
          : "") +
        button("next", "Skip", "text-button", busy ? "disabled" : "")) +
    '</div><div class="qtail"><span class="meta">' +
    n +
    " of 2 correct for mastery</span>" +
    button(
      "hide",
      hidden(q.id) ? "Restore question" : "Remove question",
      "text-button",
      'data-id="' + q.id + '" ' + (busy ? "disabled" : ""),
    ) +
    "</div></article>"
  );
}
function practice() {
  if (!state()) ephemeral = choose();
  const s = state(),
    q = lookup.get(s.q),
    t = totals();
  renderedTicket = s.ticket;
  const pool = questions.filter(
      (q) => !hidden(q.id) && match(q, s.lec, s.filter),
    ),
    mastered = pool.filter((q) => (t.get(q.id) || 0) >= 2).length;
  main.innerHTML =
    citeHero() +
    '<div class="layout">' +
    questionCard(q, s) +
    '<aside><section class="panel"><h2>Practice pool</h2><label>Lecture<select id="lecture">' +
    lectureOptions(s.lec) +
    '</select></label><label>Question type<select id="format">' +
    ["all", "choice", "tf", "short"]
      .map(
        (v) =>
          '<option value="' +
          v +
          '" ' +
          (s.filter === v ? "selected" : "") +
          ">" +
          fmt(v) +
          "</option>",
      )
      .join("") +
    '</select></label><p class="hint">' +
    countLabel(pool.length, "question") +
    ' in this pool</p></section><section class="panel"><h2>Mastery</h2><div class="statline"><strong>' +
    mastered +
    ' <span class="small">/ ' +
    pool.length +
    '</span></strong><span class="small">mastered</span></div><div class="track"><i style="width:' +
    (mastered / (pool.length || 1)) * 100 +
    '%"></i></div><p class="small">Two correct answers retire a question. You can revisit it in the bank.</p><a class="text-button" href="#progress">View progress</a></section>' +
    (connected()
      ? ""
      : '<section class="panel"><h2>Study on any device</h2><p class="small">Connect your private study link to keep your place between your phone and laptop.</p>' +
        button("pair", "Connect progress", "text-button") +
        "</section>") +
    "</aside></div>";
}
function head(label, title, desc) {
  return (
    '<div class="viewhead"><div class="eyebrow">' +
    label +
    '</div><h1 class="view-title">' +
    title +
    '</h1><p class="small">' +
    desc +
    "</p></div>"
  );
}
function bank() {
  main.innerHTML =
    head(
      "BSC 311",
      "Question bank",
      countLabel(questions.length, "question") + " across ten lectures.",
    ) +
    '<div class="filter"><label>Search questions<input id="search" class="search" type="search" value="' +
    esc(search) +
    '" placeholder="Search by term or question"></label><label>Lecture<select id="bank-lecture">' +
    lectureOptions(bankLecture) +
    '</select></label><label>Show<select id="bank-status">' +
    ["all", "active", "mastered", "removed"]
      .map(
        (x) =>
          '<option value="' +
          x +
          '" ' +
          (x === bankStatus ? "selected" : "") +
          ">" +
          x[0].toUpperCase() +
          x.slice(1) +
          "</option>",
      )
      .join("") +
    '</select></label></div><div id="bank-list"></div>';
  bankList();
}
function bankList() {
  const t = totals(),
    filtered = questions.filter(
      (q) =>
        (bankLecture === "all" || q.lecture === +bankLecture) &&
        (!search ||
          (q.prompt + " " + lectures[q.lecture][0])
            .toLowerCase()
            .includes(search.toLowerCase())) &&
        (bankStatus === "all" ||
          (bankStatus === "removed"
            ? hidden(q.id)
            : !hidden(q.id) &&
              (bankStatus === "mastered"
                ? (t.get(q.id) || 0) >= 2
                : (t.get(q.id) || 0) < 2))),
    );
  const pages = Math.max(1, Math.ceil(filtered.length / 20));
  page = Math.min(page, pages - 1);
  document.querySelector("#bank-list").innerHTML =
    '<p class="meta">' +
    countLabel(filtered.length, "match").replace("matchs", "matches") +
    "</p>" +
    filtered
      .slice(page * 20, page * 20 + 20)
      .map(
        (q) =>
          '<article class="bank-row"><div><div class="meta">Lecture ' +
          q.lecture +
          " · " +
          kind(q) +
          " · " +
          (hidden(q.id)
            ? "Removed"
            : (t.get(q.id) || 0) >= 2
              ? "Mastered"
              : Math.min(t.get(q.id) || 0, 2) + "/2 correct") +
          "</div><p>" +
          esc(q.prompt) +
          '</p></div><div class="row">' +
          button("openq", "Practice", "quiet", 'data-id="' + q.id + '"') +
          button(
            "hide",
            hidden(q.id) ? "Restore" : "Remove",
            "text-button",
            'data-id="' + q.id + '"',
          ) +
          "</div></article>",
      )
      .join("") +
    '<div class="actions">' +
    button("prevpage", "Previous", "quiet", page === 0 ? "disabled" : "") +
    '<span class="small">Page ' +
    (page + 1) +
    " of " +
    pages +
    "</span>" +
    button("nextpage", "Next", "quiet", page === pages - 1 ? "disabled" : "") +
    "</div>";
}
function slides() {
  main.innerHTML =
    head(
      "Reference library",
      "Lecture slides",
      "Open a lecture PDF or practice its questions.",
    ) +
    '<div class="deckgrid">' +
    byLecture
      .map(
        ([n, [name, desc]]) =>
          '<article class="deck"><div class="label">Lecture ' +
          n +
          "</div><h2>" +
          esc(name) +
          '</h2><p class="meta">' +
          esc(desc) +
          '</p><div class="row"><a class="btn-link" href="slides/lecture-' +
          n +
          '.pdf" target="_blank" rel="noopener noreferrer">Open slides</a>' +
          button(
            "lecture",
            "Practice " +
              questions.filter((q) => q.lecture === +n).length +
              " questions",
            "text-button",
            'data-lecture="' + n + '"',
          ) +
          "</div>" +
          (n === "23"
            ? '<p class="hint">The file is labeled 23. Its title slide reads “Lecture 22.”</p>'
            : "") +
          "</article>",
      )
      .join("") +
    "</div>";
}
function progress() {
  const a = attempts(),
    t = totals(),
    mastered = questions.filter(
      (q) => (t.get(q.id) || 0) >= 2 && !hidden(q.id),
    ).length,
    removed = questions.filter((q) => hidden(q.id)).length;
  main.innerHTML =
    head(
      "Study record",
      "Your progress",
      connected()
        ? "Rachelle’s private study profile."
        : "Connect your private study link to save across devices.",
    ) +
    '<div class="metrics">' +
    [
      [a.length, "Attempts"],
      [mastered, "Mastered"],
      [removed, "Removed"],
    ]
      .map(
        ([v, l]) =>
          '<div class="metric"><strong>' +
          v +
          "</strong><span>" +
          l +
          "</span></div>",
      )
      .join("") +
    '</div><div class="twocol"><section class="panel"><h2>By lecture</h2>' +
    byLecture
      .map(([n, [name]]) => {
        const qs = questions.filter((q) => q.lecture == n && !hidden(q.id));
        const num = qs.filter((q) => (t.get(q.id) || 0) >= 2).length;
        return (
          '<div class="statline"><span>' +
          n +
          " · " +
          esc(name) +
          '</span><span class="small">' +
          num +
          "/" +
          qs.length +
          '</span></div><div class="track"><i style="width:' +
          (100 * num) / (qs.length || 1) +
          '%"></i></div>'
        );
      })
      .join("") +
    '</section><section class="panel"><h2>Recent answers</h2>' +
    (a.length
      ? '<ol class="history">' +
        a
          .slice(0, 14)
          .map(
            (x) =>
              '<li><span class="meta">' +
              new Date(x.at).toLocaleDateString(undefined, {
                month: "short",
                day: "numeric",
              }) +
              " · " +
              esc(x.method) +
              " · " +
              x.score +
              "/2</span><p>" +
              esc(lookup.get(x.q)?.prompt || x.q) +
              "</p></li>",
          )
          .join("") +
        "</ol>"
      : '<p class="small">Your first graded answer will appear here.</p>') +
    '</section></div><div class="actions">' +
    button(
      "pair",
      connected() ? "Connect another device" : "Connect cloud progress",
      "btn",
    ) +
    button("removed", "Review removed questions") +
    "</div>";
}
function render() {
  if (!questions.length) return;
  for (const a of document.querySelectorAll("nav a")) {
    if (a.hash === "#" + view()) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  }
  ({ practice, bank, slides, progress })[view()]();
  syncUI();
}
function syncUI() {
  document.querySelector("#connection").textContent =
    syncLabel() + (connected() ? " · Devices" : " · Connect");
}
function showPair() {
  const body = document.querySelector("#pair-body");
  body.innerHTML = connected()
    ? '<h2>Connect another device</h2><p>Open your private link on the other device to bring over your progress. Anyone with the link can access this study profile.</p><label class="hint">Private study link<input readonly class="code" id="private-link"></label><div class="actions">' +
      button("copy", "Copy private link", "btn") +
      "</div>"
    : '<h2>Connect your progress</h2><p>Paste the private study link or code from Luke. Your answers, drafts, and removed questions will sync across devices.</p><form id="pair-form"><label class="hint">Private link or code<input class="code" id="pass" required autocomplete="off" autocapitalize="none" spellcheck="false"></label><p class="hint error" id="pair-error" role="alert"></p><button class="btn">Connect device</button></form>';
  if (connected())
    document.querySelector("#private-link").value = pairingLink();
  if (!modal.open) modal.showModal();
}
function finish(s, score, feedback, method) {
  if (getValue("attempt:" + s.ticket)) return;
  save("attempt:" + s.ticket, {
    q: s.q,
    at: Date.now(),
    score,
    feedback,
    method,
    answer: s.draft || "",
    choice: s.choice,
  });
  if (state()?.ticket === s.ticket) setSession({ ...s, done: true });
  selfCheck = false;
  error = "";
  render();
}
async function check() {
  const s = state(),
    q = lookup.get(s?.q);
  if (!q || s.done || busy) return;
  if (q.choices) {
    if (s.choice !== null) finish(s, s.choice === 0 ? 2 : 0, "", "Answer key");
    return;
  }
  if (!s.draft.trim()) return;
  if (!connected()) {
    showPair();
    return;
  }
  busy = true;
  busyTicket = s.ticket;
  error = "";
  render();
  try {
    const g = await gradeWritten(s.q, s.draft);
    finish(s, g.score, g.feedback, "OpenRouter");
  } catch (e) {
    error = e.message;
  } finally {
    busy = false;
    busyTicket = null;
    render();
  }
}
document.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-act]");
  if (!b) return;
  const act = b.dataset.act,
    s = state();
  if (act === "check") await check();
  if (act === "next") go(s.lec, s.filter);
  if (act === "all") go();
  if (act === "openq") go("all", "all", b.dataset.id);
  if (act === "lecture") go(b.dataset.lecture);
  if (act === "hide") {
    const id = b.dataset.id,
      rem = !hidden(id);
    save("hidden:" + id, rem);
    if (rem && view() === "practice" && s.q === id) go(s.lec, s.filter);
    else render();
    toast(
      rem
        ? "Removed from practice. Restore it in the question bank."
        : "Question restored.",
    );
  }
  if (act === "prevpage" || act === "nextpage") {
    page += act === "nextpage" ? 1 : -1;
    bankList();
    main.scrollIntoView();
  }
  if (act === "removed") {
    bankStatus = "removed";
    page = 0;
    location.hash = "bank";
  }
  if (act === "reveal") {
    selfCheck = true;
    error = "";
    render();
  }
  if (act === "selfgrade") finish(s, Number(b.dataset.score), "", "Self-check");
  if (act === "pair") showPair();
  if (act === "copy") {
    const i = document.querySelector("#private-link");
    try {
      await navigator.clipboard.writeText(i.value);
      toast("Private link copied");
    } catch {
      i.select();
      toast("Select Copy to copy the private link");
    }
  }
});
document.addEventListener("change", (e) => {
  if (e.target.name === "answer") {
    setSession({ ...state(), choice: Number(e.target.value) });
    document.querySelector('[data-act="check"]').disabled = false;
  }
  if (e.target.id === "lecture") go(e.target.value, state().filter);
  if (e.target.id === "format") go(state().lec, e.target.value);
  if (e.target.id === "bank-lecture") {
    bankLecture = e.target.value;
    page = 0;
    bankList();
  }
  if (e.target.id === "bank-status") {
    bankStatus = e.target.value;
    page = 0;
    bankList();
  }
});
document.addEventListener("input", (e) => {
  if (e.target.id === "draft") {
    const draft = e.target.value;
    setSession({ ...state(), draft });
    for (const b of document.querySelectorAll(
      '[data-act="check"],[data-act="reveal"]',
    ))
      b.disabled = !draft.trim() || selfCheck;
  }
  if (e.target.id === "search") {
    search = e.target.value;
    page = 0;
    bankList();
  }
});
document.addEventListener("submit", async (e) => {
  if (e.target.id !== "pair-form") return;
  e.preventDefault();
  const submit = e.target.querySelector("button");
  submit.disabled = true;
  try {
    await pair(document.querySelector("#pass").value);
    modal.close();
    toast("Device connected");
    render();
  } catch (err) {
    document.querySelector("#pair-error").textContent = err.message;
  } finally {
    submit.disabled = false;
  }
});
document.querySelector("#connection").onclick = showPair;
window.addEventListener("syncstate", syncUI);
window.addEventListener("studyupdate", () => {
  if (busyTicket || document.activeElement?.id === "search") return;
  const current = state();
  const field = document.activeElement;
  if (
    field?.id === "draft" &&
    current?.ticket === renderedTicket &&
    !current.done
  ) {
    if (field.value !== current.draft) field.value = current.draft;
    return;
  }
  render();
});
window.addEventListener("hashchange", () => {
  error = "";
  selfCheck = false;
  render();
  scrollTo(0, 0);
});
try {
  const token = new URLSearchParams(location.hash.slice(1)).get("study");
  if (token)
    history.replaceState(
      null,
      "",
      location.pathname + location.search + "#practice",
    );
  const r = await fetch("questions.json?v=figures-1");
  if (!r.ok) throw Error("Question bank unavailable");
  questions = await r.json();
  lookup = new Map(questions.map((q) => [q.id, q]));
  if (token) {
    try {
      await pair(token);
    } catch (e) {
      toast(e.message);
    }
  } else if (connected()) await sync();
  render();
} catch {
  main.innerHTML =
    '<div class="empty"><h1>Can’t open the guide yet</h1><p>Check your connection and reload to try again.</p></div>';
}
