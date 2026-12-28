/** What a profile or a group can have as its picture. */
export const PICTURE_TYPES = ["image/jpeg", "image/png", "image/webp"];
/** Of the shorter side. There is nothing to cut out of less. */
const MIN_PIXELS = 32;

/** Why a file cannot be used as a picture, or null when it can. */
export async function getPictureProblem(
  file: File,
  maxSize = Infinity,
): Promise<string | null> {
  if (!PICTURE_TYPES.includes(file.type)) {
    return "Choose a JPEG, PNG, or WebP picture.";
  }
  if (file.size > maxSize) {
    return `The picture can be up to ${maxSize / 1024 / 1024} MB.`;
  }
  try {
    // The type only comes from the name of the file.
    const picture = await createImageBitmap(file);
    const pixels = Math.min(picture.width, picture.height);
    picture.close();
    return pixels < MIN_PIXELS
      ? "This picture is too small. Choose a larger one."
      : null;
  } catch {
    return "This picture could not be opened. Choose another one.";
  }
}
