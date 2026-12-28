import { PHOTO_TYPES } from "@/services/upload/uploadService";

/** Why a file cannot be used as a picture, or null when it can. */
export async function getPictureProblem(
  file: File,
  maxSize = Infinity,
): Promise<string | null> {
  if (!PHOTO_TYPES.includes(file.type)) {
    return "Choose a JPEG, PNG, or WebP picture.";
  }
  if (file.size > maxSize) {
    return `The picture can be up to ${maxSize / 1024 / 1024} MB.`;
  }
  try {
    // The type only comes from the name of the file.
    (await createImageBitmap(file)).close();
    return null;
  } catch {
    return "This picture could not be opened. Choose another one.";
  }
}
