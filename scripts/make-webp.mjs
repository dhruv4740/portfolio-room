// Writes WebP copies of the work page's screenshots next to the JPEG originals, which stay as the fallback and the
// og:image. Run after replacing a preview (scripts/capture-previews.mjs) and commit the output.
//   public/previews/<id>.webp       full width (card at 2x, project page)
//   public/previews/<id>-800.webp   800 px wide (card at 1x, phones)
//   public/media/room-tour-thumb.webp  192x128, the hero's 96x64 room link at 2x
//   public/media/room-tour.webp     the room tour video's poster
import sharp from 'sharp';
import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const dir = resolve(root, 'public/previews');
for (const f of readdirSync(dir).filter((n) => n.endsWith('.jpg'))) {
  const id = f.slice(0, -4);
  const src = sharp(resolve(dir, f));
  const { width } = await src.metadata();
  await src.clone().webp({ quality: 78 }).toFile(resolve(dir, `${id}.webp`));
  if (width > 800) await src.clone().resize({ width: 800 }).webp({ quality: 78 }).toFile(resolve(dir, `${id}-800.webp`));
}
await sharp(resolve(root, 'public/media/room-tour.jpg')).resize(192, 128, { fit: 'cover' }).webp({ quality: 75 })
  .toFile(resolve(root, 'public/media/room-tour-thumb.webp'));
await sharp(resolve(root, 'public/media/room-tour.jpg')).webp({ quality: 75 }).toFile(resolve(root, 'public/media/room-tour.webp'));
