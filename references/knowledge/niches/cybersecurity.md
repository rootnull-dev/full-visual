# Niche — Cybersecurity, scams and privacy

Short narrated explainers that warn viewers about a hack, scam or setting that affects them, and tell them what to do.

Researched 2026-12-14 with `fv viral` (14 topic searches, 4 hashtags, 7 creator channels scanned, 6 references
transcribed). Raw data: `research/viral/2026-12-14-cybersecurity/` (git-ignored). Everything below is measured from
that run; anything not measured is marked as an open question.

## Why it goes viral (what the winners share)
- **The hook is a direct warning or instruction to "you"** in the first 3 s, naming one specific thing: a setting
  (WPS), an app (Proton), a tool (Event Viewer), a brand (Microsoft). No intro, no channel name.
- **One concrete threat, one concrete action.** Every winner ends with something the viewer can do today (turn it
  off, hang up and block, run these 3 checks, set up a trusted contact).
- **App/product-specific alerts beat channel norms by the widest margin**: "if you use Proton apps, watch this NOW"
  did 739K = ×46 its channel's median; generic definitions from institutions ("What is cyber security?", "What is
  Data Privacy?") stayed at 66K–215K.
- **Real proof wins biggest**: Jim Browning's recorded call testing a suspected deepfake (10.4M, ×13 median) — real
  footage, no narration. You can't copy the footage, but the "one simple test exposes the fake" angle is reusable.

## Script formulas (from the transcribed references)
**A. "Turn this off / don't fall for this" warning — 40–58 s, 3.35–3.69 words/s** (refs 3, 4, 6)
1. Hook (0–3 s): command + the thing. "Turn this ___ off right now." / "Don't fall for this scam."
2. Name it and say what it's for, in plain words (3–10 s).
3. The flaw / how the scam uses it (10–25 s), with one everyday analogy (ref 6: a dashboard light on every pothole).
4. "And it's still everywhere" (25–30 s).
5. Action + a one-line kicker or "send this to someone at risk" (last 5–10 s).

**B. Breach news — 170 s, 2.65 words/s** (ref 5)
1. Hook: "[Brand] just got hacked, and [absurd detail]."
2. Scale and time: date, follower count, how long it lasted.
3. Step-by-step events, "as they happened".
4. The scheme as a numbered chain (1 hack → 2 borrow trust → 3 attention → 4 buyers → 5 sell).
5. The company's official statement (quoted).
6. Lesson: "this is a common scam where attackers break into trusted sources…".

**C. Quick self-check tutorial — 82 s, 2.73 words/s** (ref 2)
- No setup at all: the first words are step one ("Press Windows plus R…"). 3 checks; each = what to open, what to
  look for, what to do if you find it.

**Pace target**: warnings 3.3–3.7 words/s, news/tutorials 2.6–2.8 words/s. Most winners are 40–97 s.
For comparison, a 1Password explainer made with FV measured 2.31 words/s over 146 s — slower and longer than every reference here.

## Hooks (real, ≤ 15 words, from the references)
- "Turn this wifi setting off right now." (Techquickie, 1.3M)
- "Don't fall for the scam." (Techquickie, 410K)
- "If you use Proton Email, or Proton Pass… check out this new feature." (All Things Secured, 739K)
- "Microsoft just got hacked, and the attackers brought back Clippy to sell cryptocurrency." (David Bombal, 542K)
- "How do I know you're not some AI thing?" (Jim Browning, 10.4M)
Matching patterns in `references/knowledge/hook-styles.md` should be preferred when the user's own style fits.

## Proven topics (each has a ≥ 300K short in this run)
Spotting a deepfake caller; checking whether your PC is hacked; the router WPS setting; account recovery / emergency
access in a password-and-email app; a brand's social account hijacked for a crypto pump-and-dump; the Event Viewer tech
support scam.

## Search terms
- What worked: scanning creator channels (`fv viral channel`), then the "warning" phrasings: "turn off this setting",
  "don't fall for this scam", "if you use ___ watch this".
- What didn't: hashtag pages (#cybersecurity #scam #hacker #phishing) and generic topic queries ("scam explained",
  "cybersecurity explained") — mostly memes, street-crime clips, kids' videos and long-form news. Filter hard.
- Hashtags seen on winners: #Shorts #scambaiting #cybersecurity.

## Reference channels (Shorts tab, median views of the last 30 measured 2026-12-14)
| Channel | Median | Best | Notes |
|---|---|---|---|
| Techquickie — https://www.youtube.com/@techquickie | 410K | 4.6M | warnings + tech explainers, 40–55 s, fastest pace |
| Jim Browning — https://www.youtube.com/@JimBrowning | 791K (7 shorts) | 10.4M | real scam-call footage |
| David Bombal — https://www.youtube.com/@davidbombal | 142K | 542K | breach news, long (2–3 min) |
| NetworkChuck — https://www.youtube.com/@NetworkChuck | 97K | 1.9M | mostly AI/hardware, not security |
| Mental Outlaw — https://www.youtube.com/@MentalOutlaw | 43K | 1.5M | |
| All Things Secured — https://www.youtube.com/@AllThingsSecured | 16K | 739K | app-specific alerts spike far above median |
| Cybernews — https://www.youtube.com/@cybernews | 102 | 921K | median is tiny; one outlier |
Not reachable this run (yt-dlp HTTP error): @Kitboga, @CyberMentor, @scammer.payback.

## Analysed references
Collected 2026-12-14 with `fv viral ref`. Structure, short hook and link only.
- **How to spot a deepfake using one sentence** — Jim Browning — views: 10,394,691 — https://www.youtube.com/shorts/szqXppELItw — 97 s, 2.71 words/s. Hook: "How do I know you're not some AI thing?" Structure: real call → ask for one test (three fingers in front of the face) → caller refuses repeatedly → verdict. ×13.1 channel median.
- **How to Know if your PC is Hacked in 1 min** — Mr.PiwPiew — views: 7,714,381 — https://www.youtube.com/watch?v=xC6oFi2dqhE — 81 s, 2.73 words/s. Hook: "Press Windows plus R to open the Run dialog box." Structure: check 1 malware scan → check 2 unknown user accounts → check 3 startup apps.
- **Turn This Off On Your Router RIGHT NOW** — Techquickie — views: 1,296,967 — https://www.youtube.com/shorts/VyOvo-uYFSM — 40 s, 3.41 words/s. Hook: "Turn this wifi setting off right now." Structure: name (WPS) → what it's for → flaw found a decade ago, hackable in hours → still on by default → turn it off + joke. ×3.2.
- **if you use Proton apps, watch this NOW** — All Things Secured — views: 739,051 — https://www.youtube.com/shorts/KG6ycdUhc74 — 58 s, 3.69 words/s. Hook: "If you use Proton Email, or Proton Pass… check out this new feature." Structure: why recovery matters → existing options → new emergency access → how the waiting period works → trust caveat. ×46.
- **Microsoft's X Hacked for a Clippy Scam** — David Bombal — views: 542,320 — https://www.youtube.com/shorts/579J91GlZ98 — 170 s, 2.65 words/s. Hook: "Microsoft just got hacked, and the attackers brought back Clippy." Structure: date + scale → events in order → 5-step pump-and-dump chain → official statements → lesson. ×3.8.
- **Don't Fall For This Tech Scam** — Techquickie — views: 410,425 — https://www.youtube.com/shorts/LIv-9TFzOd8 — 55 s, 3.35 words/s. Hook: "Don't fall for the scam." Structure: the scammer's line → how the scam works → why the "evidence" is normal (car-light analogy) → why it works on people → "pass this along". ×1.0.

## Caption and hashtags
- Titles on winners: an instruction with urgency ("Turn This Off … RIGHT NOW", "watch this NOW", "Don't Fall For This")
  or "[Brand] Hacked for a [twist]".
- CTA seen: "pass this video along to anyone you think might be at risk" (share-to-protect).

## Mistakes that kill the video (evidence so far)
- Generic definitions with no specific threat ("What is cyber security?") — 66K–215K from big institutions.
- **Open question**: this run transcribed only winners. Next run: `ref` 2–3 below-median shorts from Techquickie and
  All Things Secured to see what the flops share.
