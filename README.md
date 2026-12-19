<p align="center">
  <img src="assets/immersion-banner.svg" alt="Immersion: Kick multistream with Ice Poseidon, xQc, and Adin Ross" width="100%">
</p>

<p align="center">
  A more considered way to watch <a href="https://kick.com">Kick</a>.
  <br>
  Available for Firefox, Chrome, and Edge.
</p>

<p align="center">
  <a href="https://github.com/jaredio/immersion/raw/refs/heads/main/dist/immersion-firefox.zip"><strong>Download for Firefox</strong></a>
  &nbsp; &middot; &nbsp;
  <a href="https://github.com/jaredio/immersion/raw/refs/heads/main/dist/immersion-chrome.zip"><strong>Download for Chrome / Edge</strong></a>
  &nbsp; &middot; &nbsp;
  <a href="https://github.com/jaredio/immersion/issues">Feedback &amp; issues</a>
</p>

---

Immersion gives Kick a cleaner look and a more flexible way to watch. Channel details, goals, chat notices, polls, and predictions share a consistent dark design, with accents you can make your own.

Bring several streams into one page, arrange the layout, and save your setup for next time. Focus a stream to switch its chat and audio, with your chosen volume carried across. Turn on Mix audio when you want to hear more than one.

Search for channels, clips, and recordings, then drag them into your viewing space. Kick's native players, chat, and channel controls stay part of the experience.

Alt+K opens a floating search window. Move it by its title bar, resize it from the
bottom corner, or use arrow keys while either handle is focused. Position and size
stay with the tab; the reset button centers the window. Channels, Clips and VODs
have visible filters alongside the advanced query syntax. Drag a result into the
workspace, drop it back onto search to cancel, or press Shift+Enter to watch together. Returning a drag keeps the query and results open.

Kick's native search bar opens this same panel beneath the bar, with the same
channel, clip and VOD filters and actions. Alt+K moves it into the
floating window without losing the query or results. Escape or clicking outside
closes the attached panel. Disabling Immersion restores native search handling.

## Get started

<details>
<summary><strong>Firefox</strong></summary>

1. [Download the Firefox package](https://github.com/jaredio/immersion/raw/refs/heads/main/dist/immersion-firefox.zip).
2. Open `about:debugging#/runtime/this-firefox`.
3. Choose **Load Temporary Add-on** and select the downloaded ZIP.
4. Open or refresh Kick.

Requires Firefox 142 or newer. This development install lasts until Firefox restarts.

</details>

<details>
<summary><strong>Chrome / Edge</strong></summary>

1. [Download the Chrome / Edge package](https://github.com/jaredio/immersion/raw/refs/heads/main/dist/immersion-chrome.zip) and extract it.
2. Open `chrome://extensions` or `edge://extensions`.
3. Enable **Developer mode**, choose **Load unpacked**, and select the extracted folder.
4. Open or refresh Kick.

</details>

Open **Immersion** at the bottom of Kick's sidebar to adjust **Appearance**, **Chat**, or **Privacy**. The **Multiview** button is at the bottom of that menu. You can also drag a channel onto the player to watch together.

**Lean chat** is off by default. Enable it under **Chat** for instant scrolling and reduced motion. Updates preserve your saved preferences. To apply an update, reload the extension and refresh Kick.

### Experimental workspace

Turn on **Immersion → Appearance → Multiview → Experimental workspace**. It starts off. Switch it off at any time to return to the original controls.

- Drag a channel onto an edge to split a tile, or onto the center to replace it. Drag a stream header onto another stream to swap them. **Undo** restores previous arrangements.
- Right-click a sidebar channel to add it. Shift-click several channels and drag one of them to add the group. Shift-right-click keeps the browser menu.
- Open **Layout** to choose Auto, Grid, Focus, Cinema or two-stream Picture in Picture. Tiles size automatically to the video. Turn on **Lock tile positions** to prevent accidental drops.
- Double-click a header to focus a stream. Click a secondary preview to promote it. Escape restores your previous layout. Cinema can collapse the filmstrip.
- **Audio** controls individual volumes, mixing and audio lock. **Chat** can follow focus or stay pinned. Optional **Combined chat** opens one Kick popout per channel and shows a read-only text feed. Select an individual channel to send messages. Extra chats close when you hide the feed.
- **More** opens player settings and saved sessions. Saved layouts retain the arrangement locally and adapt to your window. Shared links use the standard layouts.

## Made to be yours

Your preferences and saved viewing sessions stay in your browser. Immersion has no analytics or custom backend.

Known analytics and marketing trackers on Kick are blocked by default. You can turn **Block Kick telemetry** off in settings; refresh Kick after changing it. Playback, chat, login and payment services are outside the initial rules. This does not remove all first-party or player telemetry.

Found something that feels off? [Open an issue](https://github.com/jaredio/immersion/issues) with your browser, what happened, and a screenshot if it helps. Kick changes often; real-world feedback keeps Immersion improving.

---

<p align="center"><sub>An independent project. Not affiliated with or endorsed by Kick.</sub></p>
