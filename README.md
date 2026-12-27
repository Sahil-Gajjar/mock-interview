# Mock Interview

Practise a 10-minute technical interview out loud. Alex, the AI interviewer, asks questions by voice, follows up on weak answers, and gives you a scored report at the end. Runs on your own computer.

![Interview report with a score for each question](docs/report.png)

![Interview call with a code question](docs/interview.png)

![Home page with past interviews](docs/home.png)

The screenshots use made-up interviews.

## Features

- Seven questions by voice: your projects, JavaScript, code output, React, Node.js, MongoDB and AWS
- Up to two follow-up questions when an answer is vague or partly wrong
- Shows code on the screen for output questions
- Listens to spoken answers, or lets you type instead
- Report with a score, what was right, what to improve and a better answer for each question
- Claude chooses the subjects and writes new questions every time, and checks your past interviews to avoid repeats
- Explains the logic step by step for code questions in the report
- Keeps past reports as Markdown and JSON

## Tech stack

HTML, CSS and JavaScript in one page, a Node.js server with no npm packages, the browser's speech tools, and Claude through Claude Code.

## Run it yourself

You need Windows, a recent version of [Node.js](https://nodejs.org), Chrome or Edge, and [Claude Code](https://claude.com/claude-code) installed and logged in. No API key is needed. Interviews count towards your Claude usage.

1. Replace the made-up `resume.md` with your own details
2. Change the name in the two greetings in `index.html` (search for "Sahil")
3. Double-click `Start Interview.bat`, or run `node server.mjs`
4. Open http://localhost:4400 and allow the microphone and camera

To practise other subjects, edit `TOPICS` in `server.mjs`.

## How it works

1. `/api/plan` picks a few random ideas for each of the seven topics. Claude can go beyond them.
2. The browser reads each question aloud and turns your answer into text.
3. `/api/next` sends the resume and the interview so far to Claude, which asks the next question or a follow-up.
4. `/api/report` asks Claude to review every answer, then saves the report in `reports/`.

## Privacy

Your camera video stays on your computer and is not recorded. Chrome sends your voice to Google, and Edge sends it to Microsoft, to turn it into text. The text and your resume go to Claude. Reports are saved only on your computer, and git ignores them.

## Known limits

- It works only on `localhost`. It is not ready to be hosted as a public website.
- Speech-to-text can mishear words, especially technical terms.
- AI can make mistakes. Check important facts in the report.

## Credits

The interviewer is a stock video from [Mixkit](https://mixkit.co).

## Author

Made by [Sahil Gajjar](https://sahil-gajjar.vercel.app/), Full Stack Developer (MERN).
