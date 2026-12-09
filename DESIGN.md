---
name: SuperTutor
description: A calm study desk that teaches from your own notes.
colors:
  ink: "#0f172a"
  canvas: "#f8fafc"
  surface: "#ffffff"
  line: "#e2e8f0"
  line-strong: "#cbd5e1"
  text-muted: "#475569"
  text-subtle: "#64748b"
  brand: "#1d4ed8"
  brand-dark: "#1e3a8a"
  brand-soft: "#eff6ff"
  success: "#047857"
  danger: "#b91c1c"
  warning: "#b45309"
  info: "#0369a1"
typography:
  headline:
    fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.875rem"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "-0.02em"
  title:
    fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: "-0.02em"
  body:
    fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    letterSpacing: "0.06em"
rounded:
  sm: "6px"
  md: "8px"
  lg: "12px"
spacing:
  xs: "8px"
  sm: "12px"
  md: "16px"
  lg: "24px"
  xl: "40px"
components:
  button-primary:
    backgroundColor: "{colors.brand}"
    textColor: "{colors.surface}"
    rounded: "{rounded.md}"
    padding: "10px 20px"
  button-primary-hover:
    backgroundColor: "{colors.brand-dark}"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "10px 20px"
  choice:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text-muted}"
    rounded: "{rounded.sm}"
    padding: "6px 14px"
  choice-selected:
    backgroundColor: "{colors.brand-soft}"
    textColor: "{colors.brand}"
  card:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.lg}"
    padding: "24px"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "10px 14px"
---

# Design System: SuperTutor

## Overview

**Creative North Star: "The Quiet Study Desk"**

SuperTutor should feel like a clean desk under good light: everything you need for the next twenty minutes is in reach, and nothing competes with the material. The learner's notes, the question in front of them and the explanation of their answer are the content; the interface is slate paper and one blue pen.

Density is moderate. App screens are Operate surfaces: a single column up to 42rem for focused tasks (a quiz, a deck, a chat), and a wider 64rem grid for overview pages (Today, a plan). Colour is rare and always means something. Motion is rarer still and is reserved for the three moments where feedback teaches: an answer being marked, a card turning over, XP and streak updating.

This system replaced an earlier playful look (purple, pink and yellow, bouncing elements). That look is an anti-reference: no candy colours, no bounce, no gradients, no emoji, no exclamation marks.

**Key Characteristics:**
- Slate neutrals with a single blue for action, selection and progress.
- Inter throughout; hierarchy from size and weight, not from colour.
- White cards with hairline borders on a near-white canvas; almost no shadow.
- Status colours always travel with an icon or a word.
- Motion only on learning feedback, always with a reduced-motion alternative.

## Colors

A cool, low-chroma palette with one confident blue and four status hues used sparingly.

### Primary
- **Ink Blue** (#1d4ed8): primary buttons, selected choices, progress bars, the brand mark, links that move you forward. Never used for large background fills.
- **Deep Ink Blue** (#1e3a8a): hover and pressed state of Ink Blue.
- **Blue Wash** (#eff6ff): background of a selected choice or the current item in a list.

### Status
- **Mastered Green** (#047857): correct answers, mastered topics, daily goal reached.
- **Correction Red** (#b91c1c): incorrect answers, failed uploads, destructive actions.
- **Amber Ember** (#b45309): needs practice, cards due, the streak flame, non-blocking notices.
- **Source Teal-Blue** (#0369a1): citations and source passages.

### Neutral
- **Ink** (#0f172a): headings and body text.
- **Slate Text** (#475569, slate-600): secondary text and descriptions.
- **Quiet Slate** (#64748b, slate-500): metadata, timestamps, placeholders. The lightest colour allowed for text.
- **Canvas** (#f8fafc): page background.
- **Hairline** (#e2e8f0): card and divider borders.
- **Firm Line** (#cbd5e1): input borders and hover borders.

### Named Rules
**The One Pen Rule.** Blue is the only accent. A screen has at most one primary button, and blue covers well under a tenth of it.

**The Never Alone Rule.** A status colour never carries meaning by itself: green comes with a check or the word "Correct", red with a cross or "Not quite", amber with a flame or "due".

**The Readable Floor Rule.** No text lighter than slate-500 (#64748b) on white. slate-400 and lighter are for decorative icons and disabled borders only.

## Typography

**Display and Body Font:** Inter (with ui-sans-serif, system-ui)

**Character:** One neutral, highly legible sans with stylistic set 1 and the single-storey "a" alternative (`cv11`, `ss01`) for a slightly friendlier reading texture without novelty.

### Hierarchy
- **Headline** (600, 1.875rem desktop / 1.5rem mobile, 1.2): page titles in the page header. One per page.
- **Title** (600, 1.125 to 1.25rem, 1.35): quiz questions, card titles, section headings.
- **Body** (400, 1rem, 1.5): explanations, chat, descriptions. Measure up to 70ch.
- **Small** (400 or 500, 0.875rem): metadata, helper text, button labels in dense rows.
- **Label** (600, 0.75rem, 0.06em, uppercase): `.label-caps`, names a value or a panel ("Your score", "Input"). Never placed above a page heading.

### Named Rules
**The Tabular Numbers Rule.** Scores, XP, streak counts, timers and "3 / 10" counters use `tabular-nums` so they do not jitter as they change.

## Layout

Content sits in a centred column, `max-w-6xl` for the shell with 16px mobile and 24px desktop gutters. Focused task screens (Tutor, Solve, Practice, Flashcards) narrow to `max-w-2xl`; Today and plan pages use `max-w-5xl` with a two-column grid from `lg`. Every page opens with the shared `PageHeader`: title, one-sentence description, optional actions, a hairline below. Vertical rhythm steps in 8px units: 8 inside groups, 16 to 24 between controls, 32 to 40 between sections.

## Elevation & Depth

Flat by default. Depth comes from the white card on the slate canvas and a 1px hairline, plus a barely-there `0 1px 2px rgba(15,23,42,0.04)` shadow on cards. Nothing floats except the sticky top bar, which uses a 90% white background with a light blur so content reads underneath it.

### Named Rules
**The Flat Desk Rule.** No hover lift, no glow, no coloured shadow. Hover changes border colour from Hairline to Firm Line.

## Shapes

Gently rounded rectangles: 6px on choices and small chips, 8px on buttons and inputs, 12px on cards. Full borders only: never a coloured bar down one side of a box. Progress bars are fully rounded 8px tracks.

## Components

### Buttons
- **Shape:** gently rounded (8px).
- **Primary:** Ink Blue background, white 600 text, 10px by 20px. One per view.
- **Secondary:** white with a Hairline border, Ink text; hover to slate-100 background and Firm Line border.
- **Focus:** 2px Ink Blue outline, 2px offset, on every focusable element.
- **Disabled:** 45% opacity, `not-allowed` cursor. Busy buttons keep their width and say what is happening ("Writing your questions…").

### Choices (segmented options)
- **Style:** `.choice`, 36px min height, white with Hairline border and Slate Text.
- **Selected:** Blue Wash background, Ink Blue border and text, exposed with `aria-pressed="true"` and grouped with `role="group"` and a label.

### Cards
- **Corner Style:** 12px.
- **Background:** white on Canvas.
- **Border:** Hairline. No nested cards: an inner panel uses slate-50 with a Hairline border instead.
- **Internal Padding:** 16px in lists, 24px for a main task card.

### Inputs
- **Style:** white, Firm Line border, 8px radius, 10px by 14px.
- **Focus:** Ink Blue border plus a 3px 15% blue ring.
- **Error:** an amber `.notice` below the form that names the problem and the recovery.

### Quiz answers (signature)
Lettered options (A to D) as full-width bordered rows. After a pick: the correct row turns Mastered Green with a check that draws itself; a wrong pick turns Correction Red with a cross and one short shake; the others fade to 60%. The explanation appears below at once, starting with "Correct." or "Not quite.".

### Flashcard (signature)
A single card that turns over in 3D (420ms, ease-out-quart). Front: the prompt and "Question". Back: the answer. Rating buttons (Again, Got it, Easy) appear only after the flip. Space or Enter flips; 1, 2, 3 rate.

### Reward note
One quiet row after a session: "+12 XP", the streak with an amber flame, and progress toward the daily goal. Values rise in once in sequence; the flame warms once when the streak grows. No confetti.

### Navigation
Sticky white top bar, 56px. Links are 14px 500 slate-600 with an icon; active link gets a slate-100 background and Ink text with `aria-current="page"`. Labels hide below `md`, icons stay.

## Do's and Don'ts

### Do:
- **Do** use the semantic tokens (`brand`, `success`, `danger`, `warning`, `info`, `line`, `canvas`) instead of raw Tailwind hues.
- **Do** pair every status colour with an icon or a word.
- **Do** keep motion to 150 to 420ms with `--ease-out-quart`, and give each animation a reduced-motion alternative that still shows the state change.
- **Do** write copy in plain sentences that end in full stops and say what happens next.

### Don't:
- **Don't** use emoji, gradients, gradient text or exclamation marks.
- **Don't** put a small uppercase kicker above a page heading.
- **Don't** use text lighter than slate-500 on white.
- **Don't** animate page sections, cards on load, hovers or navigation. Motion belongs to quiz answers, flashcard flips and XP or streak updates.
- **Don't** reintroduce the old playful colours (purple, pink, yellow) or bouncing elements.
