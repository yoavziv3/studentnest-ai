# Process 4 — lease-contract analysis

One run = one PDF contract, uploaded by hand on `/contracts`. The output is a report page and a DOCX file.
The report waits for human review and is not legal advice; it never says a clause is legal or illegal and
never recommends signing or not signing. The site never contacts the landlord.

## Who decides what

| Step | Done by | Where |
|---|---|---|
| File is a readable PDF, not encrypted, within size and page limits; text of every page | code | `lib/contracts/pdf-text.ts`, `analyze.ts` |
| Read the contract: main details, a row per topic with clause, page, quote, explanation, reported conditions, question; contradictions; missing details | model (structured output, the PDF as a document block) | `prompt.ts`, `schema.ts`, `model.ts` |
| Every one of the 15 topics has a row; a missing one becomes "לא נמצא בחוזה" with a question | code | `rules.ts` |
| Each quote is searched in the text of the file; a wrong page number is corrected; a quote that is not in the file is not shown as a verified finding | code | `quotes.ts`, `rules.ts` |
| Attention level from the reported conditions | code | `topics.ts` (`levelOf`) |
| Counts per level, missing list, consolidated questions, personal identifiers masked | code | `rules.ts` |
| DOCX (RTL, bordered tables, green / orange / red levels) | code | `docx.ts` |
| Which questions go to the landlord, the wording, and the sending itself | the student | `followup.ts`, the report page |

## The attention-level rule

The model reports conditions ("signals"), never a level. Low: clear with no significant limitation, or a
minor clarification. Medium: missing or unclear. High: significant payment, exit restriction, penalty,
contradiction, burdensome term. When conditions of several levels hold, the instructions of the process say
to take **the lowest** level, and the code does exactly that. The rule is one constant, `PRECEDENCE` in
`lib/contracts/topics.ts`; setting it to `"highest"` flips it everywhere (page, DOCX, tests name it).

The instructions do not say what counts as a "significant" payment or a "burdensome" term, so the prompt
defines each condition in plain words (for example: the monthly rent itself is not a significant payment; a
clause that allows leaving with notice is not an exit restriction; two clear clauses that contradict each
other are reported as a contradiction only). These wordings are in section 6 of the prompt
(`lib/contracts/prompt.ts`, version `contract-v3`). Without them the model marked nine of the fifteen
topics of the balanced sample contract as high.

## Results on the three sample contracts (live site, 2026-12-23, claude-haiku-5-5)

| Contract | High | Medium | Low | Quotes found in the file | Notes |
|---|---|---|---|---|---|
| 1 balanced | 0 | 1 | 14 | 23 of 23 | 2027–2028 dates not marked unverifiable |
| 2 burdensome | 12 | 1 | 2 | 26 of 26 | |
| 3 missing / contradicting | 2 | 9 | 4 | 21 of 21 | marked partial; two contradictions; blank deposit and missing attachment kept as unverifiable |

A run takes about 40–50 seconds and about 4,500 input and 11,000 output tokens (well under one US cent).
The model's reported conditions vary a little between runs of the same file, so counts can move by a row or two.

## Two faults of the original process, and how they are closed

1. *Level classification drifting from the precedence rule.* The level is computed in code from the reported
   conditions, so the same conditions always give the same level.
2. *Future dates (for example 2027) marked "לא ניתן לאימות" because they are later than the check date.* The
   allowed reasons for "unverifiable" are a closed list (illegible text, missing page, missing attachment,
   blank field), the prompt forbids the date reason, and code removes the mark whenever it finds the quote
   in the text of the file.

## Exceptions

| Case | Behaviour |
|---|---|
| Not a PDF, empty, over 10 MB, over the daily limit | refused, nothing stored |
| Damaged or password-protected PDF, or the model cannot read it | state `unreadable`, no report, a request to upload a proper file |
| Not a lease contract | state `not_a_lease`, no report |
| A page or part seems to be missing | the report is marked partial, with the reason |
| A topic has no clause | "לא נמצא בחוזה", level medium, a question for the landlord |
| Two clauses contradict | both are shown side by side; the decision is left to the human reviewer |
| Scanned PDF without a text layer | quotes are shown as "not compared with the file", never as verified |
| Model answer cut off or not matching the schema | state `failed`, no report |

## Link to process 3

On the report page the student ticks questions and approves. A follow-up message is built from them
(editable), a task "לשלוח לבעל הדירה את השאלות על החוזה" opens on the apartment card with an audit event, and
marking the message as sent closes the task. Nothing is sent by the site.

## Storage and privacy

The PDF is held in memory for the run and is not stored. The stored row (`ContractAnalysis`) holds the
report JSON, the file name, sizes, model and prompt versions, token counts and the follow-up. ID numbers,
phone numbers and e-mail addresses are masked in the stored text. Each run is logged in `IngestionRun`
(provider `contracts`) with its steps.

## Test files

`fixtures/contracts/` has three made-up contracts (sources in `src/`): balanced, burdensome, and one with a
missing page, a blank deposit, a missing attachment and two contradictions. Tests: `tests/contracts.test.ts`
(quotes, rules, DOCX) and `tests/contract-analyze.test.ts` (runs, endpoints, follow-up) with a stand-in model.
