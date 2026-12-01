import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import sharp from "sharp";
const locations = JSON.parse(await readFile("src/locations.json", "utf8"));
const active = locations.filter((l) => l.enabled);
assert.ok(active.length >= 5, "At least five reviewed photos are required");
assert.ok(
  active.filter((l) => l.difficulty === "hard").length >= 5,
  "Hard mode needs five reviewed photos",
);
for (const location of locations) {
  const metadata = await sharp("public" + location.image).metadata();
  assert.equal(metadata.format, "webp", `${location.id}: use WebP`);
  assert.equal(
    metadata.exif,
    undefined,
    `${location.id}: EXIF must be stripped`,
  );
  assert.equal(metadata.xmp, undefined, `${location.id}: XMP must be stripped`);
  assert.ok(
    metadata.width <= 1800 && metadata.height <= 1400,
    `${location.id}: dimensions too large`,
  );
  if (location.enabled) {
    assert.ok(
      ["camera-gps", "source-viewpoint", "owner-confirmed"].includes(
        location.cameraStatus,
      ),
      `${location.id}: camera position needs review`,
    );
    assert.ok(
      location.cameraDescription,
      `${location.id}: add a camera viewpoint description`,
    );
  }
  assert.ok(
    location.photographer &&
      location.license &&
      location.sourceUrl &&
      location.coordinateSource,
  );
}
console.log(
  `Verified ${locations.length} bundled photos: decodable WebP, bounded dimensions, no EXIF or XMP, attribution present.`,
);
