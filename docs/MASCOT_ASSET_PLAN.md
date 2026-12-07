# Agent CFO mascot asset

Status: artwork/video pending an image API credential. The user explicitly approved the bundled Image API fallback on 6 December 2026. Built-in generation rejected the request with HTTP 403: generation is not enabled for this group. No image/video generation service has produced an asset.

## Creative brief

An original, soft cream plush treasury assistant with expressive dark eyes, understated blue ear pieces and a small blue scarf, seated behind a complete slim silver laptop. Premium tactile 3D illustration, friendly and focused. Three-quarter view, full character and laptop in frame. No reference character copy, surrounding app logos, currency symbols, claims, lettering or watermark.

Animation: quiet alternating typing, occasional blink and slight attentive head movement; locked camera and a seamless 4–6 second loop. No music or audio. Preserve a genuinely transparent background with clean alpha edges and no circular/floor backdrop. This replaces the current sphere illustration on the right side of the landing hero; it does not alter live product data.

## Delivery requirements

- Original full-resolution PNG with alpha, plus a compressed static poster.
- A transparent VP9 WebM, with optional HEVC alpha MP4 if a compatible encoder is available. Verify decoded alpha, not only container metadata.
- Test over white and a contrasting background, desktop/tablet/mobile, loop seam and hand/laptop continuity.
- Use the static poster for reduced motion, unsupported video or playback failure. Provide Pause/Play; pause when offscreen or hidden.
- Save approved public assets under apps/web/public/images/ and record final generation prompt, model/tool and provenance in ASSET_CREDITS.md.

## Access and tooling

OPENAI_API_KEY is absent from the current process, Windows User/Machine environments and the project .env. Configure it locally; do not paste it into chat. The project .env and deployment configuration have not been changed. Use the installed imagegen CLI after access is ready, rather than an ad-hoc SDK wrapper.

No video-generation tool is exposed in this session. Pillow/Sharp can encode transparent images; no usable FFmpeg binary is installed. A genuine video asset still needs motion frames and an appropriate alpha-capable encoder. A static image with a CSS float must not be labeled as a generated typing video.
