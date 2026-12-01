export function GameArtwork({ index }: { index: number }) {
  return (
    <div className={`arcade-art arcade-art-${index}`} aria-hidden="true" />
  );
}
