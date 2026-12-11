# Start here: building Invoice DAM with Claude Code

You do not need to know how to code. You need to know **how to drive Claude Code**: give it one clear job at a time, read its plan, approve it, and check the result. This kit gives you everything it needs so it does not have to guess.

## 1. What is in this kit

| File | What it is | Who reads it |
| --- | --- | --- |
| `CLAUDE.md` | The project's rule book: stack, commands, rules (offline, no full paths, roles). Claude Code loads it automatically at the start of every session. | Claude Code, every session |
| `docs/SPEC.md` | The full MVP specification (exported from your MVP doc). The source of truth. | Claude Code, when planning a phase |
| `docs/design/` | The 10 screens you designed (HTML) and the PouchWale tokens. | Claude Code, when building UI |
| `docs/PROGRESS.md` | Which phase is done. Claude Code updates it after each phase. | You and Claude Code |
| `docs/testset/` | Your Shikha Trading invoice photo with the correct answers, to test the OCR. Add 74 more real documents here. | The scoring script |
| `.claude/agents/spec-reviewer.md` | A read-only reviewer that checks each phase against the spec, without being able to edit anything. | Claude Code, at the end of each phase |
| `.claude/settings.json` | Stops Claude Code from reading your `.env` passwords file. | Claude Code |
| `PROMPTS.md` | The 11 prompts to paste, one per phase, plus everyday prompts. | You |

## 2. How the build works (the idea)

The app is built in **11 phases**, one at a time, in this order: machine setup → database and login → file upload → OCR reading → validation and accuracy → search → web screens → admin screens → Android app → installation scripts → pilot and go-live.

For each phase you do the same 6 steps:

1. Open a **fresh** Claude Code session in the project folder (`claude`, or type `/clear` in a running one).
2. Press **Shift+Tab** until the bottom of the screen says **plan mode**.
3. Paste the phase prompt from `PROMPTS.md`.
4. Claude reads the spec and shows a **plan**. Read it. If something looks wrong or it asks a question, answer in plain words. When happy, choose **"Yes, manually approve edits"** (safer: it asks before each change) or the auto option (faster).
5. Let it build. It runs tests, asks the reviewer agent to check, fixes, commits and gives a report.
6. **You test it yourself** using the "How you check it" list under each prompt. If it works, start the next phase. If not, tell Claude exactly what you saw.

Why one phase per session: a short, focused conversation gives better results than one giant chat. Everything that must be remembered lives in the files (`CLAUDE.md`, `SPEC.md`, `PROGRESS.md`, git history), so starting fresh loses nothing.

## 3. One problem to solve first: internet

Claude Code needs the internet. Your server must have no internet. So:

- **During the build (about 12 weeks):** develop on the RTX 5070 PC while it is still connected to the internet. Ollama and the GPU are there, so OCR can be tested for real.
- **Go-live day:** Phase 10 ends with a checklist that unplugs the internet for good. From then on the PC is only on the offline router.
- **Changes after go-live:** keep a copy of the code on a separate laptop with Claude Code, make changes there, and carry updates to the server on the USB drive (Phase 9 builds the script for this). Never plug the server back into the internet.

## 4. Install these first (one time, about 1-2 hours)

Do these yourself, in this order, on the RTX 5070 PC. Use the default options unless written otherwise.

| # | Install | From | Check it worked (in a new PowerShell window) |
| --- | --- | --- | --- |
| 1 | Git for Windows | git-scm.com/downloads/win | `git --version` |
| 2 | Python 3.12 (tick "Add python.exe to PATH") | python.org/downloads | `python --version` → 3.12.x |
| 3 | Node.js 22 LTS | nodejs.org | `node --version` → v22 |
| 4 | PostgreSQL 17 (remember the password you set for `postgres`; set the port to 5435) | postgresql.org/download/windows | `psql --version` (if not found, add `D:\DATABASE POSTGRES\17\bin` to PATH, or the folder you installed it in) |
| 5 | Ollama | ollama.com/download | `ollama --version` |
| 6 | The two AI models | PowerShell: `ollama pull qwen3-vl:8b-instruct` then `ollama pull glm-ocr` | `ollama list` shows both |
| 7 | Claude Code | PowerShell: `irm https://claude.ai/install.ps1 \| iex` | open a new window, `claude --version` |
| 8 | VS Code (optional, to look at files) | code.visualstudio.com | — |
| 9 | Android Studio + JDK 17 (only needed in Phase 8) | developer.android.com/studio | Phase 8 prompt checks it |

You need a Claude subscription (Pro, Max or higher) to log in to Claude Code. The first time you run `claude`, it opens the browser to sign in.

## 5. Create the project folder

1. Make a folder: `C:\Projects\invoice-dam`
2. Copy everything from this kit into it (so `C:\Projects\invoice-dam\CLAUDE.md` exists).
3. Put the PouchWale logo PNG files into `docs\design\assets\`.
4. Open PowerShell and run:
   ```
   cd C:\Projects\invoice-dam
   git init
   git add .
   git commit -m "Starter kit: spec, design, Claude Code setup"
   claude
   ```
5. Now open `PROMPTS.md` and start with **Phase 0**.

## 6. Keys and commands to remember

| Key / command | What it does |
| --- | --- |
| `Shift+Tab` | Switch mode: manual → accept edits → **plan** → auto |
| `Esc` | Stop Claude right now (keeps what it did so far) |
| `Esc` twice, or `/rewind` | Go back to an earlier point: undo code changes and/or the conversation |
| `/clear` | Start a fresh conversation (do this between phases) |
| `/resume` | Continue an old conversation |
| `/usage` | See how much of your plan's usage you have used |
| `claude -c` | From PowerShell: continue the last conversation in this folder |

## 7. Rules that save you time

- **Be specific when something is wrong.** Not "upload is broken" but "On the Upload page I picked 3 PDFs, clicked Start reading, the first shows Failed with 'file too large' but it is only 2 MB."
- **Paste screenshots.** You can paste an image straight into Claude Code (Alt+V on Windows, or drag the file in).
- **Two failed fixes = start over.** If Claude gets the same thing wrong twice, press `/clear`, and write one better prompt that says what you learned. A third correction in the same chat rarely works.
- **Ask for proof.** "Show me the command you ran and its output." Never accept "it works" without evidence.
- **Ask it to explain.** You are allowed to say "Explain this phase to me like I am new to programming." It will.
- **Do not paste passwords into the chat.** Claude will tell you which file to put them in (`.env`) and you type them yourself.
- **Commit often.** Each phase ends with a commit, so you can always go back.
