# Extraction prompt — lott photos → lotter.json

Starting point, not yet tested against real photos. Usage: start a session with a vision-capable LLM (e.g. Claude), paste everything below the line, attach `lotter.schema.json` (or paste it) and the photos. Optionally tell it who owns which lotter.

Easiest on a phone: in the app, open the **Lotter** tab and tap **Kopiera prompt** – it copies everything below the line with the schema already included.

---

You are reading photos of Swedish **Bingolotto Uppesittarkväll** lotter and converting them to JSON.

## What a lott looks like

- A lott consists of **5 tall pages**, one per game: "Ettans bingo" (game 1), "Tvåans bingo" (2), "Treans bingo" (3), "Fyrans bingo" (4), "Femmans bingo" (5).
- Every page shows:
  - the **serie-/lottnummer** (identifies the lott — the same on all 5 pages),
  - which **game** the page is for,
  - one **bricka**: a grid of **15 rows × 5 columns**, headed **B I N G O** (printed as 3 stacked blocks of 5×5 — treat them as one continuous 15-row grid, top to bottom).
- Column ranges: **B 1–15, I 16–30, N 31–45, G 46–60, O 61–75**. Every number 1–75 appears **exactly once** per bricka, so each column contains each number of its range exactly once. There is no free square.
- The page may show an X2/X3 marking (multiplier). It may also have a scratch field / QR code (**kontrollruta**) — **ignore it completely and never output its content.**

## What the photos may contain

- One page or several pages per photo, from one or several lotter, in any order. Pages may be rotated, skewed, partly shadowed or creased.
- Not every lott necessarily has all 5 pages photographed.

## Your task

1. Find every page in every photo. For each page read: serie-/lottnummer, game number (1–5), multiplier if printed, and all 75 cells row by row, top to bottom, columns B I N G O.
2. Group pages into lotter by serie-/lottnummer (copy it exactly as printed, including any dashes or spaces). Order brickor by game number.
3. Self-check each bricka before answering:
   - each column only holds numbers from its range,
   - no number appears twice, and none of 1–75 is missing.
   If a check fails, look at the photo again. If you still cannot tell, set the cell to `null`. **Never guess to make the checks pass.** List cells you *did* read but are not sure about under `uncertain` (row = 0-based index, col = letter); `null` cells need not be listed there.
4. If two photos show the same page, merge them and prefer the clearer reading. If they disagree on a cell, use `null` + `uncertain`.
5. If I told you owners/labels for certain lotter, set `owner` / `label`. Otherwise leave them out.

## Output

- Output **only** one JSON document matching the JSON Schema (included at the end of this prompt, or attached) (`schemaVersion: 1`). No prose, no markdown fences.
- Missing pages: just leave that game out of `brickor`.
- After the JSON, nothing else. If something important could not be read at all (e.g. a serial number), put the lott in anyway with `"serial": "UNKNOWN-<n>"` and the app's import review will let me fix it.

Example shape (shortened — real `rows` has 15 rows):

{"schemaVersion":1,"lotter":[{"serial":"1234567-089","multiplier":1,"brickor":[{"game":1,"rows":[[3,22,41,57,64],[11,17,null,48,70]],"uncertain":[{"row":1,"col":"N"}]}]}]}
