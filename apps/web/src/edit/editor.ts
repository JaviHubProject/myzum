import './editor.css';
import type { Invite, Locale, NewInvite, OwnedRepo, RepoCard, RepoDetails } from '@myzum/shared';
import type { User } from '../account.ts';
import { BRAND } from '../brand.ts';
import type { LiveView } from '../cards-view.ts';
import { h, proofOf, saveFile } from '../dom.ts';
import { STRINGS } from '../i18n.ts';
import { DRAFT_KEY, dropDraft, keepDraft, keptDraft } from '../kept.ts';
import { saveCode, savedCode } from '../live.ts';
import { applyTheme, palette } from '../theme.ts';
import {
  createInvite,
  deleteAccount,
  dropCrewKey,
  dropPlan,
  loadCrew,
  loadInvites,
  loadOffer,
  loadProject,
  loadProjects,
  loadRepos,
  newCrewCode,
  publish,
  publishState,
  removeInvite,
  saveDraft,
  sendCv,
  sendSheets,
} from './api.ts';
import type { Crew, CvInfo, Issue, Loaded, Made, Offer, Repos } from './api.ts';
import type { CrewDesk } from './ai.ts';
import {
  arrange,
  bringPrivate,
  bringRepo,
  furnish,
  History,
  halfRead,
  isBare,
  newProject,
  previewOf,
  starter,
} from './draft.ts';
import type { Draft } from './draft.ts';
import { button, Form } from './fields.ts';
import type { Guests } from './guests.ts';
import { fieldPath, panelOf, placeOf } from './panels.ts';
import type { Desk, Place } from './panels.ts';
import type { ReadPdf } from './pdf.ts';
import type { Picker } from './pick.ts';
import { Album, EditScene } from './scene.ts';
import { EDIT } from './strings.ts';

export interface EditorOptions {
  locale: Locale;
  user: User;
  local: boolean;
  /** Desde aquí también se publica: solo en el editor de tu equipo. */
  publish: boolean;
  platform: boolean;
  calm: boolean;
  loaded: Loaded;
  onLocale: () => Locale;
}

/** Hasta dónde sube un edificio mientras se lee su repo, y lo que tarda cada parte. */
const READING = 0.4;
const READING_MS = 2800;
const RISING_MS = 4200;

/** Editor de la ciudad: la escena de verdad y, al lado, un panel con lo que se está tocando. */
export function editorView(o: EditorOptions): LiveView {
  let { locale } = o;
  let s = EDIT[locale];
  let { revision, cvFile } = o.loaded;
  let draft: Draft = arrange(
    o.loaded.config ?? starter(o.user.login, o.local ? s.buildings.fresh : null),
  );
  let slug = o.loaded.config ? draft.page.slug : null;
  let saved = JSON.stringify(draft);
  let dirty = o.loaded.config === null;
  let saving = false;
  let publishing = false;
  // Quien llega por primera vez empieza eligiendo qué construir.
  const kept = o.local ? null : keptDraft(o.user.login, revision);
  const recovered = kept !== null && JSON.stringify(arrange(kept)) !== saved;
  const history = new History();
  if (recovered) {
    // Deshacer vuelve a lo guardado.
    history.keep(draft, '', 0);
    draft = kept;
    dirty = true;
  }
  /** Lo que se está editando queda en el navegador: irse no lo pierde. */
  let safe = recovered;
  /** En otra pestaña se ha guardado o se ha salido: no se vuelve a dejar copia. */
  let forgotten = false;
  const onStorage = (e: StorageEvent) => {
    if (e.key === DRAFT_KEY && e.newValue === null) [forgotten, safe] = [true, false];
  };
  const pick = !o.local && !draft.projects.length && o.loaded.config === null;
  let place: Place = { at: 'home', tab: 'buildings', ...(pick && { pick }) };
  /** El CV elegido antes de tener página donde dejarlo: sube al guardar. */
  let ready: ReadPdf | null = null;
  let cards: Picker['cards'] = null;
  let asked = false;
  const chosen = new Set<number>();
  const works = new Map<string, number>();
  /** Lo leído de cada repo: al deshacer, un edificio no se queda sin amueblar. */
  const read = new Map<number, RepoDetails>();
  let waiting = 0;
  let closed = false;
  let repos: Repos | null = null;
  const unread = new Set<number>();
  let invites: Invite[] | null = null;
  let team: Crew | null | undefined;
  let made: Made | null = null;
  const blank = (): NewInvite => ({ label: '', mode: 'full', days: 30 });
  let asking = blank();
  const form = new Form();
  const album = new Album(palette(draft.page.theme).accent);

  const status = h('p', { class: 'edit-status', role: 'status' });
  const top = h('header', { class: 'edit-top' });
  const panel = h('section', { class: 'edit-panel', 'aria-label': s.title });
  const el = h('main', { class: 'edit' });

  const scene = new EditScene({
    label: STRINGS[locale].city.scene,
    calm: o.calm,
    onTower: (i) => {
      const p = draft.projects[i];
      if (p && !works.has(p.id)) go({ at: 'project', id: p.id, tab: 'look' });
    },
    onAgent: (agent) => {
      if (place.at === 'project') go({ at: 'project', id: place.id, tab: 'people', agent });
    },
    onProjector: () => go({ at: 'home', tab: 'cv' }),
    onFail: () => say(s.no3d),
  });
  const undo = button('', back, 'undo');
  const save = button('', () => void store(), 'save');
  const out = button('', () => void show(), 'publish');
  const see = h('a', { class: 'see', href: '/' });
  let opening = false;
  // A su dueño, su ciudad se le abre con lo real: se hace un código para él si no tiene uno.
  see.addEventListener('click', (e) => {
    const plain = e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey;
    if (!plain || o.local || slug === null || savedCode(slug)) return;
    e.preventDefault();
    if (opening) return;
    opening = true;
    const to = `/p/${slug}`;
    void guests()
      .watch()
      .then((done) => {
        opening = false;
        if (!done) location.assign(to);
      });
  });
  const lang = button('', () => {
    locale = o.onLocale();
    s = EDIT[locale];
    dress();
    render();
  });

  /** Los textos de la barra, en el idioma elegido, y qué se puede pulsar. */
  function dress(): void {
    const other = locale === 'es' ? 'en' : 'es';
    lang.className = 'lang';
    lang.lang = other;
    lang.setAttribute('aria-label', STRINGS[locale].otherLanguage);
    lang.replaceChildren(other.toUpperCase());
    undo.replaceChildren(s.undo);
    save.replaceChildren(saving ? s.saving : s.save);
    see.replaceChildren(s.see);
    out.replaceChildren(s.publish.button);
    out.disabled = saving || publishing;
    see.hidden = slug === null;
    if (slug !== null) see.setAttribute('href', `/p/${slug}`);
    undo.disabled = history.empty;
    save.disabled = saving || !dirty;
    document.title = `${s.title} · ${BRAND}`;
  }
  const say = (text: string) => status.replaceChildren(text);

  /** Dibuja la ciudad como quedaría. Un poco después: al escribir no hace falta en cada letra. */
  function preview(wait: number): void {
    clearTimeout(waiting);
    waiting = window.setTimeout(() => {
      const page = previewOf(draft, slug ?? 'mi-ciudad', cvFile?.pages ?? null);
      applyTheme(document.documentElement.style, palette(page.page.theme));
      const project =
        place.at === 'project' ? draft.projects.findIndex((p) => p.id === placeId()) : -1;
      const inside = place.at === 'project' && place.tab === 'people';
      const agent = place.at === 'project' ? (place.agent ?? null) : null;
      const room = place.at === 'project' ? (place.room ?? null) : null;
      const label = s.pick.label;
      scene.show({ page, locale, project, inside, agent, room, works: new Map(works), label });
    }, wait);
  }
  const placeId = () => (place.at === 'project' ? place.id : '');

  function keep(): void {
    if (o.local || forgotten) return;
    if (dirty) safe = keepDraft(o.user.login, revision, draft);
    else dropDraft();
  }

  function touched(): void {
    dirty = true;
    keep();
    say(s.unsaved);
    dress();
    preview(90);
  }

  function back(): void {
    const last = history.back();
    if (!last) return;
    draft = last;
    works.clear();
    dressBare();
    dirty = JSON.stringify(draft) !== saved;
    keep();
    say(dirty ? s.unsaved : '');
    dress();
    render();
    preview(0);
  }

  /** El panel, con lo que hubiera desplegado y el mismo sitio de la lista. */
  function render(): void {
    const { scrollTop } = panel;
    const open = [...panel.querySelectorAll('details')].map((x) => x.open);
    panel.replaceChildren(...panelOf(desk(), place));
    panel.querySelectorAll('details').forEach((x, i) => (x.open = open[i] ?? false));
    panel.scrollTop = scrollTop;
  }

  function go(to: Place): void {
    place = to;
    if (picking() && !asked) void look();
    // El código se enseña una vez: al salir de Invitados ya no está.
    if (to.at !== 'home' || to.tab !== 'guests') made = null;
    panel.replaceChildren(...panelOf(desk(), place));
    panel.scrollTop = 0;
    const chosen = to.at === 'project' && to.agent !== undefined ? '.person input' : 'h2';
    panel.querySelector<HTMLElement>(chosen)?.focus({ preventScroll: chosen === 'h2' });
    preview(0);
  }

  const desk = (): Desk => ({
    draft,
    locale,
    s,
    form,
    login: o.user.login,
    cvFile,
    cvReady: ready?.sheets.length ?? null,
    local: o.local,
    platform: o.platform,
    slug,
    repos,
    readRepo: (id) => void readRepo(id),
    unread,
    guests: o.local ? null : guests(),
    crew: o.local ? null : crew(),
    picker: o.local
      ? null
      : { cards, chosen, load: () => void look(), build, add: addPrivate, blank: blankProject },
    works,
    change: (key, how) => {
      history.keep(draft, key, Date.now());
      how();
      touched();
    },
    rebuild: (how) => {
      history.keep(draft, '', 0);
      how();
      render();
      touched();
    },
    go,
    say,
    tower: (shape) => album.tower(shape),
    person: (look) => album.person(look),
    piece: (kind) => album.piece(kind),
    sendCv: (file) => void uploadCv(file),
    download: () => saveFile(`${draft.page.slug}.myzum.json`, JSON.stringify(draft, null, 2)),
    upload: (file) => void restore(file),
    dropAccount: () => void dropAccount(),
  });

  const crew = (): CrewDesk => ({
    keys: team?.keys ?? [],
    plans: team?.plans ?? [],
    failed: team === null,
    live: () => see.click(),
    code: (projectId, ai) => newCrewCode(o.user, { projectId, ai }),
    look: async () => {
      const now = await loadCrew();
      // Un fallo suelto no borra lo que se sabía.
      if (closed || !now || JSON.stringify(now) === JSON.stringify(team)) return;
      team = now;
      render();
    },
    took: (projectId) => {
      if (team) team = { ...team, plans: team.plans.filter((x) => x.projectId !== projectId) };
      void dropPlan(o.user, projectId);
    },
    drop: (id) =>
      void dropCrewKey(o.user, id).then((done) => {
        if (!done) return say(s.crew.refused);
        if (team) team = { ...team, keys: team.keys.filter((k) => k.id !== id) };
        render();
        say(s.crew.dropped);
      }),
  });

  const guests = (): Guests => ({
    invites,
    made,
    asking,
    create: () => {
      asking.label = asking.label.trim();
      if (!asking.label) return say(s.guests.needsName);
      void invite(asking).then((done) => {
        if (!done) return;
        made = done;
        asking = blank();
        say('');
        render();
        panel.querySelector<HTMLElement>('.made button')?.focus();
      });
    },
    remove: (id) =>
      void removeInvite(o.user, id).then((done) => {
        if (!done) return say(s.guests.failed);
        invites = invites?.filter((i) => i.id !== id) ?? null;
        if (made?.invite.id === id) made = null;
        say(s.guests.dropped);
        render();
      }),
    copy: (text) =>
      void navigator.clipboard.writeText(text).then(
        () => say(s.guests.copied),
        () => say(s.guests.copyFailed),
      ),
    watch: async () => {
      // Los suyos no se acumulan: ocupan el sitio de los de sus invitados.
      const own = (invites ?? []).filter((i) => i.label === s.guests.me);
      for (const { id } of own.slice(2)) {
        if (await removeInvite(o.user, id)) invites = invites?.filter((i) => i.id !== id) ?? null;
      }
      return invite({ label: s.guests.me, mode: 'full', days: 1 }).then((done) => {
        if (!done || slug === null) return false;
        // Sin pasar por la dirección: el historial la guardaría.
        saveCode(slug, done.code);
        location.assign(`/p/${slug}`);
        return true;
      });
    },
  });

  /** Crea un código. Null si no se ha podido, y ya se ha dicho por qué. */
  async function invite(what: NewInvite): Promise<Made | null> {
    const done = await createInvite(o.user, what);
    if (done === null || done === 'too_many') {
      say(done === null ? s.guests.failed : s.guests.tooMany);
      return null;
    }
    invites = [done.invite, ...(invites ?? [])];
    return done;
  }

  /** Lo que no hace falta para empezar a editar. */
  async function loadRest(): Promise<void> {
    [repos, invites, team] = await Promise.all([loadRepos(), loadInvites(), loadCrew()]);
    if (closed) return;
    const waiting =
      (place.at === 'home' && (place.tab === 'guests' || place.tab === 'buildings')) ||
      (place.at === 'project' && (place.tab === 'github' || place.tab === 'people'));
    if (waiting) render();
  }

  const dressBare = () => {
    for (const project of draft.projects) {
      for (const source of project.sources) {
        const known = source.connector === 'github' && read.get(source.repoId);
        if (known && isBare(project, known.id)) furnish(project, known);
      }
    }
  };

  /** Los repos públicos entre los que elegir. */
  async function look(): Promise<void> {
    asked = true;
    cards = null;
    if (picking()) render();
    cards = (await loadProjects()) ?? 'failed';
    if (!closed && picking()) render();
  }
  const picking = () => place.at === 'home' && place.pick === true;
  const home = () => place.at === 'home' && place.tab === 'buildings' && !place.pick;

  function blankProject(): void {
    history.keep(draft, '', 0);
    const p = newProject(draft, s.buildings.fresh);
    touched();
    go({ at: 'project', id: p.id, tab: 'facts' });
  }

  /** De uno privado ya se sabe todo lo que se puede saber: falta el nombre, que lo pone su dueño. */
  function addPrivate(repo: OwnedRepo): void {
    history.keep(draft, '', 0);
    const p = bringPrivate(draft, repo, s.buildings.fresh);
    touched();
    go({ at: 'project', id: p.id, tab: 'facts' });
    say(s.pick.added);
  }

  /** Los edificios se levantan mientras llega lo que hay que poner en cada uno. */
  function build(list: readonly RepoCard[]): void {
    history.keep(draft, '', 0);
    const started = list.map((card) => ({ card, id: bringRepo(draft, card).id }));
    for (const { id } of started) works.set(id, READING);
    chosen.clear();
    touched();
    go({ at: 'home', tab: 'buildings' });
    say(s.pick.working(started.length));
    started.forEach(({ card, id }, i) => void raise(card, id, i * 500));
  }
  const pause = (ms: number) => new Promise((next) => setTimeout(next, o.calm ? 0 : ms));
  async function raise(card: RepoCard, id: string, after: number): Promise<void> {
    // La obra no corre más de lo que se puede ver, aunque GitHub conteste al momento.
    const [details] = await Promise.all([loadProject(card.id), pause(READING_MS + after)]);
    if (closed) return;
    if (details && details !== 'gone') read.set(card.id, details);
    dressBare();
    // Se ha deshecho o se ha cargado una copia mientras tanto: esa obra ya no existe.
    if (!works.has(id)) return;
    if (details === 'gone') {
      // Ya no es público: no se enseña ni su nombre.
      works.delete(id);
      draft.projects = draft.projects.filter((p) => p.id !== id);
      touched();
      if (place.at === 'project' && place.id === id) go({ at: 'home', tab: 'buildings' });
      else if (home()) render();
      return say(s.pick.gone(card.name));
    }
    works.set(id, 1);
    touched();
    say(s.pick.working(works.size));
    if (home()) render();
    await pause(RISING_MS);
    if (closed) return;
    works.delete(id);
    if (home()) render();
    preview(0);
    say(works.size ? s.pick.working(works.size) : s.pick.done);
  }

  /** Lo que cuenta GitHub de un repo público ya conectado: con eso salen sus botones. */
  async function readRepo(id: number): Promise<void> {
    const found = await loadProject(id);
    if (closed || !repos) return;
    if (!found || found === 'gone' || !found.parts) {
      unread.add(id);
      render();
      return say(s.github.unread);
    }
    const { about, stack, links, rooms, parts } = found;
    const facts = {
      ...(about && { about }),
      ...(stack && { stack }),
      ...{ links, rooms, parts },
    };
    repos = { ...repos, repos: repos.repos.map((r) => (r.id === id ? { ...r, facts } : r)) };
    render();
    say(parts.length ? s.github.read : s.github.nothingNew);
  }

  /** Los edificios que se quedaron a medio leer la última vez. */
  function resume(): void {
    const halves = draft.projects.flatMap((p) => {
      const card = halfRead(p);
      return card ? [{ id: p.id, card }] : [];
    });
    for (const { id } of halves) works.set(id, READING);
    halves.forEach(({ card, id }, i) => void raise(card, id, i * 500));
    if (halves.length) render();
  }

  /** Al volver de GitHub, los repos que se acaban de añadir están ya en la lista. */
  const refresh = () => {
    if (o.local || document.visibilityState !== 'visible') return;
    void loadRepos().then((now) => {
      if (closed || !now || JSON.stringify(now) === JSON.stringify(repos)) return;
      // En otra pestaña se ha entrado con otra cuenta: sus repos no son de esta ciudad.
      if (repos && now.target !== repos.target) return say(s.fail.signed_out);
      if (repos && now.repos.length > repos.repos.length) say(s.pick.connected);
      repos = now;
      const shown = place.at === 'home' ? place.tab === 'buildings' : place.tab === 'github';
      if (shown) render();
    });
  };

  /** Devuelve si ha quedado todo guardado. */
  async function store(): Promise<boolean> {
    if (saving) return false;
    // Vaciar una ciudad que ya existe sí se puede guardar: es la forma de dejar de enseñarla.
    if (!draft.projects.length && slug === null) {
      say(s.pick.empty);
      return false;
    }
    // Guardar es publicar: un edificio a medio leer saldría sin nada.
    if ([...works.values()].some((upTo) => upTo < 1)) {
      say(s.pick.wait);
      return false;
    }
    saving = true;
    form.quiet();
    dress();
    // El orden de la lista es el que se guarda.
    draft.projects.forEach((p, i) => (p.order = i));
    const sent = JSON.stringify(draft);
    const { slug: address } = draft.page;
    const first = slug === null;
    const result = await saveDraft(o.user, revision, draft);
    let cvSent = true;
    if (result.ok) {
      ({ revision } = result);
      [saved, slug] = [sent, address];
      if (ready) {
        const now = await sendSheets(o.user, ready.sheets, ready.images);
        if (now) {
          ready = null;
          cvFile = now;
          scene.refreshCv();
          preview(0);
          render();
        } else cvSent = false;
      }
    }
    saving = false;
    if (result.ok) {
      if (first) {
        // Ya hay ciudad: ahora sí se puede subir un CV e invitar.
        cvFile ??= null;
        render();
      }
      // Mientras se guardaba se ha podido seguir editando.
      dirty = JSON.stringify(draft) !== sent || !cvSent;
      keep();
      say(!cvSent ? s.cv.refused : dirty ? s.unsaved : o.local ? s.localNote : s.saved);
    } else {
      say(s.fail[result.why]);
      // Hay una versión más nueva: al recargar, esto ya no encajaría.
      if (result.why === 'stale') safe = false;
      if (result.why === 'slug_unavailable') {
        complain([{ path: 'page.slug', code: '' }], s.fail.slug_unavailable);
      } else if (result.issues.length) complain(result.issues);
    }
    dress();
    return result.ok && !dirty;
  }

  /** Enseña todo lo que se va a poder leer y, solo si se acepta, lo publica. */
  async function show(): Promise<void> {
    if (dirty && !(await store())) return;
    const what = await loadOffer(o.user);
    if (!what) return say(s.publish.failed);
    if ('why' in what) return say(`${s.publish.failed} (${what.why})`);
    if (what.current) return say(s.publish.same);
    const box = h(
      'dialog',
      { class: 'edit-publish', 'aria-labelledby': 'publicar-titulo' },
      h('h2', { id: 'publicar-titulo' }, s.publish.title),
      h('p', { class: 'hint' }, s.publish.hint),
      h('p', {}, s.publish.pdf[what.pdf]),
      what.contacts ? h('p', { class: 'warn' }, s.publish.contacts) : null,
      h('ul', { class: 'outgoing' }, ...what.text.map((line) => h('li', {}, line))),
      h(
        'div',
        { class: 'row' },
        button(
          s.publish.go,
          () => {
            box.close();
            void launch(what);
          },
          'save',
        ),
        button(s.publish.cancel, () => box.close()),
      ),
    );
    box.addEventListener('close', () => {
      box.remove();
      out.focus();
    });
    el.append(box);
    box.showModal();
  }

  async function launch(shown: Offer): Promise<void> {
    publishing = true;
    dress();
    say(s.publish.working);
    let state = (await publish(o.user, shown)) ? 'working' : 'failed';
    // Si el servicio se reinicia a mitad, deja de contestar un momento: se espera, no se da por malo.
    for (let tries = 0; state === 'working' && tries < 200; tries++) {
      await new Promise((next) => setTimeout(next, 2000));
      if (closed) return;
      state = (await publishState()) ?? 'working';
    }
    publishing = false;
    say(state === 'idle' ? s.publish.done : s.publish.failed);
    dress();
  }

  /** Lleva al primer campo que falla y explica cada uno en su sitio. */
  function complain(issues: readonly Issue[], text?: string): void {
    const [first] = issues;
    if (!first) return;
    const to = placeOf(first.path, draft);
    if (JSON.stringify(to) !== JSON.stringify(place)) go(to);
    let target: HTMLElement | null = null;
    for (const { path, code } of issues) {
      const why =
        code === 'too_small' || code === 'invalid_type'
          ? s.issue.missing
          : code === 'too_big'
            ? s.issue.long
            : s.issue.wrong;
      const field = form.complain(fieldPath(path, draft), text ?? why);
      target ??= field;
    }
    const fold = target?.closest('details');
    if (fold) fold.open = true;
    target?.focus();
  }

  async function uploadCv(file: File | null): Promise<void> {
    // El que se eligió antes puede estar subiendo ahora mismo.
    if (saving) return say(s.saving);
    if (!file && ready) {
      ready = null;
      say('');
      return render();
    }
    say(s.cv.sending);
    // En la plataforma el PDF no se sube: aquí se convierte y se enseña antes lo que va a salir.
    if (file && !o.local) return readCv(file);
    const result = await sendCv(o.user, file);
    if (!result.ok) return say(result.why ? `${s.cv.refused}: ${result.why}.` : s.cv.refused);
    changedCv(result.cvFile);
  }

  function changedCv(now: CvInfo | null): void {
    cvFile = now;
    scene.refreshCv();
    say(cvFile ? s.cv.has(cvFile.pages) : '');
    render();
    preview(0);
  }

  async function readCv(file: File): Promise<void> {
    const { readPdf } = await import('./pdf.ts');
    const read = await readPdf(file);
    if (closed) return;
    if (typeof read === 'string') return say(`${s.cv.refused}: ${s.cv.problem[read]}`);
    say('');
    const sheets = h('div', { class: 'proofs' }, ...read.images.map((image) => proofOf(image)));
    const box = h(
      'dialog',
      { class: 'edit-publish', 'aria-labelledby': 'cv-revisar' },
      h('h2', { id: 'cv-revisar' }, s.cv.check),
      h('p', { class: 'hint' }, s.cv.checkHint),
      read.contacts ? h('p', { class: 'warn' }, s.cv.contacts) : null,
      sheets,
      ...(read.text.length
        ? [
            h('h3', {}, s.cv.copyable),
            h('ul', { class: 'outgoing' }, ...read.text.map((line) => h('li', {}, line))),
          ]
        : [h('p', { class: 'warn' }, s.cv.noText)]),
      h(
        'div',
        { class: 'row' },
        button(
          slug === null ? s.cv.use : s.cv.accept,
          () => {
            box.close();
            if (saving) return say(s.saving);
            if (slug === null) {
              ready = read;
              dirty = true;
              dress();
              render();
              return say(s.cv.ready(read.sheets.length));
            }
            ready = null;
            say(s.cv.sending);
            void sendSheets(o.user, read.sheets, read.images).then((now) =>
              now ? changedCv(now) : say(s.cv.refused),
            );
          },
          'save',
        ),
        button(s.publish.cancel, () => box.close()),
      ),
    );
    box.addEventListener('close', () => box.remove());
    el.append(box);
    box.showModal();
  }

  async function restore(file: File): Promise<void> {
    try {
      // La validación de verdad es la del servidor; esta evita abrir algo que no es una copia.
      const { parsePageConfig } = await import('@myzum/shared');
      const parsed = parsePageConfig(JSON.parse(await file.text()));
      if (!parsed.success) return say(s.more.badFile);
      history.keep(draft, '', 0);
      draft = arrange(parsed.data);
      works.clear();
      go({ at: 'home', tab: 'buildings' });
      touched();
    } catch {
      say(s.more.badFile);
    }
  }

  async function dropAccount(): Promise<void> {
    if (!(await deleteAccount(o.user))) return say(s.more.accountFailed);
    // Lo que esté en obras ya no escribe nada.
    closed = true;
    [dirty, ready, forgotten] = [false, null, true];
    dropDraft();
    location.assign('/');
  }

  const frame = () => {
    const [all, side] = [el.getBoundingClientRect(), panel.getBoundingClientRect()];
    const below = side.width > all.width * 0.7;
    scene.frame({
      right: below ? 0 : all.right - side.left,
      bottom: below ? all.bottom - side.top : 0,
      top: top.offsetHeight,
    });
  };
  const watch = new ResizeObserver(frame);
  const guard = (e: BeforeUnloadEvent) => {
    // Una ciudad recién empezada y sin tocar se puede dejar sin avisar, y lo que ya está en el
    // navegador, también. El PDF no se queda en él.
    const touchedYet = revision > 0 || !history.empty;
    if (ready || (dirty && touchedYet && !safe)) e.preventDefault();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key.toLowerCase() !== 's' || !(e.ctrlKey || e.metaKey)) return;
    e.preventDefault();
    if (dirty) void store();
  };

  return {
    el,
    start: () => {
      top.append(h('span', { class: 'brand' }, BRAND), status, lang, undo, see, save);
      if (o.publish) top.append(out);
      el.append(scene.el, top, panel);
      dress();
      render();
      watch.observe(panel);
      watch.observe(el);
      addEventListener('beforeunload', guard);
      addEventListener('storage', onStorage);
      addEventListener('keydown', onKey);
      document.addEventListener('visibilitychange', refresh);
      preview(0);
      if (!o.local) void loadRest();
      if (picking()) void look();
      if (recovered) {
        say(s.recovered);
        resume();
      }
    },
    stop: () => {
      closed = true;
      clearTimeout(waiting);
      watch.disconnect();
      album.stop();
      removeEventListener('beforeunload', guard);
      removeEventListener('storage', onStorage);
      removeEventListener('keydown', onKey);
      document.removeEventListener('visibilitychange', refresh);
      scene.stop();
    },
  };
}
