/**
 * Phase 2 Data Engineering Extension Seam:
 * Prepares an image File for upload (future client-side WebP resizing/compression).
 * Currently a pass-through returning the original File unchanged.
 */
export async function prepareImageForUpload(file: File): Promise<File> {
  return file;
}
