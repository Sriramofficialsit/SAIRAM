# Courses: how the modules are put together

Notes for anyone building the next topic or module of a course. Today there is
one course, **networking**, in `networking/`. The short version of the rules is
in the frontend README ("Learn-path content status" and "Adding a topic's
screen"); this file explains how the pieces fit and what to do for the next
module.

---

## 1. Where a course comes from

```
backend/learn/curriculum.js      modules, topics, stages, XP  (the source of truth)
        │  GET /api/learn/courses/networking   (+ the learner's progress)
        ▼
frontend/lib/learn.ts            fetchCourse(), STAGES, stageHref()
        │
        ▼
frontend/components/courses/networking/
  course-map/                    the course map: modules → topics, locks, stars
  lesson/LessonScreen.tsx        plays one stage of one topic
  registry.ts                    which topics have built Concept / Visualize screens
  story/stories.ts               which topics have a storybook
  module-N/N-M-<name>/           the screens themselves
```

- **The backend decides what exists.** Module titles, topic titles, the
  description shown on cards, minutes, icons, capstones and XP all live in
  `backend/learn/curriculum.js`. All 9 modules and 40 topics are already
  defined there, so building a topic's screens never needs a backend change.
- **The backend decides what's unlocked.** A topic opens when the one before it
  is done; stages go in order. The frontend's lock screen is only a convenience:
  the server refuses out-of-order saves and computes all XP itself.
- **Ids:** a topic's key is `"4.2"` (shown to learners); its id is `"4-2"`
  (URLs, registry keys, MongoDB). Folder names use the id: `4-2-tcp-ip-model`.

## 2. The six stages and how each one is displayed

Every topic is played in this order, and each stage is saved on the server:

| # | Stage | Shown by | Built so far |
|---|---|---|---|
| 1 | `story` | `story/StoryScreen` flipbook, if the topic is in `STORIES` (`story/stories.ts`) | 1.1, 1.2, 2.1, 2.2 |
| 2 | `concept` | the topic's Concept screen from `registry.ts` | 1.1, 1.2, 1.3, 2.1–2.3, 3.4, 3.5, 5.1–5.5 |
| 3 | `visualize` | the topic's Visualize screen from `registry.ts` | 1.1–1.3, 2.1–2.5, 3.1–3.5, 4.1–4.3, 5.1–5.5 |
| 4 | `game` | the topic's Game screen from `registry.ts` | 1.1 |
| 5 | `quiz` | the topic's Quiz screen from `registry.ts` | 1.1 |
| 6 | `done` | `lesson/CompletionScreen`: finishes the topic and awards its XP | all topics |

Every topic, 1.1 included, is played by the same page,
`/learn/modules/networking/lesson?topic=<id>&stage=<stage>`. There are no
per-topic routes under `app/`. (1.1 used to have its own pages under
`app/learn/modules/networking/1-1/`; they were removed, and on Netlify old
`1-1/<stage>` links redirect to the lesson page, see `netlify.toml`.)

### What `LessonScreen` does for `/learn/modules/networking/lesson?topic=4-2&stage=visualize`

1. `stage=done` → `CompletionScreen`.
2. Loads the course. Not signed in → "Sign in". Unknown topic → error.
3. Topic locked, or the stage is ahead of the learner's progress → lock screen
   with a link to where they should be.
4. `stage=story` and the topic is in `STORIES` → the storybook.
5. A screen registered in `registry.ts` for this topic and stage → that screen,
   given `TopicScreenProps`.
6. Otherwise → the **generic stage card**: topic title, description, a prompt
   for the stage, "in production" note, and a Continue button that still saves
   the stage and earns XP. So a topic is always playable end to end, even with
   nothing built.

## 3. What a topic's screen must look like

**Folder:** `networking/module-N/N-M-<short-name>/`, for example
`module-4/4-3-encapsulation/`. Everything for the topic goes inside it: screens,
CSS, data files. Images are the exception: Next.js only serves `public/`, so
story art goes in `public/story/<id>/`.

> Never put course screens in `components/screens/networking/`. That folder was
> removed; files there have broken imports and are never shown (4.2 was first
> pushed there and had to be moved).

**Props:** every screen takes `TopicScreenProps` (`shared/topicScreen.ts`) and
uses them instead of typed-in values:

```tsx
import type { TopicScreenProps } from "@/components/courses/networking/shared/topicScreen";
import { StepTracker } from "@/components/courses/networking/shared/StepTracker";
import { StageContinue } from "@/components/courses/networking/shared/StageContinue";
import { stageHref } from "@/lib/learn";
import "./visualize43.css";

export function VisualizeScreen43({ topicId, continueHref, tracker }: TopicScreenProps) {
  const [done, setDone] = useState([false, false, false]);   // the screen's tasks
  return (
    <div className="vz43">
      <StepTracker current="visualize" topicSlug={topicId} progressPct={40}
                   label={tracker.label} exitHref={tracker.exitHref} xp={tracker.xp} />
      {/* ... the interactive part ... */}
      <footer>
        <Link href={stageHref({ id: topicId }, "concept")}>Back to Concept</Link>
        <StageContinue topicId={topicId} stage="visualize" href={continueHref}
                       disabled={!done.every(Boolean)}>
          Continue to Game
        </StageContinue>
      </footer>
    </div>
  );
}
```

| Piece | Rule |
|---|---|
| Header | `StepTracker` with `label` / `exitHref` / `xp` from `tracker`. `progressPct`: story 0, concept **20**, visualize **40**, game 60, quiz 80 |
| Back link | `stageHref({ id: topicId }, "<previous stage>")` |
| Continue | `StageContinue` with `topicId`, this `stage` and `href={continueHref}`. It saves the stage, then navigates; if the save fails the learner stays and sees why |
| "Finish the tasks first" | pass `disabled` to `StageContinue` (greyed out, tooltip). Used by the visualize screens of 2.1–2.5, 3.1–3.3, 4.1, 4.2 |
| Concept building blocks | `shared/concept-kit.tsx`: `SecHead`, `SectionIndex`, `Figure`, `Journey`, `TermsTable`, `DataTable`, `PointList`, `TermCard`, `Takeaway`, `Lab`, arrows; styles in `shared/concept.css` |
| Visualize layout | either the shared console in `shared/visualize.css` (`.vz-*`, used by 1.1 and 1.3) or the topic's own layout |

**CSS is global** in Next.js and stays loaded after you leave the page, so:

- start every rule with the topic's root class: `.vz43 .row`, never `.row`;
- prefix custom properties: `--vz43-ink`;
- give SVG ids the topic prefix: `svg#vz43-map`;
- give every SVG shape a `fill` (and `stroke` if it needs one). A shape with no
  fill is drawn **black**; that is how 4.2's hop chips first showed up.
- commit the CSS file with the screen (`git status` before committing). 4.2's
  stylesheet was imported but never committed.

Known debt: 4.1's and 4.2's stylesheets still have some unscoped rules (`.ln`,
`.nodeg`, `.tok`, ...). Don't copy those into new topics.

**Naming:** older topics use `ConceptScreen.tsx` / `visualizeScreen.tsx` with a
default export. For new topics use named exports with the topic number,
`ConceptScreen43` / `VisualizeScreen43`, and CSS files `concept43.css` /
`visualize43.css` scoped under `.vz43` (or `.cp43`). Both styles work in the
registry; the numbered one is easier to search for.

## 4. Registering a topic

One entry in `networking/registry.ts`, in topic order:

```ts
"4-3": {
  concept: lazy(() => import("./module-4/4-3-encapsulation/ConceptScreen43").then((m) => m.ConceptScreen43)),
  visualize: lazy(() => import("./module-4/4-3-encapsulation/VisualizeScreen43").then((m) => m.VisualizeScreen43)),
},
```

- That is the only shared file a topic touches: no page under `app/`, no change
  to `LessonScreen.tsx`, no case in `stageHref()`. This holds for every topic,
  1.1 included.
- The stages you can register are `concept`, `visualize`, `game` and `quiz`.
  Story comes from `story/stories.ts`, Done is always `CompletionScreen`.
- Register only stages that are finished; leave the rest out and they show the
  generic card.
- `lazy()` loads a screen only when it's viewed, and fails `tsc` if the screen
  doesn't accept `TopicScreenProps` ("Expected 2 arguments, but got 1").
- `registry.ts` is edited by everyone: add your lines, don't reorder or reformat
  others', pull right before you push.

**Storybook (optional):** put the panels in `public/story/<id>/` (1600×893 or
the same ratio), add a `Story` object in `story/stories.ts` and list it in
`STORIES`. A topic not in `STORIES` gets the generic card for the story stage.

## 5. Preparing the next module

The content already exists in `curriculum.js`; preparing a module is building
its screens. Example for module 6 ("Ports and Protocols", topics 6.1–6.4):

1. **Plan per topic** which stages you build (usually concept + visualize first)
   and who builds which topic, so two people never edit the same folder.
2. **Create the folders** `module-6/6-1-ports/`, `module-6/6-2-tcp-udp/`, ...
   (`<id>-<short-name>`, lowercase, hyphens).
3. **Build each screen** following §3: `TopicScreenProps`, `StepTracker`,
   `StageContinue`, scoped CSS, no typed-in URLs or topic numbers.
4. **Register** each topic in `registry.ts` (§4).
5. **Check it:** `npx tsc --noEmit` in `frontend/` prints nothing; open
   `/learn/modules/networking/lesson?topic=6-1&stage=concept` and click through
   to the next stage. In `npm run dev` every topic is open (learn preview,
   below), so you don't need to reach the topic first.
6. **Update the frontend README**: the folder list in "Where to put a topic's
   files" and the status table.
7. **Commit only your files**, pull, push to `Learn`, and check the GitHub
   Actions run is green (`gh run list --branch Learn --limit 1`).

Only touch `backend/learn/curriculum.js` when the **content** changes (a
renamed topic, a new topic, different XP). That changes every learner's course
map and progress maths, so agree it with the team first, and keep the topic ids
stable: progress is stored under them.

### Learn preview (development only)

While the course is being built, `npm run dev` opens every topic and stage:
no lock screen, every stage in the course map's level dialog is a link, and
Continue moves on even when the server refuses to save a stage the learner
hasn't reached. It is switched on by `NEXT_PUBLIC_LEARN_PREVIEW=1` in
`frontend/.env.development`, which `next build` never reads, and `LEARN_PREVIEW`
in `lib/learn.ts` is also false in any production build.

- The backend is unchanged: it still refuses out-of-order saves and awards XP
  only for stages played in order, so previewing never changes real progress.
- The Done stage of a topic you haven't finished still shows "finish the
  earlier stages", because completing it is a real save.
- To test the real locks locally, put `NEXT_PUBLIC_LEARN_PREVIEW=0` in
  `frontend/.env.development.local` and restart `npm run dev`.
- **Before launch:** delete `.env.development` (or set it to 0) and remove
  `LEARN_PREVIEW` from `lib/learn.ts`, `LessonScreen.tsx`, `StageContinue.tsx`
  and `course-map/CourseOutlineScreen.tsx`.

## 6. Game and Quiz screens

They are registered like the others, with `game:` / `quiz:` in the topic's
`registry.ts` entry (topic 1.1 is the example):

```ts
"1-1": {
  concept: lazy(() => import("./module-1/1-1-what-is-a-network/ConceptScreen")),
  visualize: lazy(() => import("./module-1/1-1-what-is-a-network/VisualizeScreen")),
  game: lazy(() => import("./module-1/1-1-what-is-a-network/GameScreen")),
  quiz: lazy(() => import("./module-1/1-1-what-is-a-network/QuizScreen")),
},
```

- `progressPct` 60 / 80 in their `StepTracker` (1.1's quiz fills the bar as
  items are linked instead), `stage="game"` / `"quiz"` in `StageContinue`.
- The quiz's `continueHref` leads to `done`, which is always
  `lesson/CompletionScreen`; the topic never builds its own Done screen.
- The backend needs no change: it already saves and rewards all six stages.

## 7. What's left (Nov 2026)

| Module | Topics without Concept | Topics without Visualize |
|---|---|---|
| 1 | — | — |
| 2 | 2.4, 2.5 | — |
| 3 | 3.1–3.3 | — |
| 4 | 4.1–4.3 | — |
| 5 | — | — |
| 6–9 | all 20 topics | all 20 topics |

Before launch: remove the learn preview (§5). Plus: Game and Quiz for every
topic except 1.1 (§6), and storybooks for
every topic except 1.1, 1.2, 2.1 and 2.2. Keep this table and the README's
status table up to date when you register a screen.
