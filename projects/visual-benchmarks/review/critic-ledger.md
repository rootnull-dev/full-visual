# Critic ledger — visual benchmarks

Method: motion-video-kit "gauntlet". Each round a fresh agent sees only the rendered MP4, `brief.md` and the previous report. Verdicts KEEP / REVISE / REJECT. Fix list is applied, then the next round verifies each defect as FIXED / PARTLY / STILL PRESENT.

## Round 1 — 2026-12-11, artefact `out/visual-benchmarks-final.mp4` (first full render)

Verbatim report from the independent critic agent:

I give the set 5.3/10. The six scenes are clean and work technically, but none meets the bar yet: no KEEP, five REVISE, one REJECT. I checked every scene with 0.5 s contact sheets and 2–3 full-resolution frames, plus 10 fps bursts on scenes 1, 3 and 5. Nothing was changed in the repository; all extracted frames are in /tmp/critic/. Screen positions are in pixels of the 1080x1920 frame, measured from the top.

**1. Exploded phone (0–6 s): REVISE, 6/10**
- **0.0 s, centre:** the first frame shows a small, unlabelled phone in about 35% of the frame, with roughly 600 px empty above and below. It is not a finished composition.
- **3.5–5.9 s, upper left:** the COVER GLASS leader ends on the OLED panel's top-left corner, not on the glass layer. The glass itself renders as an empty black outline with no refraction or edge highlight, so it does not read as glass.
- **3.5 s, lower left:** the BATTERY CELL leader runs across the printed "LI-ION POLYMER CELL" text and ends where the battery meets the coil. It is unclear which part it names.
- **3.5 s, left:** the ALUMINIUM FRAME anchor dot is hidden under its own label box (about x 390, y 1040).
- **5.9 s, left edge of the frame:** a blown specular bloom sits on the frame corner (about x 240, y 900).
- **Most valuable fix:** start already partly exploded and filling about 70% of the frame, and fix where the cover-glass and battery leaders land.
- **Real 3D:** it is pulling its weight, because the stacking order of the layers is the content. A slow orbit that shows layer thickness would add more.

**2. Transistor (6–12 s): REVISE, 5/10**
- **Physics, 6.0–8.0 s, centre:** holes appear only as a box-shaped cloud under the gate. In reality they fill the whole p-type substrate, so this misleads.
- **Physics, 9.0 s onward, bottom right:** "CURRENT FLOWS →" points from source to drain. That is the electron direction; conventional current in this device flows the other way. The label should say "ELECTRONS FLOW".
- **6.0–8.0 s, left:** the source region is a blown white blob while the drain is drawn as cyan dots, so the two n+ regions look like different things.
- **Throughout, left and right:** the SOURCE (n+) label sits on top of the source region it names, and its anchor dot is hidden behind the box. The DRAIN label overlaps the drain edge.
- **Throughout, bottom:** the "GATE ON / CHANNEL FORMING" status line (y ≈1580–1615) and the legend (y ≈1655) are inside Instagram's bottom UI zone.
- **11.5 s, edges:** the camera push crops the substrate on both sides and the right-hand copper pads.
- **Most valuable fix:** spread holes through the whole substrate and show them pushed away under the gate, correct the flow label, and tone the source region down to match the drain.
- **Real 3D:** partly. The metal interconnect stack is decoration, and the depth axis carries no information.

**3. Lens reveal (12–18 s): REJECT, 3/10**
- **12.0 s:** the first frame is almost black, with a dim lens and a faded header.
- **13.1–14.4 s, lower 75% of the frame:** a hard-edged grey backdrop flashes on, with a sharp horizontal seam at y ≈395 against a black sky. The lens appears to sit on a table edge, and the effect reads as a rendering bug.
- **Throughout:** the lens stays in the upper 40% of the frame. The lower 55% is empty until the title arrives.
- **16.5 s, top:** the barrel rises into the top 220 px and touches the "PRODUCT REVEAL" header.
- **16.5 s, centre:** the front glass is a flat black disc with one smeared beige reflection, and there are no visible internal lens elements. Coloured fringing on the barrel numerals is overdone, and white speckles in the background read as noise.
- **16.5 s, centre:** the "PRIME 50" title with three feature words is a generic text card, and nothing points to the focus scale or aperture ring it lists.
- **Most valuable fix:** remove the backdrop plane and frame the lens at 65–75% of the frame, front element toward camera from frame 0. Give the glass visible internal elements and a coating tint.
- **Real 3D:** it is the whole scene, but it is not lit like a product shot.

**4. Network / CDN (18–24 s): REVISE, 5/10**
- **21.0 and 23.5 s, upper left:** the ISP server sits on top of the "CDN EDGE / nearby copy" label, and the wire between them runs through it.
- **21.0 s, left centre:** the router wire crosses "your provider".
- **19.5–21.5 s:** the moving data packet is a large over-bloomed glow ball.
- **23.5 s, bottom:** step 04 (y ≈1640) is inside the bottom UI zone.
- **Throughout:** the four-line numbered step list is a generic text card. The phone reads as a thin black stick.
- **Layout:** the CDN and ISP nodes are crowded together on the left while the lower right is empty.
- **Most valuable fix:** spread the nodes along a clear vertical path from phone to edge server and move the steps into on-path callouts. Show the request and the response as different kinds of packet.
- **Real 3D:** not pulling its weight. A flat 2D diagram would show the same thing.

**5. Wave interference (24–30 s): REVISE, 6/10**
- **28.5–29.9 s, bottom:** both sources sit in the bottom UI zone (y ≈1650–1790) and render as blown white glow balls. Source A is cut off at the left edge by 29.9 s.
- **27.5 s, lower left:** the SOURCE A label snaps upward by about 40 px between two frames.
- **28.5 s, lower left:** the SOURCE A anchor dot sits about 85 px off its source as the camera moves.
- **28.5 s, centre:** there are no clear lines where the surface stays still. The "WAVES CANCEL" point looks no flatter than the "WAVES ADD" point, so the scene asserts cancellation rather than showing it.
- **28.5 s, top:** the explanation text is low-contrast grey over the particles, starts lines with "=", and leaves "stays still" on its own line.
- **Most valuable fix:** lift the camera and raise the sources to about y 1300. Show the still lines clearly, for example by tinting near-zero-amplitude particles.
- **Real 3D:** yes. Height shows amplitude well.

**6. Battery + CC-CV chart (30–36 s): REVISE, 6/10**
- **31.5–36 s, top:** the cell cap rises into the top 220 px and covers the "LI-ION CHARGING" header, which is unreadable at 35.5 s.
- **33.0–34.5 s, top:** a large glare ball blows out over the header.
- **30.0 s:** the first frame is a lone dark cylinder, with no chart or charge figure and the lower 45% empty.
- **Mechanism:** the "Li+ IONS → ANODE" text is not attached to anything. The particles twinkle in place with no visible movement toward the anode, and anode and cathode are unlabelled.
- **Throughout, bottom:** the chart legend and the end of the current curve (y ≈1600–1705) are in the bottom UI zone.
- **Materials:** the can reads as dark-green plastic, not steel.
- **What is right:** the CC-CV curve shapes are correct, charge reaches about 78% when constant current ends, and the particle rate falls as current tapers.
- **Most valuable fix:** scale the cell down about 15%, label anode and cathode, and animate ions moving across the separator toward the anode.
- **Real 3D:** yes, the cutaway carries the content.

**Top 6 changes across the set**
1. **Enforce the safe areas.** Scenes 2, 4, 5 and 6 put status text, steps, sources or chart legends in the bottom 330 px, and scenes 3 and 6 push the subject into the top 220 px.
2. **Fix scene 3 completely.** Remove the backdrop flash, reframe the lens to 65–75% of the frame, and rebuild the glass.
3. **Cap bloom on every highlight.** Blown glare appears in five scenes: the transistor source, both wave sources, the battery cap, the data packets and the phone frame.
4. **Fix the content errors.** The hole distribution and the current-direction label in scene 2, and visible still lines in scene 5.
5. **Rework label anchoring.** Make sure every dot lands on the part it names and is never hidden under its own box, with no labels on top of their part, no snaps, and no drift during camera moves (scenes 1, 2, 4 and 5).
6. **Make frame 0 a finished frame in every scene.** Scenes 1, 3 and 6 open on near-empty compositions. Also vary the look: all six are dark-on-black with the same lime callout boxes and a "0X — CATEGORY" header.

## Round 2 — 2026-12-11, artefact `out/visual-benchmarks-final.mp4` (after round-1 fixes; 52 s render, QA 0/0)

Set 6.8/10 (round 1: 5.3). explode 7.5 REVISE · micro 7 REVISE · reveal 5.5 REVISE · network 6 REVISE · particles 7 REVISE · combo 7.5 REVISE.

Verbatim report:

I score the set **6.8/10**, up from 5.3 in round 1. Most round-1 defects are fixed, but **I would not show any scene as reference quality today: 0 KEEP, 6 REVISE, 0 REJECT.**

I checked each scene with 0.5 s contact sheets, the first frame of each scene, two or three full-resolution frames per scene, and 10 fps bursts on scenes 1, 2, 4, 5 and 6. Scene 3 got a 5 fps burst over its full 6 s. I also looked at six consecutive 30 fps frames in scene 6. Positions are in pixels of the 1080x1920 frame, measured from the top-left. No repository file was changed; my frames are in `/tmp/critic2/`.

## 1. Round-1 defects

**Scene 1: phone**
- First frame small and unlabelled: **PARTLY.** At 0.0 s the phone fills y 560–1390 (about 43% of the height, not 70%). Labels start only at about 1.6 s.
- Cover-glass leader ends on the OLED panel: **FIXED.** The dot sits on the glass corner at (255, 558).
- Cover glass is an empty black outline: **PARTLY.** It now has an edge highlight, but it still reads as an opaque black slab (5.9 s, x 200–865, y 390–620).
- Battery leader runs across the printed text: **FIXED.** The dot is on bare battery surface at (365, 1258).
- Aluminium-frame dot hidden under its label: **FIXED.** The dot at (408, 1030) is clear of the box.
- Blown highlight on the frame corner: **PARTLY.** A softer glint remains at x 220–300, y 875–900 at 5.9 s, half behind the two label boxes.

**Scene 2: transistor**
- Holes only in a box under the gate: **FIXED.** Holes fill the whole substrate and clear out under the gate by 11.9 s.
- "CURRENT FLOWS →": **FIXED.** It now reads "ELECTRONS FLOW →".
- Source region blown white, drain drawn as dots: **PARTLY.** From 6 to 9 s the source is still denser and whiter (x 120–410, y 860–960). They match by 11.9 s.
- Labels sit on the parts they name: **FIXED.** Labels are below the block at y 1220–1375 and every dot is visible.
- Status line and legend in the bottom zone: **FIXED.** They now sit at y 1500 and 1560.
- Camera push crops the block at 11.5 s: **FIXED, but tight.** At 11.9 s the block spans x 40–1065, leaving a 15 px margin on the right.

**Scene 3: lens**
- First frame almost black: **PARTLY.** The rim-lit lens is readable at 12.0 s, but the lower barrel merges into the background (y 1100–1200).
- Grey backdrop flash and seam: **FIXED.** No plane appears anywhere in 12–18 s.
- Lens stuck in the upper 40% of the frame: **FIXED.** It is centred at y 580–1250.
- Barrel enters the top 220 px: **FIXED.**
- Front glass is a flat black disc with no internal elements: **STILL PRESENT.** At 17.9 s the glass is black with two highlights and a blurred ring reflection.
- Colour fringing and white background speckles: **FIXED.**
- Generic "PRIME 50" text card: **FIXED.** It is replaced by three callouts attached to parts.

**Scene 4: network**
- ISP server on top of the CDN label: **FIXED.**
- Router wire crosses "your provider": **FIXED.** A new collision has appeared next to it (see section 2).
- Over-bloomed packet: **FIXED.** The request is a small blue cube and the response is a stream of orange dots.
- Step 04 in the bottom zone: **FIXED.** All steps sit within y 565–1270.
- Generic numbered step list: **PARTLY.** Steps are now pills with dashed leaders to their nodes, but they read out of order: 3, 2, 4, 1 from top to bottom.
- Phone reads as a thin stick: **PARTLY.** It is now a featureless black slab (x 568–658, y 1308–1455).
- Nodes crowded on the left: **PARTLY.** The nodes now form a vertical spine, but at 18.0 s the left 45% of the frame is empty.
- Request and response look the same: **FIXED.**

**Scene 5: waves**
- Sources in the bottom zone, blown out, A cut off at the edge: **FIXED.** Sources sit at y 1450–1555 as small ringed markers.
- SOURCE A label snaps about 40 px: **FIXED.** The label boxes stay still in the 26–30 s burst.
- Anchor dot about 85 px off its source: **FIXED.**
- No visible still lines: **PARTLY.** Orange still lines are now visible at 27.5 s (x ≈ 420–470 and 680–720) and the crests break there, but the lines are thin and sparse.
- Low-contrast explanation text: **FIXED.** It is two clean lines at y 300–390.

**Scene 6: battery**
- Cap covers the header: **FIXED.** The cap top stays at y ≥ 315.
- Glare ball over the header: **FIXED.**
- First frame is a lone cylinder: **FIXED.** Frame 0 has the cell, "0%" and the empty chart.
- Ion text unattached, no visible movement, electrodes unlabelled: **FIXED.** A magnified inset labels cathode, separator and anode, and ions move from cathode to anode.
- Chart legend in the bottom zone: **FIXED.** The panel ends at y 1505.
- Can reads as dark-green plastic: **PARTLY.** It is now matte grey with no metallic highlight.

**Set-level:** the safe-area fixes hold in all six scenes. Bloom is mostly under control, apart from the new white channel streak in scene 2.

## 2. Per scene

**Scene 1, phone (0–6 s): REVISE, 7.5/10**
New defects, most important first:
1. The cover glass looks like a black slab, not clear glass. This is the one material that should look like glass.
2. Two leaders cross other parts:
   - COVER GLASS runs across the OLED panel (x 290–350, y 650–800).
   - CHARGING COIL runs across the battery's label strip (x 590–615, y 1170–1300) at 3.5 and 5.9 s.
3. There are no labels from 0 to 1.5 s.
4. The blue back plate (x 240–830, y 1160–1535) is the largest single shape and has no label.

- **Most valuable fix:** make the cover glass clear with a visible edge and reflection, and reroute the two crossing leaders.
- **Real 3D:** yes. Layer order and thickness are the content, although the camera only pushes in slightly and never orbits.

**Scene 2, transistor (6–12 s): REVISE, 7/10**
New defects:
1. From 10 to 12 s the channel is a saturated white streak (x 370–770, y 795–815). Individual electrons cannot be seen.
2. The cyan top slab (y 700–810) and the three copper pads on pillars take up about 30% of the image and have no label.
3. The camera is nearly static, and the frames at 6.0 and 11.9 s are almost the same view.
4. The drain's dots poke out past the block's right edge (x 1045, y 790–860) at 6.0 s.

- **Most valuable fix:** cap the channel brightness so electrons read as moving dots, and either label the oxide and metal layers or cut them back.
- **Real 3D:** only partly. The depth axis still carries no information.

**Scene 3, lens (12–18 s): REVISE, 5.5/10 (weakest scene)**
New defects:
1. Two leaders cross. The Aperture-ring leader runs from (855, 950) to (630, 1480). It crosses the Focus-scale leader and passes about 25 px from the "0.45 m" text near y 1310–1340.
2. The Focus-scale dot (709, 763) sits on the front lip of the barrel. The focus numbers are not visible in the final framing, so the callout names something the viewer cannot see.
3. The front element shows a soft, blurred ring reflection next to sharp highlights, so it reads as a bokeh smear.
4. From 12 to 16 s the scene is only a slow turn of a dark lens, and y 1250–1590 stays empty.

- **Most valuable fix:** rebuild the front glass with visible internal elements and a coating tint, add fill light so the barrel separates from the background, and re-anchor the Focus callout to visible numbers without crossing leaders.
- **Real 3D:** the 3D model is the whole scene, but it is still not lit like a product shot.

**Scene 4, network (18–24 s): REVISE, 6/10**
The switch to a light theme helps the set.

New defects:
1. "your provider" collides with "DNS" at x 850–885, y 1050–1075 (21.0 and 23.9 s).
2. The highlight hexagon cuts through "CDN EDGE" and "copy nearby" (x 680–745, y 740–820) at 22.3 s. The phone's hexagon touches the "P" of PHONE (x 705–720).
3. Cables are drawn in front of the server faces and enter mid-face, not at a port:
   - CDN EDGE: x 605–625, y 700–790.
   - ISP: x 595–630, y 930–1020.
4. The step-2 pill "DNS finds nearest copy" is anchored on the ISP server at (636, 878), not on the DNS server (x 830–940).
5. The steps read 3, 2, 4, 1 from top to bottom.
6. At 18.0 s there are no labels or wires.

- **Most valuable fix:** a collision pass: move label text off other labels and highlight shapes, draw cables behind the servers into ports, anchor step 2 on DNS, and order the pills top to bottom.
- **Real 3D:** still not pulling its weight. The servers are isometric cubes that a 2D diagram would match.

**Scene 5, waves (24–30 s): REVISE, 7/10**
New defects:
1. The source markers move up and down about 80 px with the waves. SOURCE A sits at y 1521 at 27.5 s and y 1457 at 29.9 s, and its 10 fps position changes by up to about ±40 px. The label boxes stay still, so the leaders keep stretching and shrinking.
2. The WAVES ADD and WAVES CANCEL leaders are about 650 px and 520 px long. They cross the whole field, from labels at y 1057 to points at y 445 and 540.
3. The still lines are thin and sparse. The CANCEL point is up in the distance, where perspective compresses the lines most.

- **Most valuable fix:** keep source markers at the resting surface height, and put ADD and CANCEL labels next to their points, nearer the camera where the still lines are widest.
- **Real 3D:** yes. Height shows amplitude.

**Scene 6, battery + chart (30–36 s): REVISE, 7.5/10 (best scene)**
New defects:
1. The surfaces where the cell is cut open render as flat, unshaded white:
   - top: x 110–410, y 315–380;
   - bottom wedge: x 180–410, y 905–1000.
   They are the brightest areas in the frame and pull the eye.
2. At 30.0 s a jagged dark band (shadow acne or z-fighting) runs under the cap rim (x 150–430, y 420–440).
3. In the inset, ions cross the separator in about 3 frames (roughly 40 px per frame), too fast to follow.
4. The "+" at y 295 sits about 20 px below the header.
5. The chart has no values, for example 4.2 V or a current scale.

- **Most valuable fix:** shade the cut surfaces, give the can a brushed-steel material, and fix the rim artefact.
- **Real 3D:** yes. The cutaway, the inset and the chart are synced, and this is the strongest idea in the set.

## 3. Set

**Score: 6.8/10.**

**Top 5 remaining changes**
1. **Rebuild scene 3's hero:** internal lens elements and coatings instead of the ring smear, more fill light, and callouts on visible features with no crossing leaders.
2. **Collision pass on scene 4:** the provider/DNS overlap, the hexagons over labels, cables in front of servers, the step-2 anchor and the step order.
3. **Global leader rules:** no leader crosses a part, another leader or text, and leaders have a maximum length. This affects scene 1 (glass and coil), scene 3 (focus and aperture) and scene 5 (ADD and CANCEL).
4. **Material and brightness pass:**
   - scene 1: clear cover glass;
   - scene 6: steel can and shaded cut surfaces;
   - scene 2: cap the channel brightness.
5. **Stability and timing:**
   - scene 5: keep the source markers still;
   - scene 6: slow the ions;
   - scenes 1 and 4: labels ready by frame 0 or soon after;
   - scenes 1 and 2: use a small camera orbit so the 3D earns its cost.

**Look variety:** better than round 1. Scene 4 is light-on-grey with an isometric grid, and scene 3 has a warm amber accent and sans-serif callouts. Still, five of six scenes are dark-on-black. Every scene uses the same "0X — CATEGORY · TITLE" monospace header at y 256. Scenes 1, 2, 5 and 6 share the same outlined-box callout style, and scenes 2 and 5 share a cyan-on-navy palette. At least one more scene should break from the dark look, and the header treatment should vary by scene.
