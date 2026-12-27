# Source Review

**An AI verification workspace: it checks an AI-written draft against the documents it should agree with, shows the evidence behind every statement, and leaves every correction to a person.**

> Claude proposes, code verifies every quote word for word, the person decides.

[**Open the live prototype**](https://amirmeraji.com/source-review/) · [**Read the case study**](https://amirmeraji.com/work/source-review/)

![Source Review: a draft on the left with one statement highlighted, and the inspector on the right showing the source passage that contradicts it](docs/screenshots/01-hero.webp)

## The problem

AI writes confidently whether or not it is right. Someone still has to check each statement against the release plan, the spec or the report it came from, and a confidence score does not help them do that. A score asks to be believed. A passage can be checked.

Source Review puts each statement next to the passage it was checked against, in the source's own words, so a reviewer can see why something was flagged and decide what to do about it.

## How it works

1. **Add a draft and its sources.** Paste the draft, then add up to five PDF or text sources. PDFs are read in the browser.
2. **Claude compares them, on the server.** It judges the draft only against the documents provided, never its own knowledge, and returns structured verdicts with quotes.
3. **Code verifies every quote.** Each quote is searched for in the extracted source text. The match tolerates differences in spacing, case and punctuation style. The page number comes from where the quote is found, not from the model.
4. **Unverifiable verdicts are downgraded.** If a verdict needs evidence and its quote cannot be found, it becomes "needs your judgment".
5. **The person decides.** The reviewer accepts, edits or keeps each statement as written. Nothing in the draft changes before that, and every decision can be undone.
6. **The review ends with a record.** The final screen lists every decision and shows the revised draft tracked, side by side or clean, ready to export with its review notes.

| Verdict | Mark | What it means |
|---|---|---|
| Agrees with your source | ✓ | A verified passage states it |
| Contradicted by your source | × | A verified passage says something incompatible |
| Your sources disagree | ≠ | Two distinct, verified passages disagree with each other |
| Not in your sources | ○ | Nothing provided settles it |
| Needs your judgment | ? | The sources are ambiguous, or the evidence could not be verified |

![Two sources disagree about a kettle's capacity, so the inspector shows both passages and offers both wordings](docs/screenshots/06-conflict.webp)

There is also a [15-second walkthrough](docs/video/walkthrough.mp4) and a full set of [screenshots](docs/screenshots).

## My role

I designed and built Source Review: problem framing, interaction and visual design, front end, server and evaluation set. The verification approach builds on an open-source project, credited [below](#credit).

## Decisions, and why

- **Evidence first, verdict second.** Selecting a statement opens the passage behind it and lets the rest of the draft recede, so the two read as one comparison.
- **The model is not the last word.** A model can misquote. A quote is only shown as verified when code has found it in the source.
- **When sources disagree, it does not choose.** A conflict needs two distinct verified passages. The reviewer sees both and picks the wording.
- **Changed evidence expires old verdicts.** Replacing a source marks the affected statements as changed, and nothing counts as agreed until the review runs again.
- **Sources are untrusted data, not instructions.** The draft and documents are passed to the model as content to examine. This makes it harder for text inside a PDF to steer the review. It is not a guarantee.
- **Marks do not rely on colour.** Each verdict has its own glyph, and agreed statements stay quiet so attention goes to the exceptions.
- **Accept, Edit and Keep as written are equal choices.** Each is one key away (`A`, `E`, `D`), and `Ctrl`/`⌘` + `Z` undoes.

## Tech stack

- **Front end:** vanilla JavaScript and CSS, built with Vite. PDF text extraction with PDF.js.
- **Server:** Node.js, with a request handler that also runs as a Cloudflare Function.
- **AI:** Claude through the Anthropic SDK, with structured output described by a Zod schema.
- **Tests:** Node's built-in test runner.

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    A[Draft and sources<br/>PDF text read locally]
    G[Workspace<br/>accept, edit, keep, undo]
  end
  subgraph Server
    B[Input, origin<br/>and rate limits]
    C[Claude<br/>structured verdicts + quotes]
    D[reconcile<br/>find every quote in the source]
    E[Downgrade what<br/>cannot be verified]
  end
  A -->|POST /api/review| B --> C --> D --> E -->|claims + evidence| G
```

| Part | Where |
|---|---|
| Prompt, output schema and model call | `server/review.mjs` |
| Quote matching, page lookup and downgrades | `server/evidence.mjs` |
| Request handler: validation, same-origin check, limits | `server/handler.mjs` |
| Local Node server / Cloudflare Function | `server/node-server.mjs`, `functions/api/` |
| Interface | `src/` |
| Prepared examples | `src/scenarios.js` |
| Tests / evaluation set | `test/`, `eval/` |

## Run it locally

You need Node.js 22.13 or later.

```bash
git clone https://github.com/amirmrj/source-review.git
cd source-review
npm install
npm run build
npm start
```

Open <http://localhost:8790>. The three prepared examples work without any key.

To review your own draft, add an Anthropic API key. Live reviews are billed to that key.

```bash
cp .env.example .env      # then set ANTHROPIC_API_KEY in .env
node --env-file=.env server/node-server.mjs
```

For development with hot reload, run `npm run dev`.

## Environment variables

| Name | Purpose | Required | Example |
|---|---|---|---|
| `ANTHROPIC_API_KEY` | Calls Claude for live review. Stays on the server. | Only for live review | `your-api-key` |
| `SOURCE_REVIEW_MODEL` | Claude model to use | Optional | `claude-opus-5-5` (default) |
| `SOURCE_REVIEW_EFFORT` | Model effort: `low`, `medium` or `high` | Optional | `medium` (default) |
| `SOURCE_REVIEW_RATE_LIMIT` | Reviews per visitor per 10 minutes | Optional | `6` (default) |
| `SOURCE_REVIEW_DAILY_CAP` | Reviews per server instance per day | Optional | `200` (default) |
| `SOURCE_REVIEW_ALLOWED_ORIGINS` | Extra origins allowed to call the API, separated by commas | Optional | `https://example.com` |
| `PORT` | Port for the Node server | Optional | `8790` (default) |

The limits are held in memory per server instance. A public deployment should also have a rate limit at the platform level and a spend limit on the API account.

## Tests

```bash
npm test
```

18 tests, with no API key and no network calls. They cover:

- quote matching: spacing, case, quote and dash styles, and one ellipsis gap;
- downgrading a verdict when its quote is fabricated;
- the rule that a conflict needs two verified passages;
- page numbers coming from the search, not the model;
- every span and quote in the prepared examples passing the same check;
- the request handler: missing key, input limits, cross-site requests, rate limit, daily cap, and errors that do not leak details.

They do not measure how accurate the model's verdicts are. That is the job of the evaluation set: `npm run eval` runs four unseen cases against the real model. It needs `ANTHROPIC_API_KEY` in the environment and makes billed calls. **It has not been run yet, so there are no accuracy results to report.**

## Status and limitations

Source Review is a **working prototype**.

- The three examples run on results prepared in advance and are labelled as such in the interface. The documents in them are fictional. Their quotes go through the same word-for-word check.
- Reviewing your own draft calls Claude live and needs the server's API key. On the public prototype it only runs when it is switched on.
- It has not been tested with users.
- The evaluation set is written but has not been run.
- A verified quote proves that the passage exists in the source. It does not prove that the model read it correctly, which is why the person decides.
- Limits: a draft up to 8,000 characters, and up to five sources with 60,000 characters in total. PDFs need selectable text.

## Credit

The claim-audit approach (untrusted-data framing, exact-span checks, and the supported, contradicted and not-in-source verdicts) builds on [LLM Hallucination Detector](https://github.com/SYasJ/llm-hallucination-detector) by Yasir Jilani and contributors, used under the MIT licence. The review and evidence code was rewritten for this project, and the interface, flows and copy are original. Source Review is not affiliated with or endorsed by its authors.

The original copyright and licence notice is in [`NOTICE-llm-hallucination-detector.txt`](NOTICE-llm-hallucination-detector.txt).

## Licence

My code is released under the [MIT licence](LICENSE). Third-party work keeps its own licence:

- LLM Hallucination Detector: MIT, see the notice above.
- Schibsted Grotesk, Source Serif 4 and JetBrains Mono: SIL Open Font License. They are installed from npm and are not stored in this repository.
- npm dependencies: see each package's licence.

## About me

I'm **Amir Meraji**, a product engineer in London. I design and build AI products end to end.

[amirmeraji.com](https://amirmeraji.com) · [hello@amirmeraji.com](mailto:hello@amirmeraji.com)
