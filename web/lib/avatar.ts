"use client";

/** Input guard: big camera photos are downscaled before upload. */
export const MAX_AVATAR_INPUT_BYTES = 10 * 1024 * 1024;
const MAX_AVATAR_DATA_URL_BYTES = 512 * 1024;
const JPEG_PREFIX = "data:image/jpeg;base64,";

/** Avatars are stored as data URLs; preserve enough detail for large profile displays. */
export async function fileToAvatarDataUrl(file: File, edge = 1024): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Choose an image file.");
  }
  if (file.size > MAX_AVATAR_INPUT_BYTES) {
    throw new Error("Image is too large (max 10 MB).");
  }
  const bitmap = await createImageBitmap(file);
  try {
    const side = Math.min(bitmap.width, bitmap.height);
    const sx = (bitmap.width - side) / 2;
    const sy = (bitmap.height - side) / 2;
    const largestEdge = Math.min(edge, side);
    const outputEdges = [largestEdge, 768, 512, 384]
      .filter((candidate, index, values) => candidate <= largestEdge && values.indexOf(candidate) === index);
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Could not read that image.");
    const encode = (quality: number) =>
      new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (blob) => {
            if (blob) resolve(blob);
            else reject(new Error("Could not read that image."));
          },
          "image/jpeg",
          quality,
        );
      });
    for (const outputEdge of outputEdges) {
      canvas.width = outputEdge;
      canvas.height = outputEdge;
      // JPEG has no alpha; fill the crop with the app's base colour first.
      ctx.fillStyle = "#181310";
      ctx.fillRect(0, 0, outputEdge, outputEdge);
      ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, outputEdge, outputEdge);
      for (const quality of [0.88, 0.82, 0.76, 0.7]) {
        const blob = await encode(quality);
        const dataUrlLength = JPEG_PREFIX.length + 4 * Math.ceil(blob.size / 3);
        if (dataUrlLength <= MAX_AVATAR_DATA_URL_BYTES) {
          return new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => {
              if (typeof reader.result === "string") resolve(reader.result);
              else reject(new Error("Could not read the processed image."));
            };
            reader.onerror = () => reject(new Error("Could not read the processed image."));
            reader.readAsDataURL(blob);
          });
        }
      }
    }
    throw new Error("Image is too detailed to fit the 512 KB profile picture limit.");
  } finally {
    bitmap.close();
  }
}
