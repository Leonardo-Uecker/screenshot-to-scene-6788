import { supabase } from "@/integrations/supabase/client";

import { MEDIA_PREFIX } from "./format";

const EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" };
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/** Uploads into the member's own folder and returns the address the site serves it from. */
export async function uploadImage(file: File, userId: string): Promise<string> {
  const ext = EXT[file.type];
  if (!ext || file.size > MAX_IMAGE_BYTES) throw new Error("invalid-image");
  const path = `${userId}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from("media").upload(path, file, { contentType: file.type, cacheControl: "31536000" });
  if (error) throw error;
  return MEDIA_PREFIX + path;
}
