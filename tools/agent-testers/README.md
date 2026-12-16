# Agent testers

AI testers that use VEKT on the staging site like real climbers and setters: one Claude Code agent per
persona, each in its own phone browser (iPhone SE, iPhone 15, Pixel 7, Galaxy S24...), on GitHub's
Linux runners. Each writes a bug report with numbered screenshots.

Adapted from [mobile-agent-testers](https://github.com/pierridotite/mobile-agent-testers) (MIT, see
`LICENSE` and `NOTICE`): only its phone-browser part, copied at upstream commit `9c921cbf3fcb`.

- **Staging only.** The workflow refuses any address but the staging site (or localhost). Never point it at vektclimb.com.
- **Cost.** It uses the Claude subscription token: roughly $0.15–0.55 of usage per tester. Keep runs to
  4–6 testers; 20 at once can use a 5-hour window in minutes.
- **Minutes.** vektclimb is private: each run uses the account's free Actions minutes (2,000 a month on Linux). A 4-tester run is about 60–80 minutes.

## Once

From this folder, in your own terminal (it asks for the Claude token and the staging passcode; neither is printed):

    ./setup.sh

It writes `results_public.pem` (commit it) and keeps the private key in `~/.mobile-agent-testers/`.

## Each run

    gh workflow run agent-testers.yml -f personas=casey,alex,sam,jo
    gh run watch
    bash scripts/collect.sh <run id>     # downloads and decrypts into runs/<id>/, writes SUMMARY.md

`personas.json` holds the testers (climbers Casey, Alex, Morgan; setters Sam, Jo) and `AGENT_BRIEF.md`
what they check. Agents sometimes misread a screen: open the screenshots before trusting a finding.
